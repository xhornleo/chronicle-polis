#!/usr/bin/env python3
"""
Chronicle Polis — Headless Blender 5.3 Cycles Realm Environment 3D-to-HD-2D VFX Pipeline

Renders 3 bespoke environmental 3D animated VFX spritesheets for the Live Continent Realm:
  1. assets/art/vfx/vfx_realm_sunbeams.png      (1024x128, 8x 128x128) — Diagonal golden-hour volumetric sun-shafts & drifting dust motes
  2. assets/art/vfx/vfx_realm_water.png         (768x96,   8x 96x96)   — Shimmering 3D specular turquoise water caustics & foam ripples
  3. assets/art/vfx/vfx_realm_border_spark.png  (768x96,   8x 96x96)   — Imperial golden frontier crest glints & rising light motes

Usage:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/blender/render_realm_vfx.py
"""

import math
import os
import random
import struct
import zlib
import bpy
from mathutils import Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(PROJECT_ROOT, "assets", "art", "vfx")
TMP_DIR = os.path.join(PROJECT_ROOT, "temp", "blender_realm_vfx")

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)


def srgb_ch_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_lin(hex_str: str) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    return (
        srgb_ch_to_linear(int(h[0:2], 16) / 255.0),
        srgb_ch_to_linear(int(h[2:4], 16) / 255.0),
        srgb_ch_to_linear(int(h[4:6], 16) / 255.0),
        1.0,
    )


def encode_rgba_png(width: int, height: int, rgba_bytes: bytes) -> bytes:
    def chunk(tag: bytes, payload: bytes) -> bytes:
        crc = zlib.crc32(tag + payload) & 0xFFFFFFFF
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", crc)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        row_start = y * stride
        raw.extend(rgba_bytes[row_start : row_start + stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(bytes(raw), level=9))
        + chunk(b"IEND", b"")
    )


def ensure_node_tree(id_block):
    if id_block.node_tree is None:
        id_block.use_nodes = True
    return id_block.node_tree


def reset_scene(res: int = 128, ortho_scale: float = 6.0, cam_tilt_deg: float = 20.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 2
    scene.cycles.diffuse_bounces = 0
    scene.cycles.glossy_bounces = 0
    scene.cycles.transmission_bounces = 0
    scene.cycles.transparent_max_bounces = 10

    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"

    try:
        scene.view_settings.view_transform = "Standard"
        scene.view_settings.look = "None"
        scene.view_settings.exposure = 0.0
    except Exception:
        pass

    world = bpy.data.worlds.new("RealmVfxWorld")
    scene.world = world
    wnt = ensure_node_tree(world)
    bg = wnt.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.0, 0.0, 0.0, 1.0)
        bg.inputs[1].default_value = 0.0

    cam_data = bpy.data.cameras.new("VfxCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale
    cam_obj = bpy.data.objects.new("VfxCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    tilt = math.radians(cam_tilt_deg)
    dist = 12.0
    cam_obj.location = (0.0, -dist * math.cos(tilt), dist * math.sin(tilt))
    cam_obj.rotation_euler = (math.radians(90.0 - cam_tilt_deg), 0.0, 0.0)
    return scene


def make_emissive_mat(name: str, hex_color: str, strength: float = 1.05, alpha: float = 0.85, fresnel_soft: bool = False):
    mat = bpy.data.materials.new(name)
    nt = ensure_node_tree(mat)
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    trans = nt.nodes.new("ShaderNodeBsdfTransparent")
    emis = nt.nodes.new("ShaderNodeEmission")
    emis.inputs["Color"].default_value = hex_lin(hex_color)
    emis.inputs["Strength"].default_value = strength

    mix = nt.nodes.new("ShaderNodeMixShader")
    if fresnel_soft:
        lw = nt.nodes.new("ShaderNodeLayerWeight")
        lw.inputs["Blend"].default_value = 0.45
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        # Soft center, feathered edge for volumetric god-rays
        ramp.color_ramp.elements[0].position = 0.0
        ramp.color_ramp.elements[0].color = (alpha, alpha, alpha, 1.0)
        ramp.color_ramp.elements[1].position = 0.78
        ramp.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
        nt.links.new(lw.outputs["Facing"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], mix.inputs["Fac"])
    else:
        mix.inputs["Fac"].default_value = max(0.0, min(1.0, alpha))

    nt.links.new(trans.outputs["BSDF"], mix.inputs[1])
    nt.links.new(emis.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


def load_rgba(filepath: str, target_w: int, target_h: int, pixel_block: int = 2) -> bytearray:
    img = bpy.data.images.load(filepath, check_existing=False)
    w, h = img.size[0], img.size[1]
    pixels = list(img.pixels[:])
    bpy.data.images.remove(img)
    out = bytearray(target_w * target_h * 4)
    for y in range(target_h):
        sy = min(h - 1, (y // pixel_block) * pixel_block + (pixel_block // 2))
        src_row = (h - 1 - sy) * w
        dst_row = y * target_w
        for x in range(target_w):
            sx = min(w - 1, (x // pixel_block) * pixel_block + (pixel_block // 2))
            si = (src_row + sx) * 4
            r, g, b, a = pixels[si], pixels[si + 1], pixels[si + 2], pixels[si + 3]
            if a < 0.015:
                r = g = b = a = 0.0
            di = (dst_row + x) * 4
            out[di] = int(min(1.0, r) * 255 + 0.5)
            out[di + 1] = int(min(1.0, g) * 255 + 0.5)
            out[di + 2] = int(min(1.0, b) * 255 + 0.5)
            out[di + 3] = int(min(1.0, a) * 255 + 0.5)
    return out


def render_strip(vfx_name: str, num_frames: int, res: int, ortho_scale: float, cam_tilt_deg: float, build_fn, pixel_block: int = 2):
    bufs = []
    for f in range(num_frames):
        p = f / num_frames  # Seamless looping 0..1
        scene = reset_scene(res=res, ortho_scale=ortho_scale, cam_tilt_deg=cam_tilt_deg)
        build_fn(f, p)
        tmp = os.path.join(TMP_DIR, f"{vfx_name}_{f:02d}.png")
        scene.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        bufs.append(load_rgba(tmp, res, res, pixel_block=pixel_block))

    total_w = res * num_frames
    strip = bytearray(total_w * res * 4)
    for idx, buf in enumerate(bufs):
        for y in range(res):
            s_off = y * res * 4
            d_off = (y * total_w + idx * res) * 4
            strip[d_off : d_off + res * 4] = buf[s_off : s_off + res * 4]
    out_path = os.path.join(OUT_DIR, f"{vfx_name}.png")
    png = encode_rgba_png(total_w, res, bytes(strip))
    with open(out_path, "wb") as fh:
        fh.write(png)
    print(f"[blender-realm-vfx] Wrote {out_path} ({total_w}x{res}, {len(png)/1024:.1f} KB)")


# 1. Diagonal Golden-Hour Volumetric God-Rays + Drifting Sunlit Dust Motes
def build_realm_sunbeams(f: int, p: float):
    phase = p * math.tau
    mat_beam1 = make_emissive_mat("SunBeam1", "#fef3c7", strength=1.15, alpha=0.22 + 0.08 * math.sin(phase), fresnel_soft=True)
    mat_beam2 = make_emissive_mat("SunBeam2", "#f59e0b", strength=1.10, alpha=0.16 + 0.07 * math.cos(phase), fresnel_soft=True)
    mat_mote = make_emissive_mat("SunMote", "#fef08a", strength=1.25, alpha=0.88)

    for idx, (ox, rad, tilt) in enumerate([(-1.3, 0.72, -30.0), (0.0, 0.92, -32.0), (1.35, 0.65, -28.0)]):
        sway = math.sin(phase + idx * 2.1) * 0.16
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=rad, depth=8.0, location=(ox + sway, 0.0, 0.1))
        cyl = bpy.context.active_object
        cyl.rotation_euler = Euler((0.0, math.radians(tilt), 0.0))
        cyl.data.materials.append(mat_beam1 if idx != 1 else mat_beam2)

    rng = random.Random(707)
    for i in range(18):
        bx = rng.uniform(-2.2, 2.2)
        bz = rng.uniform(-2.2, 2.2)
        mp = (p + i * 0.13) % 1.0
        mx = bx + math.sin(mp * math.tau + i) * 0.25
        mz = bz + mp * 0.9 - 0.45
        sz = 0.045 + 0.03 * math.sin(mp * math.pi)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=sz, location=(mx, -0.5, mz))
        bpy.context.active_object.data.materials.append(mat_mote)


# 2. Shimmering 3D Specular Turquoise Water Caustics & River Ripples
def build_realm_water(f: int, p: float):
    phase = p * math.tau
    mat_aqua = make_emissive_mat("WaterAqua", "#38bdf8", strength=1.08, alpha=0.68)
    mat_foam = make_emissive_mat("WaterFoam", "#e0f2fe", strength=1.25, alpha=0.92)
    mat_deep = make_emissive_mat("WaterDeep", "#0284c7", strength=0.95, alpha=0.58)

    for r in range(3):
        rp = (p + r * 0.33) % 1.0
        rad = 0.35 + rp * 1.95
        fade_a = math.sin(rp * math.pi)
        m = make_emissive_mat(f"Ring_{r}", "#bae6fd" if r % 2 == 0 else "#38bdf8", strength=1.18, alpha=fade_a * 0.85)
        bpy.ops.mesh.primitive_torus_add(
            major_segments=28,
            minor_segments=8,
            major_radius=rad,
            minor_radius=0.055 * (1.0 - rp * 0.4),
            location=(math.sin(phase + r) * 0.12, 0.0, 0.0),
            rotation=(0.0, 0.0, rp * math.pi),
        )
        bpy.context.active_object.data.materials.append(m)

    # Shimmering diamond specular glints across river water
    rng = random.Random(808)
    for i in range(10):
        ang = rng.uniform(0, math.tau)
        dist = rng.uniform(0.3, 2.0)
        blink = max(0.0, math.sin(phase + i * 1.15))
        if blink < 0.25:
            continue
        sx = math.cos(ang) * dist
        sy = math.sin(ang) * dist
        sz = 0.06 + blink * 0.14
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.0, location=(sx, sy, 0.1))
        obj = bpy.context.active_object
        obj.scale = (sz * 2.1, sz * 0.5, sz * 0.5)
        obj.data.materials.append(mat_foam if i % 2 == 0 else (mat_aqua if i % 3 == 0 else mat_deep))


# 3. Imperial Golden Frontier Sparkle & Rising Crown Rune Motes
def build_realm_border_spark(f: int, p: float):
    phase = p * math.tau
    mat_gold = make_emissive_mat("BorderGold", "#f59e0b", strength=1.18, alpha=0.92)
    mat_core = make_emissive_mat("BorderCore", "#fef08a", strength=1.28, alpha=0.98)
    mat_rim = make_emissive_mat("BorderRim", "#92400e", strength=0.95, alpha=0.84)

    # Spinning miniature 3D golden diamond star + orbiting spark wisps
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.45 + 0.14 * math.sin(phase), location=(0, 0, 0))
    core = bpy.context.active_object
    core.scale = (0.7, 0.7, 1.35)
    core.rotation_euler = Euler((0, 0, phase))
    core.data.materials.append(mat_core)

    bpy.ops.mesh.primitive_torus_add(
        major_segments=24,
        minor_segments=8,
        major_radius=0.85 + 0.25 * math.sin(phase),
        minor_radius=0.08,
        location=(0, 0, -0.1),
        rotation=(math.radians(35), 0, phase),
    )
    bpy.context.active_object.data.materials.append(mat_gold)

    for i in range(6):
        ang = phase + i * (math.tau / 6.0)
        r = 1.15 + 0.35 * math.sin(phase + i)
        z = -0.6 + ((p + i * 0.17) % 1.0) * 1.6
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.12, location=(math.cos(ang) * r, math.sin(ang) * r * 0.5, z))
        bpy.context.active_object.data.materials.append(mat_gold if i % 2 == 0 else mat_rim)


def main():
    print(f"[blender-realm-vfx] Blender {bpy.app.version_string} — rendering 3 Realm Environment 3D VFX sheets...")
    render_strip("vfx_realm_sunbeams", 8, 128, 5.6, 10.0, build_realm_sunbeams, pixel_block=2)
    render_strip("vfx_realm_water", 8, 96, 5.4, 48.0, build_realm_water, pixel_block=2)
    render_strip("vfx_realm_border_spark", 8, 96, 4.4, 22.0, build_realm_border_spark, pixel_block=2)
    print("[blender-realm-vfx] DONE!")


if __name__ == "__main__":
    main()
