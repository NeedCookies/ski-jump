"""Non-destructive studio views for visual review. Never exported."""
from mathutils import Vector
import bpy


def material(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = .85
    return m


def show_topology(scene):
    # Draw only actual mesh edges, never the triangle diagonals.
    lines = bpy.data.curves.new('Quad edges', 'CURVE')
    lines.dimensions = '3D'
    lines.bevel_depth = .00095
    lines.bevel_resolution = 0
    lines.materials.append(material('Ink', (.004, .011, .026)))
    clay = material('Clay', (.45, .6, .73))
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in scene.objects:
        if obj.type != 'MESH':
            continue
        mesh = obj.evaluated_get(depsgraph).data
        for slot in obj.material_slots:
            slot.material = clay
        for edge in mesh.edges:
            path = lines.splines.new('POLY')
            path.points.add(1)
            for pt, i in zip(path.points, edge.vertices):
                pt.co = (*(obj.matrix_world @ mesh.vertices[i].co), 1)
    scene.collection.objects.link(bpy.data.objects.new('Edges', lines))


def render(view, path):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 3
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(path)
    scene.world = bpy.data.worlds.new('Studio sky')
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = (.48, .63, .85, 1)
    bg.inputs['Strength'].default_value = .47
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    views = {
        'hero': ((4.7, -5.7, 2.45), (.36, 0, .34), 2.49, 1560, 1000),
        'takeoff': ((2.3, -6, 1.7), (.36, 0, .66), 2.98, 1560, 1000),
        'flight': ((3.7, -6, 3.8), (.48, 0, .25), 3.17, 1560, 1000),
        'telemark': ((3.4, -6, 2.55), (.38, 0, .62), 3.45, 1560, 1000),
        'front': ((7, 0, 1.1), (.3, 0, .45), 1.21, 900, 1040),
        'back': ((-7, 1.2, 1.6), (.22, 0, .46), 1.35, 960, 960),
        'side': ((0, -6, .2), (.20, 0, .46), 1.43, 1200, 920),
        'detail': ((5.6, -3.4, .44), (.59, 0, .765), .42, 900, 810),
        'boots': ((3, -4, 1.6), (.07, 0, .18), .91, 980, 660),
        'skis': ((.05, -2.2, 6), (.36, 0, 0), 2.92, 1440, 1050),
        'wire': ((2.1, -6, 1.8), (.2, 0, .46), 1.44, 1536, 1190),
        'base': ((6, -2, 1.2), (.03, 0, .86), 2.46, 900, 1300),
    }
    if view == 'wire':
        show_topology(scene)
    direction, target, scale, w, h = views[view]
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    cam = bpy.data.cameras.new('Studio')
    camera = bpy.data.objects.new('Studio', cam)
    scene.collection.objects.link(camera)
    scene.camera = camera
    cam.type = 'ORTHO'
    cam.ortho_scale = scale
    camera.location = Vector(target) + Vector(direction)
    camera.rotation_euler = (-Vector(direction)).to_track_quat('-Z', 'Y').to_euler()
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -.86 if view == 'flight' else -.0003))
    bpy.context.object.data.materials.append(material('Floor', (.27, .33, .42)))
    for i, (loc, energy, size, color) in enumerate([
        ((2, -3, 4.2), 300, 2.4, (1, .9, .8)),
        ((1.4, 3.1, 2.3), 140, 2.3, (.73, .85, 1)),
        ((-2.8, 1.1, 3.5), 490, 2.5, (.78, .92, 1)),
    ]):
        light = bpy.data.lights.new(str(i), 'AREA')
        light.energy = energy
        light.shape = 'DISK'
        light.size = size
        light.color = color
        obj = bpy.data.objects.new(str(i), light)
        scene.collection.objects.link(obj)
        obj.location = loc
        obj.rotation_euler = (Vector((0, 0, .6))-obj.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.ops.render.render(write_still=True)
