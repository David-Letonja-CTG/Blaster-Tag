# Turns a folder of numbered JPEG frames into an H.264 MP4 with Blender's built-in FFmpeg.
# Run: blender -b -P scripts/media/tomp4.py -- <frames dir> <out.mp4> [fps]
import bpy, os, sys
argv = sys.argv[sys.argv.index('--') + 1:]
src, dst = argv[0], argv[1]
fps = int(argv[2]) if len(argv) > 2 else 30
files = sorted(f for f in os.listdir(src) if f.endswith('.jpg'))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
img = bpy.data.images.load(os.path.join(src, files[0]))
w, h = img.size
sc.render.resolution_x, sc.render.resolution_y = w - w % 2, h - h % 2
sc.render.resolution_percentage = 100
sc.render.fps = fps
ed = sc.sequence_editor_create()
coll = getattr(ed, 'strips', None) or ed.sequences
s = coll.new_image('v', os.path.join(src, files[0]), 1, 1)
for f in files[1:]:
    s.elements.append(f)
sc.frame_start, sc.frame_end = 1, len(files)
sc.view_settings.view_transform = 'Standard'
r = sc.render
r.image_settings.file_format = 'FFMPEG'
r.ffmpeg.format = 'MPEG4'
r.ffmpeg.codec = 'H264'
r.ffmpeg.constant_rate_factor = 'HIGH'
r.ffmpeg.ffmpeg_preset = 'GOOD'
r.ffmpeg.gopsize = 30
r.filepath = dst
bpy.ops.render.render(animation=True)
print('MP4', dst, len(files))
