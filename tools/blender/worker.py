"""Single background Blender job. Never clear or save a user's GUI scene."""
import json
import os
from pathlib import Path
import sys
import traceback
import bpy

HERE = Path(__file__).resolve().parent
MODELS = HERE.parents[1] / 'models'
BLEND = MODELS / 'jumper.blend'
GLB = MODELS / 'jumper.glb'


def describe():
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    return {'blender': bpy.app.version_string, 'file': bpy.data.filepath,
            'triangles': sum(len(o.data.loop_triangles) for o in meshes),
            'dimensions_m': {o.name: [round(v, 4) for v in o.dimensions] for o in meshes}}


def run(name, args, tmp):
    if not bpy.app.background:
        raise RuntimeError('This worker only runs in background mode')
    sys.path.insert(0, str(HERE))
    sys.dont_write_bytecode = True
    if name == 'build_jumper':
        if BLEND.exists() and not args.get('overwrite'):
            raise FileExistsError('jumper.blend exists. Use overwrite=true to regenerate.')
        import jumper
        MODELS.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        jumper.build()
        bpy.context.preferences.filepaths.save_version = 0
        if 'FINISHED' not in bpy.ops.wm.save_as_mainfile(filepath=str(BLEND), compress=True):
            raise RuntimeError('Save failed')
    elif BLEND.exists():
        bpy.ops.wm.open_mainfile(filepath=str(BLEND), load_ui=False, use_scripts=False)
    elif name == 'scene_info':
        return {'blender': bpy.app.version_string, 'file': None, 'expected': str(BLEND)}
    else:
        raise FileNotFoundError(BLEND)
    if name == 'render_jumper':
        from poses import BASE, POSES
        view = args.get('view', 'hero')
        frames = {name.lower(): frame for name, (frame, _) in POSES.items()}
        bpy.context.scene.frame_set(BASE if view == 'base' else frames.get(view, 1))
    info = describe()
    if name == 'render_jumper':
        import studio
        studio.render(view, tmp / 'render.png')
    if name == 'export_jumper':
        result = bpy.ops.export_scene.gltf(
            filepath=str(GLB), export_format='GLB', export_cameras=False, export_lights=False,
            export_animations=True, export_animation_mode='NLA_TRACKS',
            export_anim_slide_to_zero=True, export_merge_animation='NLA_TRACK',
            export_texcoords=False, use_active_scene=True,
            export_yup=True, export_materials='EXPORT', export_normals=True)
        if 'FINISHED' not in result:
            raise RuntimeError('Export failed')
        info.update(glb=str(GLB), bytes=GLB.stat().st_size)
    return info


if __name__ == '__main__':
    try:
        name, raw, target = sys.argv[sys.argv.index('--')+1:]
        data = run(name, json.loads(raw), Path(target))
        (Path(target) / 'response.json').write_text(json.dumps(data, ensure_ascii=False))
        status = 0
    except Exception:
        traceback.print_exc()
        status = 1
    # All data is written synchronously. PulseAudio shutdown hangs in
    # headless containers, so exit this isolated worker after flushing.
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(status)
