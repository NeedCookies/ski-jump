"""Low-poly ski jumper. Coordinates in mm, +X downhill, Y across the tracks."""
from math import cos, sin, tau, radians
import bpy
import bmesh
from mathutils import Vector

SIDES = ((1, 'L'), (-1, 'R'))
TRACK = 145


def palette():
    result = {}
    for name, rgb, roughness, metallic in (
        ('Suit', (.085, .125, .183), .75, 0),
        ('Bib', (.74, .79, .85), .68, 0),
        ('Shell', (.66, .72, .78), .32, .1),
        ('Trim', (.015, .023, .034), .5, 0),
        ('Lens', (.96, .29, .015), .15, .55),
        ('Frame', (.006, .013, .023), .25, .15),
        ('Lip', (.32, .097, .067), .72, 0),
        ('Skin', (.63, .316, .195), .78, 0),
        ('Ski', (.22, .31, .40), .37, .22),
    ):
        m = bpy.data.materials.new(name)
        m.diffuse_color = (*rgb, 1)
        m.roughness, m.metallic = roughness, metallic
        m.use_nodes = True
        shader = m.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = (*rgb, 1)
        shader.inputs['Roughness'].default_value = roughness
        shader.inputs['Metallic'].default_value = metallic
        if name == 'Lens':
            tint = m.node_tree.nodes.new('ShaderNodeVertexColor')
            tint.layer_name = 'Mirror'
            tint.location = (-500, 300)
            m.node_tree.links.new(tint.outputs['Color'], shader.inputs['Base Color'])
        result[name] = m
    return result


class Mesh:
    """Shared vertices at all seams. Hard edges only on equipment."""
    def __init__(self):
        self.points, self.faces, self.tags = [], [], []
        self.groups = []

    def weight(self, loop, bone, joint=None, mix=0.):
        self.groups.append((loop, bone, 1.-mix))
        if mix:
            self.groups.append((loop, joint, mix))

    def v(self, x, y, z):
        self.points.append((x, y, z))
        return len(self.points) - 1

    def face(self, ids, tag):
        self.faces.append(tuple(ids))
        self.tags.append(tag)

    def join(self, a, b, tag, skip=()):
        assert len(a) == len(b)
        for i in range(len(a)):
            j = (i+1) % len(a)
            if i not in skip:
                self.face((a[i], a[j], b[j], b[i]), tag(i) if callable(tag) else tag)

    def cap(self, loop, tag):
        # A fan of quads keeps the end of each closed section editable.
        for i in range(1, len(loop)-2, 2):
            self.face([loop[0], *loop[i:i+3]], tag)

    def finish(self, scene, name, materials, origin=(0, 0, 0), crease=180):
        data = bpy.data.meshes.new(name)
        data.from_pydata([(Vector(v)-Vector(origin))*.001 for v in self.points], [], self.faces)
        assert not data.validate(verbose=True), name
        slots = list(dict.fromkeys(self.tags))
        for tag in slots:
            data.materials.append(materials[tag])
        for f, tag in zip(data.polygons, self.tags):
            f.material_index = slots.index(tag)
            f.use_smooth = True
        bm = bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        assert all(e.is_contiguous for e in bm.edges), name
        assert all(f.calc_area() > 1e-8 and len(f.verts) == 4 for f in bm.faces), name
        for e in bm.edges:
            e.smooth = e.calc_face_angle() < radians(crease)
        bm.to_mesh(data)
        bm.free()
        data.update()
        obj = bpy.data.objects.new(name, data)
        obj.location = Vector(origin)*.001
        for indices, bone, weight in self.groups:
            group = obj.vertex_groups.get(bone) or obj.vertex_groups.new(name=bone)
            group.add(indices, weight, 'REPLACE')
        scene.collection.objects.link(obj)
        return obj


def legs(p, tuck):
    # Front and rear landmarks in side view, then track offset and half-width.
    # Three rings around the patella follow the outside of the bent knee.
    standing = [
        (63, 180, -60, 180, 145, 58),
        (74, 392, -83, 392, 134, 73),
        (79, 507, -58, 510, 126, 62),
        (99, 562, -51, 565, 123, 67),
        (95, 616, -58, 617, 120, 71),
        (99, 732, -88, 732, 109, 84),
        (108, 850, -115, 850, 100, 94)]
    crouched = [
        (99, 155, -35, 173, 145, 63),
        (244, 275, 96, 358, 146, 84),
        (331, 363, 191, 383, 142, 76),
        (376, 438, 216, 400, 137, 80),
        (334, 518, 188, 408, 133, 85),
        (187, 547, 99, 377, 120, 98),
        (44, 554, -25, 386, 107, 101)]
    shared = {}
    sides = {}
    for sign, side in SIDES:
        last = None
        for k, (fx, fz, bx, bz, y, width) in enumerate(crouched if tuck else standing):
            loop = []
            for i in range(8):
                a = tau*i/8
                t = (1+cos(a))*.5
                loop.append(p.v(bx+t*(fx-bx), sign*(y+width*sin(a)), bz+t*(fz-bz)))
            if k < 5:
                p.weight(loop, 'Shin.'+side, 'Thigh.'+side, (0, 0, .225, .5, .775)[k])
            else:
                p.weight(loop, 'Thigh.'+side, 'Pelvis', .12 if k == 6 else 0)
            if last:
                p.join(last, loop, 'Suit')
            else:
                p.cap(loop, 'Suit')
            last = loop
        # The two inner edges are shared by both legs. The remaining
        # six edges on each side form a single 12-edge pelvis loop.
        seam = ([(18, 82, 568), (-28, 168, 541), (-102, 194, 499), (-161, 145, 449),
                 (-133, 82, 409), (-125, 0, 419), (-62, 0, 491), (30, 0, 562)]
                if tuck else
                [(104, 78, 980), (59, 153, 993), (-17, 187, 995), (-99, 155, 986),
                 (-123, 80, 971), (-122, 0, 964), (-8, 0, 891), (110, 0, 974)])
        loop = []
        for i, (x, y, z) in enumerate(seam):
            if y or sign == 1:
                shared[i] = p.v(x, sign*y, z)
            loop.append(shared[i])
        p.join(last, loop, 'Suit')
        p.weight(loop[:5], 'Pelvis', 'Thigh.'+side, .31)
        if sign == 1:
            p.weight(loop[5:], 'Pelvis')
        sides[sign] = loop
    return [shared[7], *sides[1][:6], *sides[-1][4::-1]]


def sleeve(p, sign, last, tuck):
    # Sleeve, glove and thumb are one continuous surface. Local lateral
    # axis rotates with the shoulder rather than shearing the upper arm.
    # x, y, z, depth, width, angle from vertical, lateral tilt
    upright = [
        (3, 220, 1458, 72, 77, 3, 43),
        (0, 259, 1378, 72, 69, 0, 23),
        (-8, 305, 1253, 59, 57, 1, 21),
        (-10, 324, 1208, 56, 55, 6, 20),
        (2, 348, 1142, 61, 58, 11, 19),
        (31, 400, 986, 39, 38, 12, 17),
        (41, 414, 925, 54, 29, 10, 14),
        (50, 426, 876, 49, 23, 10, 12),
        (55, 434, 813, 33, 14, 3, 10)]
    crouched = [
        (315, 221, 642, 64, 67, -85, 49),
        (222, 244, 639, 62, 65, -85, 6),
        (108, 225, 645, 56, 53, -84, -4),
        (58, 221, 637, 54, 53, -84, -6),
        (-16, 225, 628, 57, 55, -84, -6),
        (-171, 191, 614, 34, 37, -85, -12),
        (-229, 168, 609, 25, 52, -83, -12),
        (-277, 154, 602, 20, 50, -81, -12),
        (-339, 138, 591, 13, 39, -78, -10)]
    side = 'L' if sign == 1 else 'R'
    loops = []
    for k, (x, y, z, depth, width, slope, tilt) in enumerate(crouched if tuck else upright):
        a, b = radians(slope), radians(tilt)
        forward = Vector((cos(a), 0, sin(a)))
        outside = Vector((-sin(a)*sin(b), cos(b), cos(a)*sin(b)))
        along = Vector((sin(a)*cos(b), sin(b), -cos(a)*cos(b)))
        loop = []
        for i in range(6):
            theta = tau*(i+.5)/6
            u, v = cos(theta)/.8660254, sin(theta)
            if k >= 6 and not tuck:
                v = min(1, max(-1, v*1.52))
            pos = Vector((x, y, z)) + forward*(u*depth) + outside*(v*width)
            if tuck and k == 8:
                v = min(1, max(-1, v*1.6))
            if tuck and k == 5:
                pos = Vector((x, y, z)) + forward*((v+u)*23) + outside*((v-u)*25)
            if tuck and k >= 6:
                pos = Vector((x, y, z)) + forward*(v*depth) - outside*(u*width)
            if k == 0 and i in (3, 4, 5):
                pos.y = 213 if i == 4 else 209
                if tuck:
                    pos.x = 239 if i == 4 else 269
                    pos.z = (705, 648, 588)[i-3]
            if tuck and k == 1 and i == 4:
                pos.y = 196
            if k == 8:
                pos += along*((5 if abs(u)<.1 else -3) if tuck else (8 if abs(u)<.1 else 3*u-8))
            loop.append(p.v(pos.x, sign*pos.y, pos.z))
        p.join(last, loop, 'Suit' if k <= 5 else 'Trim', (5,) if k == 7 else ())
        if k == 0:
            p.weight(loop, 'UpperArm.'+side, 'Chest', .35)
        elif k <= 4:
            p.weight(loop, 'UpperArm.'+side, 'Forearm.'+side, (0, 0, .08, .5, .95)[k])
        else:
            p.weight(loop, 'Hand.'+side, 'Forearm.'+side, .45 if k == 5 else 0)
        loops.append(loop)
        last = loop
    p.cap(last[1:]+last[:1], 'Trim')
    base = [loops[6][5], loops[6][0], loops[7][0], loops[7][5]]
    thumb = ( [(-259, 85, 610), (-258, 85, 594), (-282, 79, 589), (-289, 79, 605)]
              if tuck else [(117, 382, 898), (121, 398, 898), (123, 400, 875), (118, 380, 875)] )
    tip = [p.v(x, sign*y, z) for x,y,z in thumb]
    p.weight(tip, 'Hand.'+side)
    p.join(base, tip, 'Trim')
    p.cap(tip, 'Trim')


def body(scene, materials, tuck):
    p = Mesh()
    last = legs(p, tuck)
    standing = [
        (104, 1128, -119, 1128, 150),
        (116, 1214, -113, 1214, 161),
        (135, 1392, -99, 1392, 196),
        (106, 1541, -82, 1517, 188),
        (62, 1583, -73, 1555, 74),
        (67, 1630, -57, 1622, 61)]
    crouched = [
        (72, 578, -190, 531, 177),
        (146, 557, -128, 687, 165),
        (294, 515, 205, 719, 184),
        (392, 538, 351, 708, 179),
        (474, 598, 385, 697, 74),
        (67, 1630, -57, 1622, 61)]
    rings = []
    for k, (fx, fz, bx, bz, width) in enumerate(crouched if tuck else standing):
        loop = []
        for i in range(12):
            a = tau*i/12
            t = (1+cos(a))/2
            x, z = bx+t*(fx-bx), bz+t*(fz-bz)
            if tuck and k == 0:
                z += 13*sin(a)**2
            if tuck and k == 1:
                z += 6*sin(a)**2
            if k == 3:
                z -= (10 if tuck else 3)*sin(a)**4
            loop.append(p.v(x, width*sin(a), z))
        p.join(last, loop, ('Suit', 'Suit', 'Bib', 'Bib', 'Bib', 'Trim')[k],
               (2, 3, 8, 9) if k == 3 else ())
        last = loop
        if k == 0:
            p.weight(loop, 'Spine', 'Pelvis', .38)
        elif k == 1:
            p.weight(loop, 'Spine', 'Chest', .15)
        elif k == 4:
            p.weight(loop, 'Chest', 'Neck', .18)
        elif k == 5:
            # Blend towards the jaw as the head tips back in flight.
            p.weight(loop, 'Neck', 'Head', .24)
        else:
            p.weight(loop, 'Chest')
        rings.append(loop)
    # Round attachment underneath the jaw and nape, in head space.
    top = [p.v(-1+52*cos(tau*i/12), 50*sin(tau*i/12),
               1700-17*cos(tau*i/12)) for i in range(12)]
    p.join(last, top, 'Trim')
    p.weight(top, 'Head')
    p.cap(top, 'Trim')
    low, high = rings[2:4]
    for s, _ in SIDES:
        sleeve(p, s, [high[2*s],high[3*s],high[4*s],low[4*s],low[3*s],low[2*s]], tuck)
    p.finish(scene, 'Suit', materials)


def head(scene, materials, origin):
    """Rounded shell, recessed face and wraparound goggles, 68 quads."""
    p = Mesh()
    angle = radians(4)

    def point(x, y, z):
        return p.v(origin[0]+x*cos(angle)+z*sin(angle), y,
                   origin[2]+z*cos(angle)-x*sin(angle))

    def contour(half):
        return [point(*v) for v in half] + [point(x, -y, z) for x, y, z in half[-2:0:-1]]

    # Half widths in mm. Keep the cheeks inside the ear guards.
    jaw = contour([(103,0,-132), (91,33,-126), (47,73,-103),
                   (6,90,-92), (-113,78,-67), (-131,0,-57)])
    cheek = contour([(136,0,-47), (112,30,-53), (84,85,-47),
                     (18,103,-25), (-101,78,-18), (-138,0,-16)])
    brow = contour([(132,0,39), (120,47,37), (90,84,32),
                    (15,107,24), (-104,81,18), (-139,0,17)])
    dome = contour([(109,0,104), (89,55,95), (40,89,87),
                    (-35,91,84), (-97,60,86), (-119,0,90)])
    # Run strips over the top, avoiding the long diagonals of a fan.
    crown = contour([(25,0,145), (25,38,136), (18,63,117),
                     (-47,62,114), (-52,38,132), (-53,0,141)])
    p.cap(jaw, 'Trim')
    p.join(jaw, cheek, lambda i: ('Skin' if i in (1,8) else 'Trim' if i in (2,7) else 'Shell'),
           (0,9))
    # Nose, upper lip and chin inside the two central cheek panels.
    rim = [cheek[-1],cheek[0],cheek[1],jaw[1],jaw[0],jaw[-1]]
    centre = [point(x,y,z) for x,y,z in [
        (105,-23,-87),(115,0,-83),(105,23,-87),
        (105,23,-89),(114,0,-90),(105,-23,-89)]]
    p.join(rim, centre, 'Skin')
    for i in range(2):
        p.face([centre[i],centre[i+1],centre[4-i],centre[5-i]], 'Lip')
    p.join(cheek, brow, 'Trim', (0,1,2,7,8,9))
    p.join(brow, dome, 'Shell')
    p.join(dome, crown, 'Shell')
    for side in (-1, 1):
        for i in range(2):
            p.face([crown[side*j] for j in (i,i+1,4-i,5-i)], 'Shell')

    # Forward offset of the mirrored lens relative to its frame.
    # A narrow cutout over the bridge rises between the cheekbones.
    def lens(half):
        return [point(x, -y, z) for x,y,z in half[:0:-1]] + [point(*v) for v in half]

    lower = lens([(149, 0, -33), (126, 28, -45), (97, 73, -39), (33, 102, -19)])
    upper = lens([(144, 0, 30), (132, 43, 29), (102, 78, 24), (33, 105, 17)])
    frame = [cheek[i] for i in range(-3,4)] + [brow[i] for i in range(3,-4,-1)]
    p.join(frame, lower + upper[::-1], 'Frame')
    p.join(lower, upper, 'Lens', (6,))
    p.weight(list(range(len(p.points))), 'Head')
    helmet = p.finish(scene, 'Helmet', materials, origin, 55)
    mesh = helmet.data
    # Colour only the inner glass. The frame shares the same vertices.
    amber = [(1., .57, .025), (1., .72, .042), (1., .32, .005), (.85, .049, .007)]
    ruby = [(.43, .021, .009), (.52, .028, .009), (.35, .005, .044), (.087, .012, .094)]
    colors = mesh.color_attributes.new(name='Mirror', type='BYTE_COLOR', domain='CORNER')
    lens_slot = mesh.materials.find('Lens')
    normals = [(0., 0., 0.)] * len(mesh.loops)
    for f in mesh.polygons:
        for i in f.loop_indices:
            value = (1., 1., 1.)
            if f.material_index == lens_slot:
                index = mesh.loops[i].vertex_index
                row, shades = (upper, ruby) if index in upper else (lower, amber)
                column = row.index(index) - 3
                value = shades[abs(column)]
                # Continuous cylindrical reflection across the nose cutout.
                phi = radians((0, 17, 39, 68)[abs(column)] * (-1 if column < 0 else 1))
                u, h = cos(phi), .08 if row is upper else -.23
                normals[i] = Vector((u*cos(angle)+h*sin(angle), sin(phi),
                                     h*cos(angle)-u*sin(angle))).normalized()
            colors.data[i].color = (*value, 1)
    mesh.normals_split_custom_set(normals)


def equipment(scene, materials, sign, side):
    y = TRACK*sign
    p = Mesh()
    # Long shallow shovel and thin tail. The binding is fixed to the ski.
    last = None
    for x, w, z, h in [(-960, 52, 0, 10), (-92, 54, 0, 17), (229, 54, 0, 17), (1410, 54, 0, 12),
                       (1590, 53, 12, 10), (1680, 42, 33, 8)]:
        loop = [p.v(x, y+w*a, z+h*b) for a,b in [(-1,0),(1,0),(1,1),(-1,1)]]
        if last:
            p.join(last, loop, lambda i: 'Ski' if i == 2 else 'Trim', (2,) if x == 229 else ())
            if x == 229:
                base = [last[3], loop[3], loop[2], last[2]]
        else:
            p.cap(loop, 'Trim')
        last = loop
    p.cap(last, 'Ski')
    top = [p.v(x, y+dy, z) for x,dy,z in [(-86,-44,32),(225,-44,32),(225,44,32),(-86,44,32)]]
    p.join(base, top, 'Trim')
    p.cap(top, 'Trim')
    p.weight(list(range(len(p.points))), 'Binding.'+side)
    p.finish(scene, 'Ski.'+side, materials, (0,y,0), 35)

    # The receiver on the boot slides up the slightly curved post.
    # Its centre traces the arc of the heel about the toe pin.
    p = Mesh()
    def sweep(sections, material, bone):
        last = None
        for ring in sections:
            loop = [p.v(x, y+dy, z) for x,dy,z in ring]
            p.weight(loop, bone+'.'+side)
            if last:
                p.join(last, loop, material)
            else:
                p.cap(loop, material)
            last = loop
        p.cap(last, material)

    def post(x, z, depth, width):
        return [(x+dx*depth, dy*width, z) for dx,dy in [(-1,-1),(1,-1),(1,1),(-1,1)]]

    sweep([post(-124,14,26,27), post(-124,26,26,27), post(-124,34,11,12),
           post(-122,76,8,8), post(-111,130,8,8), post(-96,174,9,9),
           post(-92,188,6,6)], 'Trim', 'Binding')

    # Two short cheeks wrap around the heel rather than stretching a
    # diagonal strap between the ski and the raised foot.
    for sign in (-1,1):
        cheeks = []
        for x,dy,dx,d,h in [(-123,0,14,0,13),(-111,30,10,-6,15),
                             (-85,46,5,-8,17),(-53,49,0,-6,11)]:
            cheeks.append([(x+a*dx,sign*(dy+a*d),72+b*h)
                           for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]])
        sweep(cheeks, 'Ski', 'Foot')
    p.finish(scene, 'Heel.'+side, materials, (0,y,0), 35)

    # The curved toe bail straddles the sole at the fixed hinge.
    p = Mesh()
    bail = []
    for angle in range(0,181,30):
        c,s = cos(radians(angle)),sin(radians(angle))
        bail.append([(x,r*c,30+height*s) for x,r,height in
                     [(180,46,34),(209,46,34),(209,55,44),(180,55,44)]])
    sweep(bail, 'Ski', 'Binding')
    p.finish(scene, 'Toe.'+side, materials, (0,y,0), 35)

    p = Mesh()
    last = None
    for k, row in enumerate([
        [(199, 38, 32), (165, 56, 32), (-86, 46, 32)],
        [(203, 40, 57), (159, 58, 60), (-86, 48, 55)],
        [(183, 41, 87), (144, 58, 95), (-81, 50, 95)],
        [(84, 40, 126), (42, 59, 130), (-78, 51, 129)],
        [(70, 43, 192), (36, 63, 196), (-76, 52, 199)]
    ]):
        loop = [p.v(x, y+s*dy, z) for s in (1,-1) for x,dy,z in row[::s]]
        if last:
            p.join(last, loop, 'Trim' if k == 1 else ('Suit' if k == 4 else 'Shell'))
        else:
            p.cap(loop, 'Trim')
        last = loop
        # Bend the forefoot under the bail. Let the cuff follow the shin.
        if k<2:
            for i,vertex in enumerate(loop):
                amount = (1, .48, 0)[min(i,5-i)] * (1 if k==0 else .65)
                p.weight([vertex], 'Foot.'+side, 'Binding.'+side, amount)
        else:
            p.weight(loop, 'Foot.'+side, 'Shin.'+side, (0, 0, 0, .18, .65)[k])
    p.cap(last, 'Trim')
    p.finish(scene, 'Boot.'+side, materials, (196,y,33), 46)


def build():
    import poses
    scene = bpy.context.scene
    scene.name = 'Jumper'
    scene.unit_settings.system = 'METRIC'
    materials = palette()
    body(scene, materials, False)
    head(scene, materials, poses.HEAD * 1000)
    for sign, side in SIDES:
        equipment(scene, materials, sign, side)
    reference = bpy.data.scenes.new('Tuck reference')
    body(reference, materials, True)
    source = reference.objects[0]
    poses.build(scene, source)
    bpy.data.objects.remove(source, do_unlink=True)
    bpy.data.scenes.remove(reference)
    assert sum(len(o.data.loop_triangles) for o in scene.objects if o.type == 'MESH') < 1400
    bpy.context.view_layer.update()
    for area in bpy.context.screen.areas:
        if area.type != 'VIEW_3D':
            continue
        view = area.spaces.active
        view.overlay.show_floor = False
        view.overlay.show_axis_x = view.overlay.show_axis_y = False
        view.overlay.show_cursor = False
        view.overlay.show_stats = True
        view.overlay.show_bones = True
        view.shading.color_type = 'MATERIAL'
        view.shading.show_cavity = True
        region = view.region_3d
        region.view_location = (.35, 0, .74)
        region.view_distance = 2.85
        region.view_rotation = Vector((-4.7, 5.7, -2.45)).to_track_quat('-Z','Y')
        region.view_perspective = 'ORTHO'
