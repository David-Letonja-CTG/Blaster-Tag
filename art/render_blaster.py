# Renders the on-screen blaster (spec: blaster / the blaster on screen) from Kenney's
# Blaster Kit model (CC0, art/source/). A first-person view: the blaster held at the lower right,
# pointing into the scene. Writes public/img/blaster.png (transparent) and
# public/img/blaster.json with the muzzle's position in the picture, for the beam.
#
#   blender -b -P art/render_blaster.py
import bpy, json, math, os
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'art', 'source', 'blaster-a.glb')
OUT = os.path.join(ROOT, 'public', 'img')
SIZE = 900  # square picture; the page scales it

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
verts = [o.matrix_world @ v.co for o in meshes for v in o.data.vertices]

lo = Vector((min(v.x for v in verts), min(v.y for v in verts), min(v.z for v in verts)))
hi = Vector((max(v.x for v in verts), max(v.y for v in verts), max(v.z for v in verts)))
center = (lo + hi) / 2
size = hi - lo
print('blaster bounds', tuple(round(c, 3) for c in size))

# The barrel runs along the longest horizontal axis. Kenney's blasters all point toward +Y once
# imported into Blender (checked by rendering: -Y shows the muzzle facing the eye).
axis = 0 if size.x >= size.y else 1
sign = 1
fwd = Vector((0, 0, 0))
fwd[axis] = sign
up = Vector((0, 0, 1))
right = fwd.cross(up).normalized()
length = size[axis]

# The muzzle: the middle of the front face of the barrel (front-most vertices above the grip).
front = max(v[axis] * sign for v in verts)
tip = [v for v in verts if v[axis] * sign > front - length * 0.04]
muzzle = sum(tip, Vector()) / len(tip)

# The eye: behind, left of and above the blaster, looking along it and a little down, so the
# blaster sits at the lower right and points toward the middle of the view.
eye = center - fwd * length * 1.15 - right * length * 0.42 + up * length * 0.42
look = center + fwd * length * 3.2 - right * length * 0.35 + up * length * 0.05
cam_data = bpy.data.cameras.new('eye')
cam_data.lens = 30
# Pan the frame onto the blaster (it sits low right in the eye's view), so the picture is mostly
# blaster: the grip runs off the bottom edge, as if held.
cam_data.shift_x = 0.3
cam_data.shift_y = -0.2
cam_data.sensor_fit = 'HORIZONTAL'
cam_data.sensor_width = 22
cam = bpy.data.objects.new('eye', cam_data)
bpy.context.scene.collection.objects.link(cam)
cam.location = eye
cam.rotation_euler = (look - eye).to_track_quat('-Z', 'Y').to_euler()
bpy.context.scene.camera = cam


def light(name, kind, energy, color, location, target=None, size_=1.0):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = color
    if kind == 'AREA':
        data.size = size_
    obj = bpy.data.objects.new(name, data)
    obj.location = location
    if target is not None:
        obj.rotation_euler = (target - location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(obj)


# Key light from above the shoulder, a cyan neon rim from the right (the game's colour), and a
# soft fill, so the toy colours stay readable against any camera picture.
light('key', 'SUN', 3.0, (1, 0.97, 0.92), center + Vector((0, 0, 1)), center + right * 0.4 - up)
light('rim', 'AREA', 60 * length ** 2, (0.2, 0.95, 1.0),
      center + right * length * 0.9 + up * length * 0.2 + fwd * length * 0.3, center, length)
light('fill', 'AREA', 25 * length ** 2, (1, 0.6, 0.85),
      center - right * length * 1.2 - fwd * length * 0.6 + up * length * 0.6, center, length * 1.5)

world = bpy.data.worlds.new('world')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.06, 0.1, 1)
world.node_tree.nodes['Background'].inputs[1].default_value = 0.6
bpy.context.scene.world = world

scene = bpy.context.scene
for engine in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'):
    try:
        scene.render.engine = engine
        break
    except TypeError:
        pass
scene.render.film_transparent = True
scene.render.resolution_x = SIZE
scene.render.resolution_y = SIZE
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
os.makedirs(OUT, exist_ok=True)
scene.render.filepath = os.path.join(OUT, 'blaster.png')
bpy.ops.render.render(write_still=True)

# Where the muzzle lands in the picture, from the top left, as fractions of the picture.
p = world_to_camera_view(scene, cam, muzzle)
with open(os.path.join(OUT, 'blaster.json'), 'w') as f:
    json.dump({'muzzleX': round(p.x, 3), 'muzzleY': round(1 - p.y, 3)}, f)
print('muzzle at', round(p.x, 3), round(1 - p.y, 3))
