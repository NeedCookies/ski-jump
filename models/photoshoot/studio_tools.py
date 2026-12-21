"""Панель для studio.blend. В Scripting нажмите Alt+P и вернитесь в Layout."""

import json

import bpy
from bpy.props import IntProperty, StringProperty
from mathutils import Matrix

PROPS = ("Colt", "M4", "АК")
SLOTS = ("Нет", "Пр", "Лев", "Св.", "Плечи")
PREFIX = "Кадр • "


def actors(context):
    return [obj for obj in context.scene.objects
            if obj.type == 'ARMATURE' and all(key in obj for key in PROPS)]


def select_object(context, obj, pose=False):
    if context.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    context.view_layer.objects.active = obj
    if pose:
        bpy.ops.object.mode_set(mode='POSE')
        bpy.ops.pose.select_all(action='DESELECT')


def set_slot(rig, key, slot):
    # При смене хвата прошлые ручные поправки не сдвигают новую точку привязки.
    if slot in (1, 2, 4):
        for other in PROPS:
            if rig[other] == slot:
                rig[other] = 0
    rig[key] = slot
    rig.pose.bones[key].matrix_basis = Matrix.Identity(4)
    rig.update_tag()


def neutral(rig):
    """Расслабленная стойка для подбора следующей позы."""
    from math import radians
    from mathutils import Euler, Vector

    bones = rig.pose.bones
    wide = "Обе руки" in bones
    for p in bones:
        if p.custom_shape:
            p.matrix_basis = Matrix.Identity(4)
    for key in PROPS:
        rig[key] = 0

    def place(name, x, y, z):
        bones[name].location = Vector((x, y, z)) - bones[name].bone.head_local

    def turn(name, xyz):
        bones[name].rotation_euler = Euler(tuple(map(radians, xyz)))

    for s, suffix in ((-1, ".R"), (1, ".L")):
        place("Кисть" + suffix, s * (.33 if wide else .297), -.085, .94 if wide else .925)
        place("Локоть" + suffix, s * .47, .41, 1.24)
        place("Колено" + suffix, s * .21, -.58, .48)
        place("Стопа" + suffix, s * .162, s * .056, .15 if wide else .10)
        if wide:
            turn("Кисть" + suffix, (-118, 0, 0))
        else:
            turn("Кисть" + suffix, (84, -19, 0) if s < 0 else (0, -72, 0))
    if wide:
        turn("Стопа.R", (-24, 6, 2))
        turn("Голова", (12, -3, -17))
    else:
        turn("Голова", (-1, 2, 30))
    rig.update_tag()


def capture(context):
    state = {}
    rigs = actors(context)
    for obj in context.scene.objects:
        if obj.type == 'LIGHT':
            state[obj.name] = dict(energy=obj.data.energy, color=list(obj.data.color),
                                   size=obj.data.size)
        elif obj == context.scene.camera:
            state[obj.name] = dict(lens=obj.data.lens)
        elif obj in rigs:
            state[obj.name] = dict(
                props={key: obj[key] for key in PROPS},
                pose={p.name: [list(row) for row in p.matrix_basis]
                      for p in obj.pose.bones if p.custom_shape},
            )
        else:
            continue
        state[obj.name]["matrix"] = [list(row) for row in obj.matrix_world]
    return json.dumps(state, ensure_ascii=False)


def restore(context, data):
    for name, state in json.loads(data).items():
        obj = context.scene.objects.get(name)
        if obj is None:
            continue
        obj.matrix_world = Matrix(state["matrix"])
        if "pose" in state:
            for key, slot in state["props"].items():
                obj[key] = slot
            for key, value in state["pose"].items():
                obj.pose.bones[key].matrix_basis = Matrix(value)
        elif "lens" in state:
            obj.data.lens = state["lens"]
        else:
            for key in ("energy", "color", "size"):
                setattr(obj.data, key, state[key])
        obj.update_tag()


class STUDIO_OT_edit(bpy.types.Operator):
    bl_idname = "photoshoot.edit"
    bl_label = "Управление студией"
    bl_options = {'REGISTER', 'UNDO'}

    action: StringProperty()
    target: StringProperty()
    key: StringProperty()
    slot: IntProperty()

    def execute(self, context):
        obj = context.scene.objects.get(self.target)
        if self.action == 'SAVE':
            text = bpy.data.texts.new(PREFIX + context.scene.name)
            text.use_fake_user = True
            text.write(capture(context))
            self.report({'INFO'}, "Сохранён вариант в файле. Запишите файл через Ctrl+S")
        elif self.action == 'LOAD':
            restore(context, bpy.data.texts[self.key].as_string())
        elif self.action == 'CAMERA':
            context.space_data.camera = context.scene.camera
            context.space_data.region_3d.view_perspective = 'CAMERA'
            context.space_data.lock_camera = not context.space_data.lock_camera
        elif self.action == 'VIEW':
            context.space_data.overlay.show_overlays = not context.space_data.overlay.show_overlays
        elif obj is None:
            return {'CANCELLED'}
        elif self.action == 'LIGHT':
            select_object(context, obj)
            context.space_data.overlay.show_overlays = True
            context.space_data.overlay.show_extras = True
        else:
            if obj.mode != 'POSE' or obj != context.object:
                select_object(context, obj, pose=True)
            context.space_data.overlay.show_overlays = True
            context.space_data.overlay.show_extras = False
            if self.action == 'NEUTRAL':
                neutral(obj)
            elif self.action == 'RESET':
                for p in obj.pose.bones:
                    if p.custom_shape:
                        p.matrix_basis = Matrix.Identity(4)
                for key in PROPS:
                    obj[key] = int(key == "Colt") if "Обе руки" not in obj.pose.bones else (4 if key == "M4" else 0)
                obj.update_tag()
            else:
                if self.action == 'PROP':
                    set_slot(obj, self.key, self.slot)
                    context.view_layer.update()
                    if self.slot == 0:
                        return {'FINISHED'}
                bpy.ops.pose.select_all(action='DESELECT')
                bone = obj.data.bones[self.key]
                obj.data.bones.active = bone
                obj.pose.bones[self.key].select = True
        return {'FINISHED'}


def button(row, title, action, obj=None, key="", slot=0, down=False):
    op = row.operator("photoshoot.edit", text=title, depress=down)
    op.action = action
    op.target = obj.name if obj else ""
    op.key, op.slot = key, slot


class STUDIO_PT_controls(bpy.types.Panel):
    bl_idname = 'STUDIO_PT_controls'
    bl_label = "Фотосессия"
    bl_category = "Студия"
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'

    @classmethod
    def poll(cls, context):
        return bool(actors(context))

    def draw(self, context):
        layout = self.layout
        row = layout.row(align=True)
        button(row, "Чистый кадр", 'VIEW', down=not context.space_data.overlay.show_overlays)
        button(row, "Двигать камеру", 'CAMERA', down=context.space_data.lock_camera)
        if context.scene.camera:
            layout.prop(context.scene.camera.data, "lens", text="Объектив")
        row = layout.row(align=True)
        for obj in actors(context):
            button(row, obj.name.split("/")[-1].strip(), 'BONE', obj, "Таз",
                   down=context.object == obj and obj.mode == 'POSE')
        rig = context.object
        if rig in actors(context) and rig.mode == 'POSE':
            box = layout.box()
            box.label(text="G — двигать     R — вращать")
            row = box.row(align=True)
            for key in ("Фигура", "Таз", "Корпус", "Голова"):
                button(row, key, 'BONE', rig, key)
            for key in ("Кисть", "Стопа", "Локоть", "Колено", "Ключица", "Пола"):
                if key + ".R" in rig.pose.bones:
                    row = box.row(align=True)
                    row.label(text=key)
                    for suffix, title in ((".R", "Пр"), (".L", "Лев")):
                        button(row, title, 'BONE', rig, key + suffix)
            carry = "Обе руки" in rig.pose.bones
            if carry:
                button(box, "Обе руки и реквизит на плечах", 'BONE', rig, "Обе руки")
            box.label(text="Крепление реквизита")
            for key in PROPS:
                row = box.row(align=True)
                row.label(text=key)
                for n, title in enumerate(SLOTS[:5 if carry else 4]):
                    button(row, title, 'PROP', rig, key, n, rig[key] == n)
            row = box.row(align=True)
            button(row, "Руки вниз", 'NEUTRAL', rig)
            button(row, "Исходная поза", 'RESET', rig)
        button(layout, "Сохранить вариант", 'SAVE')
        for text in bpy.data.texts:
            if text.name.startswith(PREFIX + context.scene.name):
                button(layout, "Вернуть " + text.name[len(PREFIX):], 'LOAD', key=text.name)
        layout.label(text="Свет   /   выбрать и двигать")
        for lamp in context.scene.objects:
            if lamp.type == 'LIGHT':
                row = layout.row(align=True)
                button(row, lamp.name, 'LIGHT', lamp)
                row.prop(lamp.data, "energy", text="")
                row.prop(lamp.data, "color", text="")


def register():
    for cls in (STUDIO_OT_edit, STUDIO_PT_controls):
        previous = getattr(bpy.types, cls.__name__, None)
        if previous:
            bpy.utils.unregister_class(previous)
        bpy.utils.register_class(cls)


if __name__ == "__main__":
    register()
