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
        ('Lens', (.032, .089, .147), .17, .65),
        ('Face', (.52, .43, .37), .72, 0),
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
        result[name] = m
    return result


class Mesh:
    """Shared vertices at all seams. Hard edges only on equipment."""
    def __init__(self):
        self.points, self.faces, self.tags = [], [], []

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
        (108, 169, -21, 182, 145, 58),
        (241, 298, 114, 364, 142, 73),
        (324, 377, 205, 414, 137, 62),
        (352, 445, 218, 430, 135, 67),
        (323, 512, 197, 441, 130, 71),
        (201, 567, 124, 423, 119, 84),
        (91, 599, -21, 466, 106, 94)]
    shared = {}
    sides = {}
    for sign, _ in SIDES:
        last = None
        for fx, fz, bx, bz, y, width in (crouched if tuck else standing):
            loop = []
            for i in range(8):
                a = tau*i/8
                t = (1+cos(a))*.5
                loop.append(p.v(bx+t*(fx-bx), sign*(y+width*sin(a)), bz+t*(fz-bz)))
            if last:
                p.join(last, loop, 'Suit')
            else:
                p.cap(loop, 'Suit')
            last = loop
        # The two inner edges are shared by both legs. The remaining
        # six edges on each side form a single 12-edge pelvis loop.
        seam = ([(43, 82, 611), (-9, 161, 586), (-65, 192, 554), (-108, 157, 533),
                 (-118, 85, 522), (-122, 0, 528), (-32, 0, 530), (48, 0, 609)]
                if tuck else
                [(104, 78, 980), (59, 153, 993), (-17, 187, 995), (-99, 155, 986),
                 (-141, 80, 971), (-144, 0, 964), (-8, 0, 891), (110, 0, 974)])
        loop = []
        for i, (x, y, z) in enumerate(seam):
            if y or sign == 1:
                shared[i] = p.v(x, sign*y, z)
            loop.append(shared[i])
        p.join(last, loop, 'Suit')
        sides[sign] = loop
    return [shared[7], *sides[1][:6], *sides[-1][4::-1]]


def sleeve(p, sign, last, tuck):
    # Sleeve, glove and thumb are one continuous surface. Local lateral
    # axis rotates with the shoulder rather than shearing the upper arm.
    # x, y, z, depth, width, angle from vertical, lateral tilt
    upright = [
        (-8, 220, 1458, 77, 77, 3, 43),
        (0, 259, 1378, 72, 69, 0, 23),
        (-8, 305, 1253, 59, 57, 1, 21),
        (-10, 324, 1208, 56, 55, 6, 20),
        (2, 348, 1142, 61, 58, 11, 19),
        (31, 400, 986, 39, 38, 12, 17),
        (41, 414, 925, 54, 29, 10, 14),
        (50, 426, 876, 49, 23, 10, 12),
        (55, 434, 813, 33, 14, 3, 10)]
    crouched = [
        (357, 228, 781, 78, 70, -85, 49),
        (252, 254, 771, 72, 69, -91, 6),
        (131, 250, 776, 59, 57, -94, -4),
        (80, 238, 781, 56, 55, -98, -6),
        (8, 229, 792, 61, 58, -101, -9),
        (-150, 195, 821, 34, 37, -98, -12),
        (-211, 182, 829, 25, 52, -97, -12),
        (-259, 171, 835, 20, 50, -96, -12),
        (-323, 160, 838, 13, 39, -91, -10)]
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
                    pos.x = 279 if i == 4 else 309
                    pos.z = (849, 767, 699)[i-3]
            if tuck and k == 1 and i == 4:
                pos.y = 205
            if k == 8:
                pos += along*((5 if abs(u)<.1 else -3) if tuck else (8 if abs(u)<.1 else 3*u-8))
            loop.append(p.v(pos.x, sign*pos.y, pos.z))
        p.join(last, loop, 'Suit' if k <= 5 else 'Trim', (5,) if k == 7 else ())
        loops.append(loop)
        last = loop
    p.cap(last[1:]+last[:1], 'Trim')
    base = [loops[6][5], loops[6][0], loops[7][0], loops[7][5]]
    thumb = ( [(-240, 104, 831), (-239, 106, 813), (-262, 99, 813), (-270, 99, 828)]
              if tuck else [(117, 382, 898), (121, 398, 898), (123, 400, 875), (118, 380, 875)] )
    tip = [p.v(x, sign*y, z) for x,y,z in thumb]
    p.join(base, tip, 'Trim')
    p.cap(tip, 'Trim')


def body(scene, materials, tuck):
    p = Mesh()
    last = legs(p, tuck)
    standing = [
        (104, 1128, -119, 1128, 150),
        (116, 1214, -113, 1214, 161),
        (135, 1392, -126, 1392, 196),
        (106, 1541, -121, 1541, 188),
        (82, 1587, -78, 1587, 82),
        (48, 1658, -46, 1658, 71)]
    crouched = [
        (93, 615, -156, 669, 174),
        (141, 617, -60, 805, 161),
        (312, 600, 254, 886, 185),
        (453, 646, 426, 871, 186),
        (501, 690, 487, 851, 82),
        (568, 735, 551, 839, 71)]
    rings = []
    for k, (fx, fz, bx, bz, width) in enumerate(crouched if tuck else standing):
        if k == 5:
            # Taper from the round base of the collar into the helmet.
            cap = [p.v(fx, 47, fz), p.v(bx, 47, bz),
                   p.v(bx, -47, bz), p.v(fx, -47, fz)]
            for j in range(4):
                i = 3*j+1
                p.face([last[i], last[i+1], last[(i+2)%12], cap[j]], 'Trim')
                p.face([last[(i+2)%12], last[(i+3)%12], cap[(j+1)%4], cap[j]], 'Trim')
            last = cap
            break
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
        rings.append(loop)
    p.cap(last, 'Trim')
    low, high = rings[2:4]
    for s, _ in SIDES:
        sleeve(p, s, [high[2*s],high[3*s],high[4*s],low[4*s],low[3*s],low[2*s]], tuck)
    p.finish(scene, 'Suit', materials)


def head(scene, materials, tuck):
    # The lower edge of the shield arches over the bridge of the nose.
    # A single closed shell includes the chin, goggle band and helmet.
    p = Mesh()
    origin = (597, 0, 782) if tuck else (18, 0, 1710)
    angle = radians(16 if tuck else 4)
    last = None
    for k, (z, x, depth, width) in enumerate([
        (-120, 45, 50, 44), (-86, 13, 98, 75), (-47, 2, 114, 100),
        (-39, 3, 137, 111), (29, 3, 142, 119),
        (92, -7, 115, 99), (127, -10, 65, 56)]):
        loop = []
        for i in range(10):
            a = tau*i/10
            front = min(i, 10-i)
            u, h = x+depth*cos(a), z
            if k in (0, 1, 2):
                h += (0, -13, -20)[k]*sin(a)**2
            if k in (2, 3) and i == 0:
                u += 13 if k == 2 else -3
                h += 21
            if k == 4:
                h += 7*cos(a)
            y = width*sin(a)*1.045
            if front == 1 and k in (2, 3, 4):
                u += 8
                y *= 1.14
            loop.append(p.v(origin[0]+u*cos(angle)+h*sin(angle), y,
                            origin[2]+h*cos(angle)-u*sin(angle)))
        def surface(i):
            j = min(i, 9-i)
            if k <= 2:
                return 'Face' if j <= 1 else 'Trim'
            if k == 4 and j <= 1:
                return 'Lens'
            return 'Trim' if k <= 4 else 'Shell'
        if last:
            p.join(last, loop, surface)
        else:
            p.cap(loop, 'Trim')
        last = loop
    p.cap(last, 'Shell')
    p.finish(scene, 'Helmet', materials, origin, 57)


def equipment(scene, materials, sign, side, tuck):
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
    p.finish(scene, 'Ski.'+side, materials, (0,y,0), 35)

    p = Mesh()
    last = None
    for k, row in enumerate([
        [(199, 38, 32), (165, 56, 32), (-51, 53, 32), (-86, 39, 32)],
        [(197, 40, 57), (159, 58, 60), (-52, 56, 56), (-86, 39, 55)],
        [(183, 41, 87), (144, 58, 95), (-48, 61, 99), (-81, 39, 95)],
        [(102 if tuck else 84, 40, 126), (66 if tuck else 42, 59, 130),
         (-26 if tuck else -48, 60, 128), (-69 if tuck else -78, 40, 129)],
        [(130 if tuck else 70, 43, 192), (92 if tuck else 36, 63, 196),
         (-4 if tuck else -50, 61, 202), (-37 if tuck else -76, 43, 199)]
    ]):
        loop = [p.v(x, y+s*dy, z) for s in (1,-1) for x,dy,z in row[::s]]
        if last:
            p.join(last, loop, 'Trim' if k == 1 else ('Suit' if k == 4 else 'Shell'))
        else:
            p.cap(loop, 'Trim')
        last = loop
    p.cap(last, 'Trim')
    p.finish(scene, 'Boot.'+side, materials, (196,y,33), 46)


def build():
    materials = palette()
    for tuck, scene in [(True, bpy.context.scene), (False, bpy.data.scenes.new('Base'))]:
        scene.name = '01  Inrun' if tuck else '02  Base'
        scene.unit_settings.system = 'METRIC'
        body(scene, materials, tuck)
        head(scene, materials, tuck)
        for sign, side in SIDES:
            equipment(scene, materials, sign, side, tuck)
        count = sum(len(o.data.loop_triangles) for o in scene.objects)
        assert count < 1000, count
    bpy.context.view_layer.update()
    for area in bpy.context.screen.areas:
        if area.type != 'VIEW_3D':
            continue
        view = area.spaces.active
        view.overlay.show_floor = False
        view.overlay.show_axis_x = view.overlay.show_axis_y = False
        view.overlay.show_cursor = False
        view.overlay.show_stats = True
        view.shading.color_type = 'MATERIAL'
        view.shading.show_cavity = True
        region = view.region_3d
        region.view_location = (.35, 0, .40)
        region.view_distance = 2.15
        region.view_rotation = Vector((-4.7, 5.7, -2.45)).to_track_quat('-Z','Y')
        region.view_perspective = 'ORTHO'
