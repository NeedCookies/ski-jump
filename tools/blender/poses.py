"""One bind pose, four editable holds. +X points along the skis, +Y left."""
from math import radians, sqrt
from mathutils import Matrix, Vector
import bpy

POSES = {
    'Inrun': (1, 'Разгон'),
    'Takeoff': (11, 'Отталкивание'),
    'Flight': (21, 'Выход в полёт'),
    'Telemark': (31, 'Телемарк'),
}
BASE = 0
FLIGHT_FOOT = (.325, 43, 13)  # lateral offset in m, heel lift and ski yaw in degrees
SIDES = (('L', 1), ('R', -1))
HIP = Vector((0, 0, .984))
SHOULDER = Vector((-.01, .196, 1.475))
HEAD = Vector((.018, 0, 1.775))
ANKLE = Vector((0, .145, .120))
PIN = Vector((.199, .145, .032))


def side(v, sign):
    return Vector((v.x, sign*v.y, v.z))


def turn(deg, axis='Y'):
    return Matrix.Rotation(radians(deg), 4, axis)


def at(rest, target, rotation):
    return Matrix.Translation(target) @ rotation @ Matrix.Translation(-rest)


def aim(direction, target):
    return direction.rotation_difference(target).to_matrix().to_4x4()


def skeleton(scene):
    data = bpy.data.armatures.new('Jumper')
    rig = bpy.data.objects.new('Jumper', data)
    scene.collection.objects.link(rig)
    rig.show_in_front = False
    data.display_type = 'STICK'
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')

    def bone(name, start, end, parent=None):
        b = data.edit_bones.new(name)
        b.head, b.tail = start, end
        if parent:
            b.parent = data.edit_bones[parent]
            b.use_connect = (b.parent.tail - b.head).length < .00001

    bone('Root', (0, 0, 0), (.22, 0, 0))
    bone('Pelvis', HIP, (0, 0, 1.10), 'Root')
    bone('Spine', (0, 0, 1.10), (0, 0, 1.31), 'Pelvis')
    bone('Chest', (0, 0, 1.31), (0, 0, 1.585), 'Spine')
    bone('Neck', (0, 0, 1.585), HEAD, 'Chest')
    bone('Head', HEAD, HEAD + Vector((.122, 0, 0)), 'Neck')
    for s, d in SIDES:
        knee = (.02, d*.123, .563)
        elbow = (-.01, d*.324, 1.208)
        wrist = (.031, d*.4, .986)
        bone('Thigh.'+s, (0, d*.098, HIP.z), knee, 'Pelvis')
        bone('Shin.'+s, knee, side(ANKLE, d), 'Thigh.'+s)
        bone('Foot.'+s, side(ANKLE, d), side(PIN, d), 'Shin.'+s)
        bone('Binding.'+s, side(PIN, d), (1.68, d*.145, .032), 'Foot.'+s)
        bone('UpperArm.'+s, side(SHOULDER, d), elbow, 'Chest')
        bone('Forearm.'+s, elbow, wrist, 'UpperArm.'+s)
        bone('Hand.'+s, wrist, (.055, d*.434, .813), 'Forearm.'+s)
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def bind(obj, rig):
    # glTF uses one common bind space for the suit and rigid equipment.
    obj.data.transform(obj.matrix_basis)
    obj.matrix_basis = Matrix.Identity(4)
    obj.parent = rig
    obj.modifiers.new('Skeleton', 'ARMATURE').object = rig
    if obj.name == 'Suit':
        return
    if obj.name == 'Helmet':
        name = 'Head'
    else:
        part, suffix = obj.name.split('.')
        name = {'Boot': 'Foot.', 'Ski': 'Binding.'}[part] + suffix
    group = obj.vertex_groups.new(name=name)
    group.add(list(range(len(obj.data.vertices))), 1., 'REPLACE')
    if name.startswith('Foot.'):
        # The sole rotates rigidly about the toe. Only the cuff follows the shin.
        shin = obj.vertex_groups.new(name='Shin.' + name[-1])
        for indices, w in [(range(24, 32), .14), (range(32, 40), .79)]:
            group.add(list(indices), 1-w, 'REPLACE')
            shin.add(list(indices), w, 'REPLACE')


def solve_leg(rig, transforms, s, d, offset, heel, yaw):
    # Position the toe on its ski first, then solve the two constant-length
    # links between ankle and hip. Bending is always forward, not sideways.
    thigh, shin = 'Thigh.'+s, 'Shin.'+s
    femur, tibia = rig.data.bones[thigh], rig.data.bones[shin]
    hip = transforms['Pelvis'] @ femur.head_local
    ski_rotation = turn(d*yaw, 'Z')
    boot_rotation = ski_rotation @ turn(heel)
    toe = Vector(offset) + ski_rotation @ Vector((PIN.x, 0, PIN.z))
    ankle = toe + boot_rotation @ side(ANKLE-PIN, d)
    along = hip - ankle
    length = along.length
    along.normalize()
    assert abs(tibia.length-femur.length) < length < tibia.length+femur.length, length
    h = (length**2 + tibia.length**2 - femur.length**2)/(2*length)
    forward = Vector((0, 0, -1)) if yaw else Vector((1, 0, 0))
    bend = (forward - forward.dot(along)*along).normalized()
    knee = ankle + along*h + bend*sqrt(tibia.length**2 - h*h)
    transforms[thigh] = at(femur.head_local, hip, aim(femur.tail_local - femur.head_local, knee-hip))
    transforms[shin] = at(tibia.head_local, knee, aim(tibia.tail_local - tibia.head_local, ankle-knee))
    transforms['Foot.'+s] = at(side(PIN, d), toe, boot_rotation)
    transforms['Binding.'+s] = at(side(PIN, d), toe, ski_rotation)


def stance(rig, name):
    # Pelvis centre, forward rotations from upright, helmet pitch.
    # All heights are measured above the local plane of the tracks.
    centre, pelvis, spine, chest, neck, head = {
        'Inrun': ((-.119, 0, .49), 47, 70, 85, 60, -4),
        'Takeoff': ((.202, 0, .984), 30, 65, 77, 56, 0),
        'Flight': ((0, 0, .350), 80, 90, 97, 71, 4),
        'Telemark': ((0, 0, .79), 12, 18, 19, 15, 3),
    }[name]
    if name == 'Flight':
        # Extend the legs within two degrees of straight. Solve reach
        # along X, allowing for the V spread and the elevated heels.
        offset, heel, yaw = FLIGHT_FOOT
        local = Vector((PIN.x, 0, PIN.z)) + turn(heel) @ (ANKLE-PIN)
        ankle = Vector((0, offset, 0)) + turn(yaw, 'Z') @ local
        span = rig.data.bones['Thigh.L'].length + rig.data.bones['Shin.L'].length - .00012
        run = sqrt(span**2 - (ankle.y-.098)**2 - (ankle.z-centre[2])**2)
        centre = (ankle.x+run, 0, centre[2])
    t = {'Root': Matrix.Identity(4), 'Pelvis': at(HIP, Vector(centre), turn(pelvis))}

    def rotate(bone, rotation):
        b = rig.data.bones[bone]
        t[bone] = at(b.head_local, t[b.parent.name] @ b.head_local, rotation)

    rotate('Spine', turn(spine))
    rotate('Chest', turn(chest))
    rotate('Neck', turn(neck))
    rotate('Head', turn(head-4))
    for s, d in SIDES:
        if name == 'Telemark':
            # Right foot forward. The rear heel comes up over the binding.
            foot = ((.220, -.128, 0), 0, 0) if d < 0 else ((-.49, .128, 0), 54, 0)
            arms = [(-.09, d*.99, -.09), (.10, d*.99, .10), (.12, d*.99, .18)]
            twist = 70
        elif name == 'Flight':
            foot = ((0, d*offset, 0), heel, yaw)
            arms = [(-1, d*.41, -.08), (-1, d*.09, -.12), (-1, d*.12, -.19)]
            twist = 63
        elif name == 'Takeoff':
            foot = ((0, d*.145, 0), 7, 0)
            arms = [(-1, d*.18, .24), (-1, d*.09, .31), (-1, d*.08, .28)]
            twist = 72
        else:
            foot = ((0, d*.145, 0), 0, 0)
            arms = [(-1, d*.10, -.08), (-1, -d*.13, -.10), (-1, -d*.23, -.15)]
            twist = 87
        solve_leg(rig, t, s, d, *foot)
        for part, direction, roll in zip(('UpperArm.', 'Forearm.', 'Hand.'), arms, (0, .4, 1)):
            bone = part+s
            target = Vector(direction).normalized()
            spin = Matrix.Rotation(radians(d*twist*roll), 4, target)
            joint = rig.data.bones[bone]
            rotate(bone, spin @ aim(joint.tail_local - joint.head_local, target))
    return t


def correct_inrun(suit, source, transforms):
    # Inverse linear skinning preserves the sculpted deep tuck through
    # extreme knee/hip compression without replacing the underlying rig.
    suit.shape_key_add(name='Basis')
    key = suit.shape_key_add(name='Inrun fit')
    for v, goal in zip(suit.data.vertices, source.data.vertices, strict=True):
        skin = sum((transforms[suit.vertex_groups[g.group].name] * g.weight for g in v.groups),
                   Matrix.Identity(4)*0)
        key.data[v.index].co = skin.inverted() @ goal.co
    return key


def hold(target, name, start):
    # Named tracks make the same four static samples independently
    # selectable in Blender's NLA editor and as glTF animation clips.
    anim = target.animation_data
    action = anim.action
    action.name = name + ' · ' + target.name
    slot = anim.action_slot
    anim.action = None
    track = anim.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, start, action)
    strip.action_slot = slot
    strip.extrapolation = 'NOTHING'
    strip.blend_type = 'REPLACE'


def build(scene, source):
    meshes = list(scene.objects)
    rig = skeleton(scene)
    for obj in meshes:
        bind(obj, rig)
    suit = scene.objects['Suit']
    fit = correct_inrun(suit, source, stance(rig, 'Inrun'))
    for name, (start, label) in POSES.items():
        scene.timeline_markers.new(label, frame=start)
        transforms = stance(rig, name)
        for b in rig.pose.bones:
            rest = b.bone.matrix_local
            parent = transforms[b.parent.name] if b.parent else Matrix.Identity(4)
            b.matrix_basis = rest.inverted() @ parent.inverted() @ transforms[b.name] @ rest
            for frame in (0, 10):
                b.keyframe_insert('rotation_quaternion', frame=frame)
                if b.name == 'Pelvis':
                    b.keyframe_insert('location', frame=frame)
        hold(rig, name, start)
        fit.value = float(name == 'Inrun')
        for frame in (0, 10):
            fit.keyframe_insert('value', frame=frame)
        hold(suit.data.shape_keys, name, start)
    scene.timeline_markers.new('База', frame=BASE)
    scene.frame_start, scene.frame_end = BASE, 40
    scene.frame_set(1)
    bpy.context.view_layer.update()
    return rig
