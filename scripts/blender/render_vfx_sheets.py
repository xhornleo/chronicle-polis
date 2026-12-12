#!/usr/bin/env python3
"""
Chronicle Polis — Headless Blender 3D-to-HD-2D Volumetric VFX Spritesheet Pipeline (v2)

Renders 7 authentic 3D animated VFX strips (8 frames each, transparent RGBA PNGs) using
Blender's headless Cycles engine with proper sRGB->linear color calibration, 3-layer
chromatic depth (deep contrast outer contour + vivid Fresnel mid-body + razor hot core),
3D particle physics, and crisp HD-2D pixel-art quantization:

  1. assets/art/vfx/vfx_slash_arc.png       (1024x128, 8x 128x128) — 3D crescent blade wave + sparks
  2. assets/art/vfx/vfx_meteor_impact.png   (1024x128, 8x 128x128) — 3D blazing meteor + volcanic shockwave
  3. assets/art/vfx/vfx_arcane_nova.png     (1024x128, 8x 128x128) — 3D celestial astrolabe rings + plasma
  4. assets/art/vfx/vfx_aegis_shield.png    (1024x128, 8x 128x128) — 3D geodesic hex force dome + gold pillars
  5. assets/art/vfx/vfx_arrow_storm.png     (1024x128, 8x 128x128) — 3D flaming volley streaks + bursts
  6. assets/art/vfx/vfx_hit_clash.png       (768x96,   8x 96x96)   — 3D steel clash starburst + shock ring
  7. assets/art/vfx/vfx_golden_aura.png     (1024x128, 8x 128x128) — 3D golden civilization pillar + halo rings

Usage:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/blender/render_vfx_sheets.py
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
TMP_DIR = os.path.join(PROJECT_ROOT, "temp", "blender_vfx_frames")

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Color calibration (sRGB hex -> Blender scene-linear RGBA)
# ---------------------------------------------------------------------------

def srgb_ch_to_linear(c: float) -> float:
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_lin(hex_str: str) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    return (srgb_ch_to_linear(r), srgb_ch_to_linear(g), srgb_ch_to_linear(b), 1.0)


# ---------------------------------------------------------------------------
# Pure-Python RGBA PNG encoder + crisp HD-2D 2x pixel-snap stylizer
# ---------------------------------------------------------------------------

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


def load_blender_image_rgba(filepath: str, target_w: int, target_h: int, pixel_block: int = 2) -> bytearray:
    """Loads rendered RGBA PNG via bpy.data.images, applies crisp HD-2D 2x pixel snap & color punch."""
    img = bpy.data.images.load(filepath, check_existing=False)
    w, h = img.size[0], img.size[1]
    pixels = list(img.pixels[:])  # sRGB-encoded float RGBA bottom-to-top
    bpy.data.images.remove(img)

    out = bytearray(target_w * target_h * 4)
    for y in range(target_h):
        sy = min(h - 1, (y // pixel_block) * pixel_block + (pixel_block // 2))
        src_row = (h - 1 - sy) * w
        dst_row = y * target_w
        for x in range(target_w):
            sx = min(w - 1, (x // pixel_block) * pixel_block + (pixel_block // 2))
            si = (src_row + sx) * 4
            r = pixels[si]
            g = pixels[si + 1]
            b = pixels[si + 2]
            a = pixels[si + 3]

            if a < 0.035:
                r = g = b = a = 0.0
            else:
                # Preserve deep chromatic saturation; boost edge readability slightly
                a = min(1.0, pow(a, 0.85) * 1.12)
                # Subtle saturation punch so emissives stay vivid on daylight pixel arenas
                lum = 0.299 * r + 0.587 * g + 0.114 * b
                sat = 1.16
                r = max(0.0, min(1.0, lum + (r - lum) * sat))
                g = max(0.0, min(1.0, lum + (g - lum) * sat))
                b = max(0.0, min(1.0, lum + (b - lum) * sat))
                # Quantize into 24-level HD-2D tonal ramp
                r = round(r * 23.0) / 23.0
                g = round(g * 23.0) / 23.0
                b = round(b * 23.0) / 23.0

            di = (dst_row + x) * 4
            out[di] = int(r * 255 + 0.5)
            out[di + 1] = int(g * 255 + 0.5)
            out[di + 2] = int(b * 255 + 0.5)
            out[di + 3] = int(a * 255 + 0.5)
    return out


def stitch_horizontal_strip(frame_buffers: list[bytearray], fw: int, fh: int, out_path: str) -> bytearray:
    count = len(frame_buffers)
    total_w = fw * count
    strip = bytearray(total_w * fh * 4)
    for idx, buf in enumerate(frame_buffers):
        for y in range(fh):
            src_off = y * fw * 4
            dst_off = (y * total_w + idx * fw) * 4
            strip[dst_off : dst_off + fw * 4] = buf[src_off : src_off + fw * 4]
    png_bytes = encode_rgba_png(total_w, fh, bytes(strip))
    with open(out_path, "wb") as f:
        f.write(png_bytes)
    print(f"[blender-vfx] Wrote {out_path} ({total_w}x{fh}, {len(png_bytes) / 1024:.1f} KB)")
    return strip


# ---------------------------------------------------------------------------
# Blender Scene & Material Helpers (Headless Cycles RGBA, Blender 5.3 clean)
# ---------------------------------------------------------------------------

def ensure_node_tree(id_block):
    if id_block.node_tree is None:
        id_block.use_nodes = True
    return id_block.node_tree


def reset_scene(res: int = 128, ortho_scale: float = 6.2, cam_tilt_deg: float = 22.0):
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

    world = bpy.data.worlds.new("VfxWorld")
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


def make_emissive_mat(
    name: str,
    hex_color: str,
    strength: float = 1.05,
    alpha: float = 0.92,
    fresnel_edge: bool = False,
    fresnel_blend: float = 0.45,
):
    mat = bpy.data.materials.new(name)
    nt = ensure_node_tree(mat)
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    trans = nt.nodes.new("ShaderNodeBsdfTransparent")
    emis = nt.nodes.new("ShaderNodeEmission")
    emis.inputs["Color"].default_value = hex_lin(hex_color)
    emis.inputs["Strength"].default_value = strength

    mix = nt.nodes.new("ShaderNodeMixShader")
    if fresnel_edge:
        lw = nt.nodes.new("ShaderNodeLayerWeight")
        lw.inputs["Blend"].default_value = fresnel_blend
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = 0.0
        ramp.color_ramp.elements[0].color = (0.28 * alpha, 0.28 * alpha, 0.28 * alpha, 1.0)
        ramp.color_ramp.elements[1].position = 0.85
        ramp.color_ramp.elements[1].color = (min(1.0, alpha * 1.15), min(1.0, alpha * 1.15), min(1.0, alpha * 1.15), 1.0)
        nt.links.new(lw.outputs["Facing"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], mix.inputs["Fac"])
    else:
        mix.inputs["Fac"].default_value = max(0.0, min(1.0, alpha))

    nt.links.new(trans.outputs["BSDF"], mix.inputs[1])
    nt.links.new(emis.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


def make_tri_gradient_mat(
    name: str,
    core_hex: str,
    mid_hex: str,
    rim_hex: str,
    strength: float = 1.12,
    alpha: float = 0.95,
    blend: float = 0.5,
):
    """3-stop Fresnel color ramp: bright core -> vivid mid -> deep high-contrast rim."""
    mat = bpy.data.materials.new(name)
    nt = ensure_node_tree(mat)
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    trans = nt.nodes.new("ShaderNodeBsdfTransparent")
    emis = nt.nodes.new("ShaderNodeEmission")
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = blend

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = hex_lin(core_hex)
    e_mid = ramp.color_ramp.elements.new(0.45)
    e_mid.color = hex_lin(mid_hex)
    ramp.color_ramp.elements[2].position = 0.85
    ramp.color_ramp.elements[2].color = hex_lin(rim_hex)

    nt.links.new(lw.outputs["Facing"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], emis.inputs["Color"])
    emis.inputs["Strength"].default_value = strength

    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.inputs["Fac"].default_value = max(0.0, min(1.0, alpha))
    nt.links.new(trans.outputs["BSDF"], mix.inputs[1])
    nt.links.new(emis.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


def add_mesh_object(name: str, verts, faces, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def add_crescent_ribbon(name: str, inner_r: float, outer_r: float, start_deg: float, end_deg: float, thickness: float, z_tilt: float, mat, segs: int = 28):
    verts = []
    faces = []
    for i in range(segs + 1):
        t = i / segs
        ang = math.radians(start_deg + (end_deg - start_deg) * t)
        taper = math.sin(t * math.pi)
        r_in = inner_r + (outer_r - inner_r) * (1.0 - taper) * 0.65
        r_out = outer_r
        z_off = math.sin(t * math.pi) * z_tilt
        ca, sa = math.cos(ang), math.sin(ang)
        verts.append((ca * r_in, sa * r_in, z_off - thickness * 0.5 * taper))
        verts.append((ca * r_out, sa * r_out, z_off + thickness * 0.5 * taper))
    for i in range(segs):
        a = i * 2
        faces.append((a, a + 1, a + 3, a + 2))
    return add_mesh_object(name, verts, faces, mat)


def add_torus_ring(name: str, major_r: float, minor_r: float, loc, rot_deg, mat, segs: int = 32):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=segs,
        minor_segments=10,
        major_radius=major_r,
        minor_radius=minor_r,
        location=loc,
        rotation=tuple(math.radians(a) for a in rot_deg),
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def add_spark_octa(name: str, loc, scale, rot_deg, mat):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = Euler(tuple(math.radians(a) for a in rot_deg))
    obj.data.materials.append(mat)
    return obj


def render_vfx_strip(vfx_name: str, num_frames: int, res: int, ortho_scale: float, cam_tilt_deg: float, build_frame_fn, pixel_block: int = 2):
    buffers = []
    for f in range(num_frames):
        p = f / max(1, num_frames - 1)
        scene = reset_scene(res=res, ortho_scale=ortho_scale, cam_tilt_deg=cam_tilt_deg)
        build_frame_fn(f, p)
        tmp_path = os.path.join(TMP_DIR, f"{vfx_name}_{f:02d}.png")
        scene.render.filepath = tmp_path
        bpy.ops.render.render(write_still=True)
        buffers.append(load_blender_image_rgba(tmp_path, res, res, pixel_block=pixel_block))
    out_path = os.path.join(OUT_DIR, f"{vfx_name}.png")
    strip = stitch_horizontal_strip(buffers, res, res, out_path)
    return (vfx_name, res * num_frames, res, strip)


# ---------------------------------------------------------------------------
# 1. VFX_SLASH_ARC — Deep Crimson/Flame-Gold 3D Crescent Blade Wave + Sparks
# ---------------------------------------------------------------------------

def build_slash_arc(f: int, p: float):
    alpha = max(0.18, math.sin(min(1.0, p * 1.06 + 0.04) * math.pi))
    mat_dark = make_emissive_mat("SlashRim", "#7f1d1d", strength=0.95, alpha=min(0.92, alpha * 0.92))
    mat_crimson = make_emissive_mat("SlashCrimson", "#dc2626", strength=1.08, alpha=min(0.95, alpha * 0.96))
    mat_amber = make_emissive_mat("SlashAmber", "#f59e0b", strength=1.18, alpha=min(0.98, alpha * 1.0))
    mat_core = make_emissive_mat("SlashCore", "#fef08a", strength=1.28, alpha=min(1.0, alpha * 1.05))
    mat_spark = make_emissive_mat("SlashSpark", "#fb923c", strength=1.25, alpha=min(1.0, alpha * 1.05))

    sweep_start = -135.0 + p * 145.0
    sweep_end = sweep_start + 152.0 * (0.45 + 0.55 * math.sin(p * math.pi))
    r_grow = 1.65 + p * 0.95

    # Deep crimson shadow trail -> bright vermilion body -> fiery amber -> hot gold edge
    c0 = add_crescent_ribbon("RimSlash", r_grow * 0.14, r_grow * 1.15, sweep_start - 54.0, sweep_end - 12.0, 0.52, -0.30, mat_dark)
    c1 = add_crescent_ribbon("CrimsonSlash", r_grow * 0.28, r_grow * 1.08, sweep_start - 32.0, sweep_end - 5.0, 0.42, 0.15, mat_crimson)
    c2 = add_crescent_ribbon("AmberSlash", r_grow * 0.52, r_grow * 1.02, sweep_start - 12.0, sweep_end, 0.30, 0.35, mat_amber)
    c3 = add_crescent_ribbon("CoreSlash", r_grow * 0.78, r_grow * 0.98, sweep_start + 14.0, sweep_end + 3.0, 0.16, 0.42, mat_core)
    for obj in (c0, c1, c2, c3):
        obj.rotation_euler = Euler((math.radians(52.0), math.radians(-18.0), math.radians(-15.0)))

    rng = random.Random(101)
    for i in range(18):
        ang = math.radians(sweep_end - rng.uniform(0, 125))
        rad = r_grow * rng.uniform(0.75, 1.38) + p * rng.uniform(0.2, 0.85)
        z = rng.uniform(-0.8, 0.8) + p * rng.uniform(-0.3, 0.5)
        sz = rng.uniform(0.07, 0.16) * max(0.25, 1.0 - p * 0.65)
        add_spark_octa(
            f"Spark_{i}",
            (math.cos(ang) * rad, math.sin(ang) * rad * 0.6, z),
            (sz * 2.2, sz * 0.65, sz * 0.65),
            (0, 0, math.degrees(ang) + 90),
            mat_core if i % 3 == 0 else mat_spark,
        )


# ---------------------------------------------------------------------------
# 2. VFX_METEOR_IMPACT — 3D Obsidian-Magma Meteor + Volcanic Shockwave Dome
# ---------------------------------------------------------------------------

def build_meteor_impact(f: int, p: float):
    mat_fire = make_tri_gradient_mat("MeteorFire", "#fef08a", "#ea580c", "#7f1d1d", strength=1.18, alpha=0.98)
    mat_ring = make_emissive_mat("MeteorRing", "#f97316", strength=1.15, alpha=max(0.2, (1.0 - p) * 0.96))
    mat_ring_dark = make_emissive_mat("MeteorRingDark", "#7c2d12", strength=0.88, alpha=max(0.18, (1.0 - p) * 0.90))
    mat_ember = make_emissive_mat("MeteorEmber", "#fb923c", strength=1.25, alpha=max(0.15, 1.0 - p * 0.78))
    mat_smoke = make_emissive_mat("MeteorSmoke", "#3b1d14", strength=0.75, alpha=max(0.15, (1.0 - p) * 0.82))

    if p < 0.36:
        fp = p / 0.36
        mx = -1.55 + fp * 1.55
        mz = 2.1 - fp * 2.4
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.68, location=(mx, 0.0, mz))
        core = bpy.context.active_object
        core.data.materials.append(mat_fire)

        bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.76, radius2=0.06, depth=2.8, location=(mx - 0.88, 0.0, mz + 1.15))
        tail_outer = bpy.context.active_object
        tail_outer.rotation_euler = Euler((0.0, math.radians(-38.0), 0.0))
        tail_outer.data.materials.append(mat_ring_dark)

        bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.52, radius2=0.03, depth=2.3, location=(mx - 0.72, -0.05, mz + 0.95))
        tail = bpy.context.active_object
        tail.rotation_euler = Euler((0.0, math.radians(-38.0), 0.0))
        tail.data.materials.append(mat_ember)
    else:
        ep = (p - 0.36) / 0.64
        fade = max(0.12, 1.0 - ep * 0.88)
        mat_dome = make_tri_gradient_mat("BlastDome", "#fef08a", "#ea580c", "#991b1b", strength=1.20, alpha=fade)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=0.58 + ep * 1.48, location=(0.0, 0.0, -0.35 + ep * 0.45))
        dome = bpy.context.active_object
        dome.scale = (1.15, 1.15, 0.85 + (1.0 - ep) * 0.55)
        dome.data.materials.append(mat_dome)

        # Dual high-contrast shock rings (dark obsidian outer collar + blazing orange core ring)
        add_torus_ring("ShockOuter", 0.82 + ep * 2.15, 0.16 * fade + 0.04, (0.0, 0.0, -0.92), (0, 0, 0), mat_ring_dark)
        add_torus_ring("ShockRing1", 0.75 + ep * 2.10, 0.10 * fade + 0.03, (0.0, 0.0, -0.85), (0, 0, 0), mat_ring)
        add_torus_ring("ShockRing2", 0.45 + ep * 1.45, 0.08 * fade + 0.02, (0.0, 0.0, -0.62), (12, 8, ep * 90), mat_ember)

        rng = random.Random(202)
        for i in range(16):
            ang = rng.uniform(0, math.tau)
            spd = rng.uniform(0.9, 2.3)
            ex = math.cos(ang) * spd * ep
            ey = math.sin(ang) * spd * ep * 0.7
            ez = -0.6 + ep * rng.uniform(1.4, 3.2) - ep * ep * 1.1
            sz = rng.uniform(0.09, 0.24) * (1.0 - ep * 0.5)
            add_spark_octa(f"Shard_{i}", (ex, ey, ez), (sz * 1.5, sz, sz), (ep * 180, i * 40, i * 25), mat_ember if i % 3 != 0 else mat_smoke)


# ---------------------------------------------------------------------------
# 3. VFX_ARCANE_NOVA — 3D Royal Sapphire / Violet Celestial Astrolabe Rings
# ---------------------------------------------------------------------------

def build_arcane_nova(f: int, p: float):
    alpha = max(0.22, math.sin(min(1.0, p * 1.04 + 0.03) * math.pi))
    mat_navy = make_emissive_mat("ArcNavy", "#1e3a8a", strength=0.95, alpha=min(0.95, alpha * 0.92))
    mat_cyan = make_emissive_mat("ArcCyan", "#06b6d4", strength=1.18, alpha=min(0.98, alpha * 1.0))
    mat_vio = make_emissive_mat("ArcVio", "#7c3aed", strength=1.15, alpha=min(0.95, alpha * 0.96))
    mat_gold = make_emissive_mat("ArcGold", "#f59e0b", strength=1.22, alpha=min(0.98, alpha * 1.0))
    mat_orb = make_tri_gradient_mat("ArcOrb", "#e0f2fe", "#0284c7", "#3b0764", strength=1.20, alpha=alpha)

    grow = 0.58 + p * 1.32
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.46 + math.sin(p * math.pi) * 0.58, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(mat_orb)

    # Outer royal navy halo backing + 3 gyroscopic 3D astrolabe rings
    add_torus_ring("AstroBack", 1.32 * grow, 0.14, (0, 0, 0), (62, p * 140, p * 180), mat_navy)
    add_torus_ring("AstroRing1", 1.25 * grow, 0.085, (0, 0, 0), (62, p * 140, p * 180), mat_cyan)
    add_torus_ring("AstroRing2", 1.02 * grow, 0.075, (0, 0, 0), (-48, 35 + p * 180, -p * 120), mat_gold)
    add_torus_ring("AstroRing3", 1.48 * grow, 0.070, (0, 0, 0), (15, -p * 110, 45 + p * 200), mat_vio)

    for i in range(8):
        ang = i * (math.tau / 8.0) + p * 1.4
        r = 1.44 * grow
        add_spark_octa(
            f"Rune_{i}",
            (math.cos(ang) * r, math.sin(ang) * r * 0.55, math.sin(ang * 2.0) * 0.65),
            (0.16, 0.16, 0.36),
            (0, 0, math.degrees(ang)),
            mat_gold if i % 2 == 0 else mat_cyan,
        )


# ---------------------------------------------------------------------------
# 4. VFX_AEGIS_SHIELD — 3D Royal Cobalt Geodesic Dome + Imperial Gold Cage
# ---------------------------------------------------------------------------

def build_aegis_shield(f: int, p: float):
    alpha = max(0.24, math.sin(min(1.0, p * 1.04 + 0.03) * math.pi))
    mat_shell = make_tri_gradient_mat("AegisShell", "#38bdf8", "#0284c7", "#1e3a8a", strength=1.08, alpha=alpha * 0.72, blend=0.45)
    mat_wire = make_emissive_mat("AegisWire", "#f59e0b", strength=1.22, alpha=min(1.0, alpha * 1.05))
    mat_wire_rim = make_emissive_mat("AegisRim", "#78350f", strength=0.95, alpha=min(0.95, alpha * 0.92))
    mat_pillar = make_emissive_mat("AegisPillar", "#0ea5e9", strength=1.18, alpha=alpha * 0.85)

    rad = 1.15 + math.sin(p * math.pi * 0.7) * 1.12
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=rad, location=(0, 0, -0.15))
    shell = bpy.context.active_object
    shell.rotation_euler = Euler((0, 0, p * 1.2))
    shell.data.materials.append(mat_shell)

    # Dark bronze backing wireframe + bright golden geodesic cage
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rad * 1.05, location=(0, 0, -0.15))
    cage_bg = bpy.context.active_object
    cage_bg.rotation_euler = Euler((0, 0, -p * 1.5))
    mod_bg = cage_bg.modifiers.new(name="WireBg", type="WIREFRAME")
    mod_bg.thickness = 0.11
    cage_bg.data.materials.append(mat_wire_rim)

    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rad * 1.04, location=(0, 0, -0.15))
    cage = bpy.context.active_object
    cage.rotation_euler = Euler((0, 0, -p * 1.5))
    mod = cage.modifiers.new(name="Wire", type="WIREFRAME")
    mod.thickness = 0.068
    cage.data.materials.append(mat_wire)

    add_torus_ring("AegisBaseBg", rad * 1.14, 0.115, (0, 0, -1.16), (0, 0, p * 120), mat_wire_rim)
    add_torus_ring("AegisBase", rad * 1.12, 0.072, (0, 0, -1.12), (0, 0, p * 120), mat_wire)
    for i in range(6):
        ang = i * (math.tau / 6.0) + p * 1.8
        rx = math.cos(ang) * rad * 0.92
        ry = math.sin(ang) * rad * 0.92
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.065, depth=1.6 + p * 1.4, location=(rx, ry, -0.2 + p * 0.5))
        cyl = bpy.context.active_object
        cyl.data.materials.append(mat_pillar)


# ---------------------------------------------------------------------------
# 5. VFX_ARROW_STORM — 3D Crimson-Gold Flaming Volley Streaks + Impact Rings
# ---------------------------------------------------------------------------

def build_arrow_storm(f: int, p: float):
    mat_head = make_emissive_mat("ArrowHead", "#fef08a", strength=1.28, alpha=0.98)
    mat_tail = make_emissive_mat("ArrowTail", "#ea580c", strength=1.18, alpha=0.95)
    mat_rim = make_emissive_mat("ArrowRim", "#7f1d1d", strength=0.92, alpha=0.90)
    mat_burst = make_emissive_mat("ArrowBurst", "#f59e0b", strength=1.20, alpha=max(0.2, math.sin(p * math.pi)))

    rng = random.Random(505)
    for i in range(15):
        delay = rng.uniform(0.0, 0.34)
        ap = (p - delay) / 0.66
        if ap < 0.0 or ap > 1.16:
            continue
        lane_x = rng.uniform(-1.6, 1.6)
        lane_y = rng.uniform(-0.8, 0.8)
        sx, sz = lane_x - 1.9, 2.2
        ex, ez = lane_x + 1.5, -1.6
        t = min(1.0, ap)
        ax = sx + (ex - sx) * t
        az = sz + (ez - sz) * t

        # Dark crimson streak sheath for high contrast on daylight maps
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.085, depth=1.42, location=(ax - 0.46, lane_y + 0.06, az + 0.52))
        sheath = bpy.context.active_object
        sheath.rotation_euler = Euler((0, math.radians(138.0), 0))
        sheath.data.materials.append(mat_rim)

        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.052, depth=1.25, location=(ax - 0.42, lane_y, az + 0.48))
        shaft = bpy.context.active_object
        shaft.rotation_euler = Euler((0, math.radians(138.0), 0))
        shaft.data.materials.append(mat_tail)

        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.13, radius2=0.015, depth=0.48, location=(ax, lane_y - 0.04, az))
        tip = bpy.context.active_object
        tip.rotation_euler = Euler((0, math.radians(138.0), 0))
        tip.data.materials.append(mat_head)

        if ap > 0.72:
            bp = (ap - 0.72) / 0.44
            add_torus_ring(f"ImpBg_{i}", 0.16 + bp * 0.58, 0.07, (ex, lane_y + 0.05, ez), (0, 0, 0), mat_rim, segs=16)
            add_torus_ring(f"Imp_{i}", 0.12 + bp * 0.54, 0.048, (ex, lane_y, ez), (0, 0, 0), mat_burst, segs=16)


# ---------------------------------------------------------------------------
# 6. VFX_HIT_CLASH — 3D Crimson-Gold Steel Clash Starburst + Shock Ring
# ---------------------------------------------------------------------------

def build_hit_clash(f: int, p: float):
    fade = max(0.14, 1.0 - p * 0.88)
    mat_rim = make_emissive_mat("ClashRim", "#991b1b", strength=0.98, alpha=fade * 0.92)
    mat_orange = make_emissive_mat("ClashOrange", "#f97316", strength=1.18, alpha=fade * 0.96)
    mat_core = make_emissive_mat("ClashCore", "#fef08a", strength=1.28, alpha=fade)

    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.62 * fade + 0.15, location=(0, 0.06, 0))
    bpy.context.active_object.data.materials.append(mat_rim)

    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.46 * fade + 0.10, location=(0, -0.04, 0))
    bpy.context.active_object.data.materials.append(mat_core)

    add_torus_ring("ClashRingBg", 0.38 + p * 1.88, 0.14 * fade + 0.03, (0, 0.05, 0), (55, 22, p * 90), mat_rim, segs=24)
    add_torus_ring("ClashRing", 0.35 + p * 1.85, 0.08 * fade + 0.02, (0, -0.02, 0), (55, 22, p * 90), mat_orange, segs=24)

    for i in range(8):
        ang = i * (math.tau / 8.0) + 0.25
        dist = 0.35 + p * 1.35
        len_s = (0.82 if i % 2 == 0 else 0.54) * fade + 0.14
        add_spark_octa(
            f"Spike_{i}",
            (math.cos(ang) * dist, 0.0, math.sin(ang) * dist),
            (len_s, 0.11 * fade + 0.03, 0.11 * fade + 0.03),
            (0, -math.degrees(ang), 0),
            mat_core if i % 2 == 0 else mat_orange,
        )


# ---------------------------------------------------------------------------
# 7. VFX_GOLDEN_AURA — 3D Imperial Gold Double-Helix Pillar + Crown Halos
# ---------------------------------------------------------------------------

def build_golden_aura(f: int, p: float):
    alpha = max(0.24, math.sin(min(1.0, p * 1.04 + 0.03) * math.pi))
    mat_beam = make_tri_gradient_mat("AuraBeam", "#fef08a", "#f59e0b", "#b45309", strength=1.10, alpha=alpha * 0.62, blend=0.5)
    mat_bronze = make_emissive_mat("AuraBronze", "#92400e", strength=0.95, alpha=min(0.95, alpha * 0.90))
    mat_gold = make_emissive_mat("AuraGold", "#f59e0b", strength=1.20, alpha=min(1.0, alpha * 0.98))
    mat_core = make_emissive_mat("AuraCore", "#fef9c3", strength=1.28, alpha=min(1.0, alpha * 1.02))

    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.72 + math.sin(p * math.pi) * 0.24, depth=4.8, location=(0, 0, 0.2))
    bpy.context.active_object.data.materials.append(mat_beam)

    for r_idx in range(3):
        rp = (p + r_idx * 0.33) % 1.0
        rz = -1.7 + rp * 3.4
        rr = 0.85 + math.sin(rp * math.pi) * 0.78
        add_torus_ring(f"HaloBg_{r_idx}", rr * 1.04, 0.105, (0, 0.05, rz - 0.03), (0, 0, rp * 180), mat_bronze, segs=28)
        add_torus_ring(f"Halo_{r_idx}", rr, 0.068, (0, 0, rz), (0, 0, rp * 180), mat_gold, segs=28)

    for i in range(16):
        strand = i % 2
        hp = (p + i * 0.11) % 1.0
        ang = hp * math.tau * 1.8 + strand * math.pi
        hr = 0.76 + math.sin(hp * math.pi) * 0.56
        hz = -1.9 + hp * 3.8
        sz = 0.10 + 0.06 * math.sin(hp * math.pi)
        add_spark_octa(
            f"Helix_{i}",
            (math.cos(ang) * hr, math.sin(ang) * hr, hz),
            (sz, sz, sz * 1.9),
            (0, 0, math.degrees(ang)),
            mat_core if strand == 0 else mat_gold,
        )


def write_dual_backdrop_preview(strips: list[tuple[str, int, int, bytearray]], preview_path: str):
    """Composites all 7 strips onto split dark-night / sunlit-sand backdrop for fast visual QA."""
    max_w = max(w for _, w, _, _ in strips)
    pad = 8
    total_h = sum(h + pad for _, _, h, _ in strips) + pad
    canvas = bytearray(max_w * total_h * 4)

    y_off = pad
    for _, sw, sh, sbuf in strips:
        for y in range(sh):
            # Left half frames on dark arena (#161b2a), right half on warm sunlit arena (#e6d5ab)
            for x in range(max_w):
                is_light = x >= (sw // 2)
                br, bg, bb = (230, 213, 171) if is_light else (22, 27, 42)
                if x < sw:
                    si = (y * sw + x) * 4
                    sr, sg, sb, sa = sbuf[si], sbuf[si + 1], sbuf[si + 2], sbuf[si + 3] / 255.0
                    r = int(sr * sa + br * (1.0 - sa))
                    g = int(sg * sa + bg * (1.0 - sa))
                    b = int(sb * sa + bb * (1.0 - sa))
                else:
                    r, g, b = br, bg, bb
                di = ((y_off + y) * max_w + x) * 4
                canvas[di] = r
                canvas[di + 1] = g
                canvas[di + 2] = b
                canvas[di + 3] = 255
        y_off += sh + pad

    png_bytes = encode_rgba_png(max_w, total_h, bytes(canvas))
    with open(preview_path, "wb") as f:
        f.write(png_bytes)
    print(f"[blender-vfx] Wrote dual-backdrop QA preview: {preview_path} ({max_w}x{total_h})")


def main():
    print(f"[blender-vfx] Blender {bpy.app.version_string} — rendering 7 calibrated HD-2D 3D VFX spritesheets...")
    strips = [
        render_vfx_strip("vfx_slash_arc", 8, 128, 6.2, 18.0, build_slash_arc, pixel_block=2),
        render_vfx_strip("vfx_meteor_impact", 8, 128, 6.4, 22.0, build_meteor_impact, pixel_block=2),
        render_vfx_strip("vfx_arcane_nova", 8, 128, 6.0, 20.0, build_arcane_nova, pixel_block=2),
        render_vfx_strip("vfx_aegis_shield", 8, 128, 6.0, 18.0, build_aegis_shield, pixel_block=2),
        render_vfx_strip("vfx_arrow_storm", 8, 128, 6.4, 15.0, build_arrow_storm, pixel_block=2),
        render_vfx_strip("vfx_hit_clash", 8, 96, 5.2, 12.0, build_hit_clash, pixel_block=2),
        render_vfx_strip("vfx_golden_aura", 8, 128, 6.0, 18.0, build_golden_aura, pixel_block=2),
    ]
    write_dual_backdrop_preview(strips, "/tmp/vfx_preview_sheet.png")
    print("[blender-vfx] ALL 7 3D VFX SPRITESHEETS COMPLETE!")


if __name__ == "__main__":
    main()
