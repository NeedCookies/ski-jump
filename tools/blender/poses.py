"""One bind pose, four editable holds and a sampled takeoff. +X points along the skis, +Y left."""
from math import cos, radians, sin, sqrt
from mathutils import Matrix, Vector
import bpy

POSES = {
    'Inrun': (1, 'Разгон'),
    'Takeoff': (11, 'Отталкивание'),
    'Flight': (21, 'Выход в полёт'),
    'Telemark': (31, 'Телемарк'),
}
BASE = 0
SIDES = (('L', 1), ('R', -1))
HIP = Vector((0, 0, .984))
SHOULDER = Vector((-.01, .196, 1.475))
HEAD = Vector((.018, 0, 1.745))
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
            b.use_connect = name != 'Head' and (b.parent.tail - b.head).length < .00001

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


# The source clips are replays filmed off a screen. Match poses by event,
# not by playback speed. Source frames are zero-based, approximate.
# Sample    jump3    jump4
#  0          28        0   tuck
#  8          80       48   hips rising, shoulders forward
# 14         116       80   release
# 20         152      120   hands dropping, skis starting to fan out
# 30         216      192   wrists by thighs
# 48         344      320   flight
START = 41
RELEASE = 14
END = 48
FPS = 60

# Lean of the ankle-to-hip line from vertical, knee flexion (0 = straight),
# heel angle, half track in metres, ski yaw. All angles in degrees.
LEGS = [
    (0, -17.829, 126.332, 0, .145, 0),
    (4, -12, 111, 0, .145, 0),
    (8, -6, 79, 0, .145, 0),
    (11, 3, 47, 1, .145, 0),
    (RELEASE, 15, 10, 5, .145, 0),
    (16, 21, 2, 8, .145, 0),
    (20, 33, 2, 12, .158, 2),
    (30, 55, 2, 16, .238, 8),
    (40, 71, 2, 18, .301, 12),
    (END, 78.034, 1.91, 18, .325, 13),
]

# Pelvis, spine, chest, neck and head pitch. The legs open first.
TORSO = [
    (0, 47, 75, 89, 41, -4),
    (6, 39, 76, 86, 40, -3),
    (10, 31, 70, 80, 38, -1),
    (RELEASE, 30, 65, 77, 37, 0),
    (20, 40, 62, 70, 36, 0),
    (30, 58, 68, 76, 39, 2),
    (END, 90, 96, 95, 50, 13),
]

# Upper arm, forearm and glove directions (lateral, vertical per metre
# backwards), then wrist roll. Hands trail during the push, then tuck in.
ARMS = [
    (0, .10, -.08, -.13, -.10, -.23, -.15, 87),
    (8, .40, -.09, -.17, -.12, -.16, -.17, 81),
    (RELEASE, .41, -.03, -.11, -.05, -.13, -.08, 72),
    (17, .41, -.10, -.10, -.14, -.10, -.18, 70),
    (24, .41, -.46, -.04, -.49, -.02, -.54, 65),
    (32, .41, -.36, .01, -.40, .02, -.46, 63),
    (END, .41, -.08, .09, -.12, .12, -.19, 63),
]


def sample(keys, frame):
    # Shape-preserving Hermite slopes avoid overshooting straight knees
    # or unweighting a heel before the end of the table.
    i = next(i for i, key in enumerate(keys[1:]) if frame <= key[0])
    a, b = keys[i:i+2]
    dt = b[0]-a[0]
    t = (frame-a[0])/dt

    def slope(k, j):
        if k == 0 or k == len(keys)-1:
            return 0
        left, mid, right = keys[k-1:k+2]
        u = (mid[j]-left[j])/(mid[0]-left[0])
        v = (right[j]-mid[j])/(right[0]-mid[0])
        return 2*u*v/(u+v) if u*v > 0 else 0

    return [a[j] + (b[j]-a[j])*t*t*(3-2*t)
            + dt*t*(1-t)*((1-t)*slope(i, j)-t*slope(i+1, j))
            for j in range(1, len(a))]


def stance(rig, frame):
    if frame is None:  # Asymmetric telemark, outside the takeoff sequence.
        centre = Vector((0, 0, .79))
        pelvis, spine, chest, neck, head = 12, 18, 19, 15, 3
    else:
        lean, flex, heel, offset, yaw = sample(LEGS, frame)
        pelvis, spine, chest, neck, head = sample(TORSO, frame)
        uy, uz, fy, fz, hy, hz, twist = sample(ARMS, frame)
        # Reconstruct the pelvis from the bent leg length and lateral
        # ski separation, keeping both toe pins fixed in ski coordinates.
        local = Vector((PIN.x, 0, PIN.z)) + turn(heel) @ (ANKLE-PIN)
        ankle = Vector((0, offset, 0)) + turn(yaw, 'Z') @ local
        thigh = rig.data.bones['Thigh.L']
        a, b = thigh.length, rig.data.bones['Shin.L'].length
        reach = sqrt(a*a + b*b + 2*a*b*cos(radians(flex)) - (ankle.y-thigh.head_local.y)**2)
        centre = Vector((ankle.x + reach*sin(radians(lean)), 0, ankle.z + reach*cos(radians(lean))))
    t = {'Root': Matrix.Identity(4), 'Pelvis': at(HIP, centre, turn(pelvis))}

    def rotate(bone, rotation):
        b = rig.data.bones[bone]
        t[bone] = at(b.head_local, t[b.parent.name] @ b.head_local, rotation)

    rotate('Spine', turn(spine))
    rotate('Chest', turn(chest))
    rotate('Neck', turn(neck))
    rotate('Head', turn(head-4 + (12 if frame is not None else 0)))
    if frame is not None:
        t['Head'].translation += Vector((-.020, 0, .025))
    for s, d in SIDES:
        if frame is None:
            # Right foot forward. The rear heel comes up over the binding.
            foot = ((.220, -.128, 0), 0, 0) if d < 0 else ((-.49, .128, 0), 54, 0)
            arms = [(-.09, d*.99, -.09), (.10, d*.99, .10), (.12, d*.99, .18)]
            twist = 70
        else:
            foot = ((0, d*offset, 0), heel, yaw)
            arms = [(-1, d*uy, uz), (-1, d*fy, fz), (-1, d*hy, hz)]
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
        if all(suit.vertex_groups[g.group].name in ('Neck', 'Head') for g in v.groups):
            continue  # Keep the collar anchored to the underside of the head.
        skin = sum((transforms[suit.vertex_groups[g.group].name] * g.weight for g in v.groups),
                   Matrix.Identity(4)*0)
        key.data[v.index].co = skin.inverted() @ goal.co
    return key


def track_action(target, name, start):
    # Named tracks make the poses and motion independently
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


def key_pose(rig, fit, frame, time):
    transforms = stance(rig, frame)
    for b in rig.pose.bones:
        rest = b.bone.matrix_local
        parent = transforms[b.parent.name] if b.parent else Matrix.Identity(4)
        b.matrix_basis = rest.inverted() @ parent.inverted() @ transforms[b.name] @ rest
        b.keyframe_insert('rotation_quaternion', frame=time)
        if b.name in ('Pelvis', 'Head'):
            b.keyframe_insert('location', frame=time)
    fit.value = 0 if frame is None else sample([(0, 1), (6, .6), (12, 0)], min(frame, 12))[0]
    fit.keyframe_insert('value', frame=time)


def build(scene, source):
    meshes = list(scene.objects)
    rig = skeleton(scene)
    for obj in meshes:
        bind(obj, rig)
    suit = scene.objects['Suit']
    fit = correct_inrun(suit, source, stance(rig, 0))
    scene.render.fps = FPS
    samples = {'Inrun': 0, 'Takeoff': RELEASE, 'Flight': END, 'Telemark': None}
    for name, (start, label) in POSES.items():
        scene.timeline_markers.new(label, frame=start)
        for time in (0, 10):
            key_pose(rig, fit, samples[name], time)
        for target in (rig, suit.data.shape_keys):
            track_action(target, name, start)

    for frame in range(END+1):
        key_pose(rig, fit, frame, frame)
    for target in (rig, suit.data.shape_keys):
        track_action(target, 'PushOff', START)
    scene.timeline_markers.new('База', frame=BASE)
    for frame, label in [(0, 'Начало толчка'), (RELEASE, 'Отрыв'), (END, 'Полёт')]:
        scene.timeline_markers.new(label, frame=START+frame)
    scene.frame_start, scene.frame_end = BASE, START+END
    scene.frame_preview_start, scene.frame_preview_end = START, START+END
    scene.frame_set(1)
    bpy.context.view_layer.update()
    return rig
