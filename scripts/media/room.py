# Renders camera footage for the gameplay videos: a living room seen from a phone held at chest
# height. See docs/architecture.md, "Gameplay videos".
# Run: blender -b -P scripts/media/room.py -- <out_dir> <match|practice|far> [frames]
# far: a long open room, the player in the red shirt about 15 m away (the zoom clip).
# Writes <clip>.y4m (a fake camera for Chromium) and <clip>-track.json (the camera's turn and tilt
# per frame, in the game's convention: yaw grows turning right, pitch grows tilting up).
import bpy, math, sys, json, os
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:]
OUT, CLIP = argv[0], argv[1]
FPS, LOOP = 30, 12.0
FRAMES = int(argv[2]) if len(argv) > 2 else int(FPS * LOOP)
W, H = 432, 768
TAU = math.tau

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE_NEXT'
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.render.fps = FPS
sc.frame_start, sc.frame_end = 1, FRAMES
sc.render.use_motion_blur = True
sc.render.motion_blur_shutter = 0.35
sc.view_settings.view_transform = 'Standard'
sc.view_settings.exposure = 0.2
sc.render.image_settings.file_format = 'PNG'
ee = sc.eevee
ee.taa_render_samples = 40
try:
    ee.use_raytracing = False
    ee.use_shadows = True
except Exception:
    pass
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.6, 0.7, 1)
world.node_tree.nodes['Background'].inputs[1].default_value = 0.35

def srgb(c):
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c)

def mat(name, color, rough=0.7, emit=0.0, metal=0.0, noise=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(color), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*srgb(color), 1)
        b.inputs['Emission Strength'].default_value = emit
    if noise:  # wood planks or fabric: a wave texture modulating the colour
        tex = nt.nodes.new('ShaderNodeTexWave'); tex.inputs['Scale'].default_value = noise
        tex.inputs['Distortion'].default_value = 6
        ramp = nt.nodes.new('ShaderNodeMixRGB'); ramp.blend_type = 'MULTIPLY'
        ramp.inputs[0].default_value = 0.25
        ramp.inputs[1].default_value = (*srgb(color), 1)
        nt.links.new(tex.outputs['Color'], ramp.inputs[2])
        nt.links.new(ramp.outputs[0], b.inputs['Base Color'])
    return m

def obj_finish(o, m, bevel=0.0, smooth=False, sub=0):
    o.data.materials.append(m)
    if bevel:
        mod = o.modifiers.new('b', 'BEVEL'); mod.width = bevel; mod.segments = 3
    if sub:
        o.modifiers.new('s', 'SUBSURF').levels = sub
    if smooth:
        bpy.ops.object.shade_smooth()
    return o

def box(loc, size, m, bevel=0.01, parent=None):
    bpy.ops.mesh.primitive_cube_add(location=loc)
    o = bpy.context.object; o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    bpy.ops.object.transform_apply(scale=True)
    obj_finish(o, m, bevel=bevel)
    if parent: o.parent = parent
    return o

def ball(loc, scale, m, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(location=loc, segments=32, ring_count=16)
    o = bpy.context.object; o.scale = scale
    obj_finish(o, m, smooth=True)
    if parent: o.parent = parent
    return o

def limb(a, b, r, m, parent=None, r2=None):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a; L = float(np.linalg.norm(d))
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=r, radius2=r2 or r, depth=L,
                                    location=tuple((a + b) / 2))
    o = bpy.context.object
    o.rotation_mode = 'QUATERNION'
    from mathutils import Vector
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(d / L))
    obj_finish(o, m, smooth=True)
    # round the ends
    for p in (a, b):
        ball(tuple(p), (r, r, r) if p is a else ((r2 or r),) * 3, m, parent)
    if parent: o.parent = parent
    return o

# ---- the room ----
wall = mat('wall', (0.86, 0.83, 0.78), 0.9)
accent = mat('accent', (0.42, 0.52, 0.55), 0.9)
wood = mat('wood', (0.55, 0.40, 0.27), 0.5, noise=3)
dark_wood = mat('dwood', (0.30, 0.22, 0.16), 0.5, noise=4)
sofa_m = mat('sofa', (0.36, 0.40, 0.48), 0.95)
cushion = mat('cushion', (0.85, 0.75, 0.45), 0.95)
rug_m = mat('rug', (0.24, 0.27, 0.38), 1.0, noise=12)
glass = mat('sky', (0.85, 0.92, 1.0), 0.2, emit=3.5)
white = mat('white', (0.93, 0.93, 0.92), 0.4)
black = mat('black', (0.05, 0.05, 0.06), 0.3)
screen = mat('tv', (0.08, 0.12, 0.2), 0.15, emit=0.6)
leaf = mat('leaf', (0.18, 0.42, 0.20), 0.6)
pot = mat('pot', (0.80, 0.78, 0.74), 0.5)
books = [mat(f'book{i}', c, 0.7) for i, c in enumerate(
    [(0.2, 0.35, 0.6), (0.85, 0.75, 0.3), (0.3, 0.55, 0.5), (0.45, 0.3, 0.55), (0.9, 0.9, 0.85)])]
curtain = mat('curtain', (0.88, 0.85, 0.76), 1.0)
frame_m = mat('frame', (0.15, 0.15, 0.15), 0.5)
art = [mat('art0', (0.25, 0.5, 0.7), 0.6, emit=0.05), mat('art1', (0.9, 0.8, 0.4), 0.6, emit=0.05)]

RW, RD, RH = 7.0, (19.0 if CLIP == 'far' else 8.0), 2.7  # x from -3.5 to 3.5, y from -RD/2 to RD/2
box((0, 0, -0.05), (RW, RD, 0.1), wood, 0)
box((0, 0, RH + 0.05), (RW, RD, 0.1), wall, 0)
box((0, RD / 2 + 0.05, RH / 2), (RW, 0.1, RH), accent, 0)     # front wall
box((-RW / 2 - 0.05, 0, RH / 2), (0.1, RD, RH), wall, 0)       # left
box((RW / 2 + 0.05, 0, RH / 2), (0.1, RD, RH), wall, 0)        # right
box((0, -RD / 2 - 0.05, RH / 2), (RW, 0.1, RH), wall, 0)       # behind
for x in (-RW / 2, RW / 2):                                     # skirting
    box((x + (0.02 if x < 0 else -0.02), 0, 0.05), (0.03, RD, 0.1), white, 0)
box((0, RD / 2 - 0.02, 0.05), (RW, 0.03, 0.1), white, 0)

# window with curtains on the front wall, right
box((1.9, RD / 2 - 0.01, 1.45), (1.5, 0.04, 1.3), glass, 0)
box((1.9, RD / 2 - 0.04, 1.45), (0.05, 0.05, 1.3), white, 0)
box((1.9, RD / 2 - 0.04, 1.45), (1.5, 0.05, 0.05), white, 0)
box((1.9, RD / 2 - 0.05, 0.78), (1.7, 0.12, 0.05), white, 0)
for x in (0.95, 2.85):
    box((x, RD / 2 - 0.12, 1.35), (0.35, 0.1, 2.5), curtain, 0.03)
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.0; sun.angle = 0.08
so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
so.rotation_euler = (math.radians(55), 0, math.radians(160))
area = bpy.data.lights.new('win', 'AREA'); area.energy = 260; area.size = 1.5; area.size_y = 1.3
area.shape = 'RECTANGLE'; area.color = (0.9, 0.95, 1.0)
ao = bpy.data.objects.new('win', area); sc.collection.objects.link(ao)
ao.location = (1.9, RD / 2 - 0.15, 1.45); ao.rotation_euler = (math.radians(90), 0, 0)
ceil = bpy.data.lights.new('ceil', 'AREA'); ceil.energy = 320; ceil.size = 2.4; ceil.color = (1, 0.9, 0.78)
co = bpy.data.objects.new('ceil', ceil); sc.collection.objects.link(co); co.location = (0, 0.5, RH - 0.05)
ball((0, 0.5, RH - 0.08), (0.28, 0.28, 0.06), mat('lamp', (1, 0.95, 0.85), 0.3, emit=4))
if CLIP == 'far':  # the long room's far end gets its own ceiling light
    c2 = bpy.data.lights.new('ceil2', 'AREA'); c2.energy = 320; c2.size = 2.4; c2.color = (1, 0.9, 0.78)
    c2o = bpy.data.objects.new('ceil2', c2); sc.collection.objects.link(c2o); c2o.location = (0.5, RD / 2 - 2.6, RH - 0.05)
    ball((0.5, RD / 2 - 2.6, RH - 0.08), (0.28, 0.28, 0.06), bpy.data.materials['lamp'])

# sofa against the front wall, left
sx, sy = -1.3, RD / 2 - 0.55
box((sx, sy, 0.22), (2.2, 0.9, 0.3), sofa_m, 0.05)
box((sx, sy + 0.33, 0.62), (2.2, 0.25, 0.65), sofa_m, 0.08)
for x in (sx - 1.05, sx + 1.05):
    box((x, sy, 0.45), (0.22, 0.9, 0.55), sofa_m, 0.06)
for x in (sx - 0.48, sx + 0.48):
    box((x, sy - 0.05, 0.45), (0.92, 0.72, 0.16), sofa_m, 0.06)
box((sx - 0.7, sy + 0.15, 0.68), (0.4, 0.14, 0.38), cushion, 0.06)
box((sx + 0.75, sy + 0.15, 0.68), (0.4, 0.14, 0.38), accent, 0.06)
for x in (sx - 1.0, sx + 1.0):
    for y in (sy - 0.35, sy + 0.35):
        box((x, y, 0.04), (0.05, 0.05, 0.08), dark_wood, 0)
# pictures above the sofa
for i, x in enumerate((sx - 0.45, sx + 0.45)):
    box((x, RD / 2 - 0.03, 1.7), (0.62, 0.03, 0.46), frame_m, 0.005)
    box((x, RD / 2 - 0.05, 1.7), (0.54, 0.02, 0.38), art[i], 0)
# rug and coffee table
box((-0.3, 1.6, 0.005), (3.0, 2.0, 0.01), rug_m, 0)
box((-1.2, 2.1, 0.38), (1.1, 0.55, 0.05), wood, 0.01)
for x in (-1.7, -0.7):
    for y in (1.88, 2.32):
        box((x, y, 0.18), (0.05, 0.05, 0.36), dark_wood, 0)
box((-1.35, 2.05, 0.43), (0.22, 0.16, 0.04), books[0], 0.005)
ball((-0.9, 2.15, 0.46), (0.07, 0.07, 0.05), pot)
# plant in the front-right corner
bpy.ops.mesh.primitive_cylinder_add(radius=0.2, depth=0.45, location=(3.05, RD / 2 - 0.45, 0.225))
obj_finish(bpy.context.object, pot, bevel=0.02)
import random
rnd = random.Random(4)
for i in range(26):
    a = rnd.uniform(0, TAU); r = rnd.uniform(0.05, 0.35); z = rnd.uniform(0.6, 1.6)
    ball((3.05 + r * math.cos(a), RD / 2 - 0.45 + r * math.sin(a), z), (0.16, 0.06, 0.04), leaf).rotation_euler = (
        rnd.uniform(-0.6, 0.6), rnd.uniform(-0.6, 0.6), a)
limb((3.05, RD / 2 - 0.45, 0.4), (3.05, RD / 2 - 0.45, 1.4), 0.02, dark_wood)
# TV on a low cabinet on the left wall
box((-RW / 2 + 0.25, 0.3, 0.25), (0.45, 1.8, 0.5), dark_wood, 0.01)
box((-RW / 2 + 0.07, 0.3, 1.25), (0.06, 1.45, 0.84), black, 0.01)
box((-RW / 2 + 0.105, 0.3, 1.25), (0.01, 1.38, 0.77), screen, 0)
box((-RW / 2 + 0.25, -0.35, 0.62), (0.15, 0.15, 0.25), books[2], 0.02)
# bookshelf on the right wall
bx = RW / 2 - 0.2
box((bx, 0.4, 0.95), (0.35, 1.2, 1.9), white, 0.01)
for z in (0.08, 0.5, 0.95, 1.4, 1.86):
    box((bx - 0.02, 0.4, z), (0.33, 1.14, 0.03), dark_wood, 0)
for z in (0.1, 0.52, 0.97, 1.42):
    y = -0.12
    while y < 0.9:
        w = rnd.uniform(0.03, 0.07); h = rnd.uniform(0.24, 0.36)
        box((bx - 0.03, y, z + h / 2 + 0.015), (0.25, w, h), rnd.choice(books), 0.004)
        y += w + 0.008 + (0.15 if rnd.random() < 0.08 else 0)
# a door on the right wall, behind the shelf
box((RW / 2 - 0.02, -1.8, 1.02), (0.04, 0.95, 2.04), white, 0.01)
box((RW / 2 - 0.06, -1.45, 1.0), (0.05, 0.12, 0.03), black, 0.005)
# floor lamp left of the sofa
limb((-2.95, RD / 2 - 0.5, 0.02), (-2.95, RD / 2 - 0.5, 1.6), 0.015, black)
bpy.ops.mesh.primitive_cone_add(radius1=0.22, radius2=0.14, depth=0.3, location=(-2.95, RD / 2 - 0.5, 1.68))
obj_finish(bpy.context.object, mat('shade', (0.95, 0.9, 0.8), 0.9, emit=1.2))
lp = bpy.data.lights.new('lamp', 'POINT'); lp.energy = 60; lp.color = (1, 0.82, 0.6)
lo = bpy.data.objects.new('lamp', lp); sc.collection.objects.link(lo); lo.location = (-2.95, RD / 2 - 0.5, 1.55)

# ---- the player in the red shirt (match clip only) ----
def path(t):
    """Bor's feet, facing the camera, over a seamless loop."""
    u = TAU * t / LOOP
    if CLIP == 'far':  # far away by the sofa, stepping a little
        return 0.8 + 0.45 * math.sin(u) + 0.15 * math.sin(3 * u + 0.7), RD / 2 - 2.6 + 0.2 * math.sin(2 * u), 0.0
    x = 1.05 * math.sin(u) + 0.35 * math.sin(3 * u + 0.7)
    y = 0.7 + 0.35 * math.sin(2 * u)
    duck = math.exp(-((t - 7.6) / 0.45) ** 2)  # one duck at 7.6 s
    return x, y, duck

if CLIP in ('match', 'far'):
    red = mat('shirt', (0.86, 0.07, 0.11), 0.85)
    jeans = mat('jeans', (0.13, 0.17, 0.27), 0.9)
    skin = mat('skin', (0.80, 0.64, 0.52), 0.55)
    hair = mat('hair', (0.17, 0.11, 0.07), 0.7)
    shoe = mat('shoe', (0.92, 0.92, 0.9), 0.5)
    rig = bpy.data.objects.new('bor', None); sc.collection.objects.link(rig)
    upper = bpy.data.objects.new('upper', None); sc.collection.objects.link(upper); upper.parent = rig
    legs = bpy.data.objects.new('legs', None); sc.collection.objects.link(legs); legs.parent = rig
    # facing -Y (toward the camera)
    for sxs in (-1, 1):
        limb((0.1 * sxs, 0, 0.1), (0.1 * sxs, 0, 0.92), 0.075, jeans, legs, 0.085)
        box((0.1 * sxs, -0.05, 0.04), (0.11, 0.27, 0.08), shoe, 0.03, legs)
    limb((0, 0, 0.86), (0, 0, 0.95), 0.14, jeans, upper)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=1, depth=0.62, location=(0, 0, 1.2))
    t_ = bpy.context.object; t_.scale = (0.2, 0.125, 1); bpy.ops.object.transform_apply(scale=True)
    obj_finish(t_, red, bevel=0.06, smooth=True); t_.parent = upper
    ball((0, 0, 1.47), (0.225, 0.13, 0.09), red, upper)
    for sxs in (-1, 1):
        sh = (0.21 * sxs, 0, 1.44); el = (0.24 * sxs, -0.12, 1.18); hd = (0.07 * sxs, -0.42, 1.3)
        limb(sh, (0.225 * sxs, -0.04, 1.3), 0.068, red, upper)
        limb((0.225 * sxs, -0.04, 1.3), el, 0.045, skin, upper)
        limb(el, hd, 0.04, skin, upper, 0.035)
        ball(hd, (0.045, 0.05, 0.055), skin, upper)
    box((0, -0.45, 1.33), (0.08, 0.012, 0.16), black, 0.006, upper)   # the phone, back to us
    ball((0.022, -0.457, 1.39), (0.012, 0.004, 0.012), mat('lens', (0.3, 0.3, 0.35), 0.1), upper)
    limb((0, 0, 1.5), (0, 0, 1.6), 0.055, skin, upper)
    ball((0, 0, 1.72), (0.105, 0.115, 0.13), skin, upper)
    ball((0, 0.02, 1.76), (0.112, 0.115, 0.115), hair, upper)
    for sxs in (-1, 1):
        ball((0.04 * sxs, -0.105, 1.73), (0.012, 0.006, 0.008), black, upper)
    for f in range(1, FRAMES + 1):
        t = (f - 1) / FPS
        x, y, duck = path(t)
        x2, _, _ = path(t + 1 / FPS)
        vx = (x2 - x) * FPS
        rig.location = (x, y, 0); rig.keyframe_insert('location', frame=f)
        rig.rotation_euler = (0, math.radians(-4 * vx), math.radians(-8 * vx))
        rig.keyframe_insert('rotation_euler', frame=f)
        step = abs(math.sin(TAU * t * 1.6)) * min(1, abs(vx))
        upper.location = (0, 0.05 * duck, 0.03 * step - 0.42 * duck)
        upper.rotation_euler = (math.radians(-18 * duck), 0, 0)
        upper.keyframe_insert('location', frame=f); upper.keyframe_insert('rotation_euler', frame=f)
        legs.scale = (1, 1, 1 - 0.42 * duck); legs.keyframe_insert('scale', frame=f)

# ---- the camera: a phone held at chest height ----
cam_d = bpy.data.cameras.new('cam'); cam_d.sensor_fit = 'VERTICAL'; cam_d.angle_y = math.radians(60)
cam = bpy.data.objects.new('cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
CAM = (0.0, -RD / 2 + 0.9, 1.4)
cam.location = CAM

def shake(t):
    """Hand shake: a few sines that repeat over the loop (degrees)."""
    u = TAU * t / LOOP
    return (0.5 * math.sin(7 * u + 1) + 0.3 * math.sin(19 * u + 2),
            0.4 * math.sin(9 * u) + 0.25 * math.sin(23 * u + 1.3),
            0.6 * math.sin(5 * u + 0.4))

def view(t):
    jy, jp, roll = shake(t)
    if CLIP in ('match', 'far'):
        x, y, duck = path(t - 0.28)  # the hand follows a little late
        cz = 1.22 - 0.42 * duck
        yaw = math.degrees(math.atan2(x - CAM[0], y - CAM[1]))
        pitch = math.degrees(math.atan2(cz - CAM[2], math.hypot(x - CAM[0], y - CAM[1])))
    else:  # practice: turns between three spots (where the drones are put), resting on each
        spots = [(-28, 5), (4, 2), (30, 7), (4, 2)]
        seg = LOOP / len(spots)
        i = int(t // seg) % len(spots); k = (t % seg) / seg
        a, b = spots[i], spots[(i + 1) % len(spots)]
        m = 0 if k < 0.62 else (k - 0.62) / 0.38
        m = m * m * (3 - 2 * m)
        yaw = a[0] + (b[0] - a[0]) * m
        pitch = a[1] + (b[1] - a[1]) * m
    return yaw + jy, pitch + jp, roll

track = []
for f in range(1, FRAMES + 1):
    yaw, pitch, roll = view((f - 1) / FPS)
    cam.rotation_euler = (math.radians(90 + pitch), math.radians(roll), math.radians(-yaw))
    cam.keyframe_insert('rotation_euler', frame=f)
    track.append([round(yaw, 3), round(pitch, 3)])

os.makedirs(os.path.join(OUT, CLIP), exist_ok=True)
json.dump({'fps': FPS, 'frames': FRAMES, 'view': track}, open(os.path.join(OUT, f'{CLIP}-track.json'), 'w'))
sc.render.filepath = os.path.join(OUT, CLIP, 'f')
bpy.ops.render.render(animation=True)

# ---- PNG frames to a Y4M file for Chromium's fake camera, with a little sensor noise ----
rng = np.random.default_rng(1)
with open(os.path.join(OUT, f'{CLIP}.y4m'), 'wb') as y4m:
    y4m.write(f'YUV4MPEG2 W{W} H{H} F{FPS}:1 Ip A1:1 C420jpeg\n'.encode())
    for f in range(1, FRAMES + 1):
        img = bpy.data.images.load(os.path.join(OUT, CLIP, f'f{f:04d}.png'))
        px = np.empty(W * H * 4, np.float32); img.pixels.foreach_get(px)
        bpy.data.images.remove(img)
        rgb = px.reshape(H, W, 4)[::-1, :, :3] * 255
        rgb = np.clip(rgb + rng.normal(0, 2.2, rgb.shape), 0, 255)
        r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
        Y = 0.299 * r + 0.587 * g + 0.114 * b
        U = 128 - 0.1687 * r - 0.3313 * g + 0.5 * b
        V = 128 + 0.5 * r - 0.4187 * g - 0.0813 * b
        sub = lambda c: c.reshape(H // 2, 2, W // 2, 2).mean(axis=(1, 3))
        y4m.write(b'FRAME\n')
        for plane in (Y, sub(U), sub(V)):
            y4m.write(np.clip(plane + 0.5, 0, 255).astype(np.uint8).tobytes())
print('DONE', CLIP, FRAMES)
