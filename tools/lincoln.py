"""Build Lincoln's editable Blender rig and runtime GLB using MPFB2 + cloth simulation + BotW textures.

Run from the repository root with Blender 5.3:
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/lincoln.py

Overwrites both assets/Lincoln.blend and data/lincoln.glb. Requires the MPFB2 extension in Blender 5.3
and `uv` (to run tools/lincoln_textures.py into a temporary staging folder).
"""

from __future__ import annotations

import importlib
import math
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

import bmesh
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

ROOT = Path.cwd()
TEX_DIR = ROOT / "dist" / ".lincoln_textures_tmp"
BLEND_OUT = ROOT / "assets" / "Lincoln.blend"
GLB_OUT = ROOT / "data" / "lincoln.glb"


def find_uv() -> str:
    for cand in (
        shutil.which("uv"),
        "/opt/homebrew/bin/uv",
        str(Path.home() / ".local/bin/uv"),
        "/usr/local/bin/uv",
    ):
        if cand and Path(cand).exists():
            return cand
    raise FileNotFoundError("Could not find `uv` executable to run tools/lincoln_textures.py")


def dimp(mod: str, sym: str):
    for m in list(sys.modules):
        if m.endswith(mod):
            return getattr(importlib.import_module(m), sym)
    raise ImportError(f"Could not find loaded MPFB module ending with {mod}")


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = clamp((x - edge0) / max(1e-6, edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def make_pbr_material(
    name: str,
    albedo_path: Path | None = None,
    base_color: tuple[float, float, float, float] = (0.8, 0.8, 0.8, 1.0),
    normal_path: Path | None = None,
    normal_strength: float = 1.0,
    roughness_path: Path | None = None,
    roughness_val: float = 0.8,
    metallic: float = 0.0,
    alpha_clip: bool = False,
    double_sided: bool = False,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    if mat.node_tree is None:
        mat.use_nodes = True
    if double_sided:
        mat.use_backface_culling = False
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (450, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (120, 0)
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Roughness"].default_value = roughness_val
    bsdf.inputs["Metallic"].default_value = metallic
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if albedo_path and albedo_path.exists():
        img = bpy.data.images.load(str(albedo_path), check_existing=True)
        img.colorspace_settings.name = "sRGB"
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.location = (-360, 260)
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha_clip:
            mat.blend_method = "CLIP" if hasattr(mat, "blend_method") else "OPAQUE"
            nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])

    if roughness_path and roughness_path.exists():
        img = bpy.data.images.load(str(roughness_path), check_existing=True)
        img.colorspace_settings.name = "Non-Color"
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.location = (-360, -20)
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Roughness"])

    if normal_path and normal_path.exists():
        img = bpy.data.images.load(str(normal_path), check_existing=True)
        img.colorspace_settings.name = "Non-Color"
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.location = (-360, -300)
        nrm = nt.nodes.new("ShaderNodeNormalMap")
        nrm.location = (-80, -300)
        nrm.inputs["Strength"].default_value = normal_strength
        nt.links.new(tex.outputs["Color"], nrm.inputs["Color"])
        nt.links.new(nrm.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def set_single_material(obj: bpy.types.Object, mat: bpy.types.Material):
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def assign_smooth_shading(obj: bpy.types.Object):
    for p in obj.data.polygons:
        p.use_smooth = True


def transfer_weights_and_bind(src_body: bpy.types.Object, dst: bpy.types.Object, rig: bpy.types.Object):
    dst.parent = rig
    dst.matrix_parent_inverse = rig.matrix_world.inverted()
    for vg in list(dst.vertex_groups):
        dst.vertex_groups.remove(vg)

    mod = dst.modifiers.new("TransferWeights", "DATA_TRANSFER")
    mod.object = src_body
    mod.use_vert_data = True
    mod.data_types_verts = {"VGROUP_WEIGHTS"}
    mod.vert_mapping = "POLYINTERP_NEAREST"

    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = dst
    dst.select_set(True)
    bpy.ops.object.datalayout_transfer(modifier=mod.name)
    bpy.ops.object.modifier_apply(modifier=mod.name)

    # Ensure every vertex has normalized bone weights (fall back to spine/head/pelvis if needed)
    bone_names = {b.name for b in rig.data.bones}
    for vg in list(dst.vertex_groups):
        if vg.name not in bone_names:
            dst.vertex_groups.remove(vg)

    bpy.ops.object.mode_set(mode="OBJECT")
    if len(dst.vertex_groups) > 0:
        bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)

    # Fallback check for zero-weight verts
    spine_vg = dst.vertex_groups.get("spine_02") or dst.vertex_groups.new(name="spine_02")
    for v in dst.data.vertices:
        total = sum(g.weight for g in v.groups)
        if total < 1e-4:
            spine_vg.add([v.index], 1.0, "REPLACE")

    arm_mod = dst.modifiers.new("Armature", "ARMATURE")
    arm_mod.object = rig


def bind_single_bone(dst: bpy.types.Object, rig: bpy.types.Object, bone_name: str):
    dst.parent = rig
    dst.matrix_parent_inverse = rig.matrix_world.inverted()
    for vg in list(dst.vertex_groups):
        dst.vertex_groups.remove(vg)
    vg = dst.vertex_groups.new(name=bone_name)
    vg.add([v.index for v in dst.data.vertices], 1.0, "REPLACE")
    arm_mod = dst.modifiers.new("Armature", "ARMATURE")
    arm_mod.object = rig


def duplicate_body_subset(
    src_body: bpy.types.Object,
    name: str,
    keep_vert_fn,
) -> bpy.types.Object:
    mesh = src_body.data.copy()
    mesh.name = name + "_Mesh"
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.matrix_world = src_body.matrix_world.copy()
    obj.modifiers.clear()
    if obj.data.shape_keys:
        for kb in list(obj.data.shape_keys.key_blocks)[::-1]:
            obj.shape_key_remove(kb)

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    to_del = [v for v in bm.verts if not keep_vert_fn(v.co)]
    if to_del:
        bmesh.ops.delete(bm, geom=to_del, context="VERTS")
    # Remove loose verts/edges
    loose = [v for v in bm.verts if len(v.link_faces) == 0]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()
    assign_smooth_shading(obj)
    return obj


def build_hoodie(body: bpy.types.Object, rig: bpy.types.Object) -> tuple[bpy.types.Object, bpy.types.Object]:
    """Extract torso+arms from basemesh, relax silhouette, add draped hood/pocket/zipper,
    run real cloth sim over body collision, and produce Winter & Summer hoodies."""

    # 1. Cut ALL head/jaw/chin/neck vertices cleanly while keeping 100% of closed shoulders!
    clav_z = rig.data.bones["clavicle_l"].head_local.z
    collar_z = clav_z + 0.055

    def in_hoodie(co: Vector) -> bool:
        if co.z < 0.950:
            return False
        if co.z > collar_z - 0.010 and co.y < -0.080:
            return False
        neck_rad = math.hypot(co.x / 0.082, (co.y + 0.015) / 0.085)
        front_dip = smoothstep(-0.04, 0.06, -co.y)
        neck_cut = (collar_z + 0.018) - 0.040 * front_dip
        neck_t = smoothstep(0.78, 1.15, neck_rad)
        max_z = neck_cut * (1.0 - neck_t) + (collar_z + 0.025) * neck_t
        if co.z > max_z:
            return False
        # Trim right at wrist crease using actual forearm bone span
        arm_s = rig.data.bones["upperarm_l"].head_local.copy()
        arm_s.x = abs(arm_s.x)
        arm_w = rig.data.bones["hand_l"].head_local.copy()
        arm_w.x = abs(arm_w.x)
        if abs(co.x) > arm_s.x + 0.005 and co.z < arm_s.z:
            p_side = Vector((abs(co.x), co.y, co.z))
            axis = (arm_w - arm_s).normalized()
            along = (p_side - arm_s).dot(axis) / (arm_w - arm_s).length
            if along > 0.992:
                return False
        return True

    hoodie = duplicate_body_subset(body, "Hoodie_Base", in_hoodie)

    bm = bmesh.new()
    bm.from_mesh(hoodie.data)
    bm.verts.ensure_lookup_table()
    bm.normal_update()

    arm_l_s = rig.data.bones["upperarm_l"].head_local.copy()
    arm_l_w = rig.data.bones["hand_l"].head_local.copy()
    arm_axis = (arm_l_w - arm_l_s).normalized()
    arm_len = (arm_l_w - arm_l_s).length

    is_sleeve = []
    sleeve_along = []
    for v in bm.verts:
        co = v.co
        sleeve = abs(co.x) > 0.185 and co.z < 1.52
        is_sleeve.append(sleeve)
        p_side = Vector((abs(co.x), co.y, co.z))
        sleeve_along.append(clamp((p_side - arm_l_s).dot(arm_axis) / arm_len, 0.0, 1.02))

    # Smooth chest/torso heavily (7 passes) so zero pec definition shows through fleece
    smooth_verts = [v for i, v in enumerate(bm.verts) if v.co.z < collar_z - 0.020 or is_sleeve[i]]
    for _ in range(7):
        bmesh.ops.smooth_vert(bm, verts=smooth_verts, factor=0.58, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()

    pin_indices = []
    for i, v in enumerate(bm.verts):
        co = v.co.copy()
        n = v.normal.normalized() if v.normal.length > 1e-6 else Vector((0, -1, 0))
        if is_sleeve[i]:
            cuff_t = smoothstep(0.88, 1.00, sleeve_along[i])
            offset = 0.020 - 0.007 * cuff_t
            v.co = co + n * offset
            if cuff_t > 0.55:
                pin_indices.append(i)
        else:
            waist_band = math.exp(-((co.z - 1.12) / 0.19) ** 2)
            chest_pad = 0.005 * smoothstep(1.26, 1.46, co.z) * smoothstep(0.02, -0.08, co.y)
            offset = 0.020 + 0.012 * waist_band + chest_pad
            if co.z < 0.99:
                offset = 0.019
            if co.z > collar_z - 0.020:
                offset = 0.009
                pin_indices.append(i)
            v.co = co + n * offset

    bm.to_mesh(hoodie.data)
    bm.free()

    pin_vg = hoodie.vertex_groups.new(name="ClothPin")
    pin_vg.add(list(set(pin_indices)), 1.0, "REPLACE")

    col_mod = body.modifiers.new("BodyCollide", "COLLISION")
    body.collision.thickness_outer = 0.008
    body.collision.cloth_friction = 3.0

    cloth_mod = hoodie.modifiers.new("HoodieCloth", "CLOTH")
    cs = cloth_mod.settings
    cs.quality = 6
    cs.mass = 0.35
    cs.tension_stiffness = 18.0
    cs.compression_stiffness = 12.0
    cs.bending_stiffness = 1.3
    cs.air_damping = 2.2
    cs.vertex_group_mass = "ClothPin"
    cloth_mod.collision_settings.use_collision = True
    cloth_mod.collision_settings.distance_min = 0.007

    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = 16
    for f in range(1, 15):
        bpy.context.scene.frame_set(f)

    deps = bpy.context.evaluated_depsgraph_get()
    eval_obj = hoodie.evaluated_get(deps)
    new_mesh = bpy.data.meshes.new_from_object(eval_obj)
    hoodie.modifiers.remove(cloth_mod)
    body.modifiers.remove(col_mod)
    old_mesh = hoodie.data
    hoodie.data = new_mesh
    bpy.data.meshes.remove(old_mesh)
    vg_pin = hoodie.vertex_groups.get("ClothPin")
    if vg_pin:
        hoodie.vertex_groups.remove(vg_pin)
    bpy.context.scene.frame_set(1)

    sm = hoodie.modifiers.new("FabricSmooth", "SMOOTH")
    sm.factor = 0.40
    sm.iterations = 3
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = hoodie
    hoodie.select_set(True)
    bpy.ops.object.modifier_apply(modifier=sm.name)

    # Fix jagged collar boundary + add smooth tubular collar trim & snugly draped folded back hood
    hbm = bmesh.new()
    hbm.from_mesh(hoodie.data)
    hbm.verts.ensure_lookup_table()
    # Snap boundary vertices along the neck hole to a smooth open ellipse below neck
    for v in hbm.verts:
        if v.is_boundary and math.hypot(v.co.x / 0.11, (v.co.y + 0.015) / 0.11) < 1.0 and v.co.z > collar_z - 0.05:
            front_dip = smoothstep(-0.04, 0.06, -v.co.y)
            target_z = (collar_z + 0.020) - 0.038 * front_dip
            v.co.z = v.co.z * 0.25 + target_z * 0.75

    # Clean sculpted open collar rim resting comfortably around collarbone so neck shows cleanly
    neck_cx, neck_cy = 0.0, -0.015
    c_segs = 32
    c_prof = [
        (collar_z - 0.055, 0.145, 0.118),
        (collar_z - 0.020, 0.112, 0.096),
        (collar_z + 0.008, 0.076, 0.076),
        (collar_z + 0.014, 0.068, 0.070),
        (collar_z - 0.006, 0.060, 0.062),
    ]
    c_rings = []
    for pz, rx, ry in c_prof:
        ring = []
        for k in range(c_segs):
            a = 2 * math.pi * k / c_segs
            x = neck_cx + rx * math.cos(a)
            y = neck_cy + ry * math.sin(a)
            z = pz + 0.016 * math.sin(a)
            ring.append(hbm.verts.new((x, y, z)))
        c_rings.append(ring)
    for r in range(len(c_rings) - 1):
        for k in range(c_segs):
            nk = (k + 1) % c_segs
            hbm.faces.new((c_rings[r][k], c_rings[r][nk], c_rings[r + 1][nk], c_rings[r + 1][k]))

    # Clean thick double-walled draped hood resting snugly & symmetrically on upper back
    hood_sub = bmesh.new()
    hood_rings = 10
    hood_segs = 22
    hood_grid = []
    for j in range(hood_rings):
        tv = j / (hood_rings - 1)
        ring = []
        cy = 0.036 + 0.068 * math.sin(tv * math.pi * 0.78) + 0.008 * tv
        cz = (collar_z + 0.026) + 0.012 * math.sin(tv * math.pi * 0.65) - 0.190 * (tv ** 1.35)
        rx = 0.064 + 0.048 * math.sin(tv * math.pi * 0.85) * (1.0 - 0.22 * tv * tv)
        ry = 0.022 + 0.016 * math.sin(tv * math.pi)
        for k in range(hood_segs):
            ang = math.pi * (-0.70 + 1.40 * (k / (hood_segs - 1)))
            x = rx * math.sin(ang)
            y = cy + ry * (0.3 + 0.7 * math.cos(ang))
            z = cz + 0.005 * abs(math.sin(ang)) * (1.0 - tv)
            ring.append(hood_sub.verts.new((x, y, z)))
        hood_grid.append(ring)
    for j in range(hood_rings - 1):
        for k in range(hood_segs - 1):
            # Outward winding toward +Y (back)
            hood_sub.faces.new((hood_grid[j][k], hood_grid[j][k + 1], hood_grid[j + 1][k + 1], hood_grid[j + 1][k]))
    hood_sub.normal_update()
    # Thicken hood by 7mm into a closed solid shell so it looks plump from back, side & front
    solid_res = bmesh.ops.extrude_face_region(hood_sub, geom=hood_sub.faces[:])
    ext_verts = [e for e in solid_res["geom"] if isinstance(e, bmesh.types.BMVert)]
    for v in ext_verts:
        v.co += Vector((0.0, 0.007, 0.002))
    bmesh.ops.recalc_face_normals(hood_sub, faces=hood_sub.faces[:])

    # Merge hood_sub into hbm
    tmp_hood_mesh = bpy.data.meshes.new("_HoodTmp")
    hood_sub.to_mesh(tmp_hood_mesh)
    hood_sub.free()
    hbm.from_mesh(tmp_hood_mesh)
    bpy.data.meshes.remove(tmp_hood_mesh)

    # Closed sculpted ribbed wrist cuffs on both sleeves (zero ragged open sleeve hems!)
    hbm.verts.ensure_lookup_table()
    for side in ("l", "r"):
        ua_head = rig.data.bones[f"upperarm_{side}"].head_local.copy()
        la_tail = rig.data.bones[f"hand_{side}"].head_local.copy()
        w_axis = (la_tail - ua_head).normalized()
        up_ref = Vector((0, 0, 1))
        side_v = w_axis.cross(up_ref).normalized()
        up_v = side_v.cross(w_axis).normalized()

        # Extrude wrist cuff topologically directly from sleeve boundary loop so zero gap can ever open
        b_edges = [
            e for e in hbm.edges
            if e.is_boundary
            and all((v.co.x > 0.30 if side == "l" else v.co.x < -0.30) and v.co.z < 1.38 for v in e.verts)
        ]
        b_verts = sorted({v for e in b_edges for v in e.verts}, key=lambda v: v.index)
        if b_verts:
            b_ctr = sum((v.co for v in b_verts), Vector()) / len(b_verts)
            r_vals = [((v.co - b_ctr) - w_axis * (v.co - b_ctr).dot(w_axis)).length for v in b_verts]
            avg_r = clamp(sum(r_vals) / len(r_vals), 0.026, 0.032)
            for v in b_verts:
                rel = v.co - b_ctr
                rad_v = rel - w_axis * rel.dot(w_axis)
                dx = rad_v.dot(side_v)
                dy = rad_v.dot(up_v)
                ang = math.atan2(dy / 0.88, dx) if (dx * dx + dy * dy) > 1e-10 else 0.0
                target_pt = b_ctr + side_v * (avg_r * math.cos(ang)) + up_v * (avg_r * 0.88 * math.sin(ang))
                flat_pt = v.co - w_axis * rel.dot(w_axis)
                v.co = flat_pt.lerp(target_pt, 0.80)

            cur_edges = b_edges
            c_prof = [
                (0.008, avg_r * 0.96),
                (0.020, avg_r * 0.85),
                (0.022, 0.022),
                (0.010, 0.020),
            ]
            for off_ax, rad in c_prof:
                ret = bmesh.ops.extrude_edge_only(hbm, edges=cur_edges)
                new_verts = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
                cur_edges = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMEdge)]
                ctr = b_ctr + w_axis * off_ax
                for v in new_verts:
                    rel = v.co - b_ctr
                    rad_v = rel - w_axis * rel.dot(w_axis)
                    dx = rad_v.dot(side_v)
                    dy = rad_v.dot(up_v)
                    ang = math.atan2(dy / 0.88, dx) if (dx * dx + dy * dy) > 1e-10 else 0.0
                    v.co = ctr + side_v * (rad * math.cos(ang)) + up_v * (rad * 0.88 * math.sin(ang))

    bmesh.ops.recalc_face_normals(hbm, faces=hbm.faces[:])
    hbm.to_mesh(hoodie.data)
    hbm.free()
    assign_smooth_shading(hoodie)

    # Clear inherited skin UVMap so our hoodie UVMap is the active/only UV layer!
    while hoodie.data.uv_layers:
        hoodie.data.uv_layers.remove(hoodie.data.uv_layers[0])
    uv_layer = hoodie.data.uv_layers.new(name="UVMap")
    mesh = hoodie.data
    arm_l_start = rig.data.bones["upperarm_l"].head_local.copy()
    arm_l_end = rig.data.bones["hand_l"].head_local.copy()
    arm_r_start = rig.data.bones["upperarm_r"].head_local.copy()
    arm_r_end = rig.data.bones["hand_r"].head_local.copy()

    def sleeve_uv(pos: Vector, is_left: bool, seam_ang_ref: float | None = None) -> tuple[float, float, float]:
        a = arm_l_start if is_left else arm_r_start
        b = arm_l_end if is_left else arm_r_end
        axis = (b - a).normalized()
        rel = pos - a
        along = clamp(rel.dot(axis) / (b - a).length, 0.0, 1.0)
        radial = rel - axis * rel.dot(axis)
        up_ref = Vector((0, 0, 1))
        side_ref = axis.cross(up_ref).normalized()
        up_ortho = side_ref.cross(axis).normalized()
        ang = math.atan2(radial.dot(up_ortho), radial.dot(side_ref))
        if seam_ang_ref is not None:
            while ang - seam_ang_ref > math.pi:
                ang -= 2 * math.pi
            while ang - seam_ang_ref < -math.pi:
                ang += 2 * math.pi
        u_local = clamp(ang / (2 * math.pi) + 0.5, 0.0, 1.0)
        u = (0.02 + u_local * 0.32) if is_left else (0.36 + u_local * 0.32)
        v = 0.48 - along * 0.44
        return u, v, ang

    for poly in mesh.polygons:
        ctr = poly.center
        if (ctr.y > 0.045 and ctr.z > 1.32) or (abs(ctr.x) < 0.135 and ctr.z > collar_z - 0.035):
            for li in poly.loop_indices:
                co = mesh.vertices[mesh.loops[li].vertex_index].co
                u = clamp(0.84 + (co.x / 0.18) * 0.13, 0.70, 0.98)
                v = clamp(0.05 + ((co.z - (collar_z - 0.16)) / 0.30) * 0.41, 0.04, 0.48)
                uv_layer.data[li].uv = (u, v)
        elif abs(ctr.x) > 0.185 and ctr.z < 1.52:
            is_left = ctr.x > 0
            _, _, ref_ang = sleeve_uv(ctr, is_left)
            for li in poly.loop_indices:
                co = mesh.vertices[mesh.loops[li].vertex_index].co
                u, v, _ = sleeve_uv(co, is_left, ref_ang)
                uv_layer.data[li].uv = (u, v)
        elif ctr.y < 0.005:
            for li in poly.loop_indices:
                co = mesh.vertices[mesh.loops[li].vertex_index].co
                u = clamp(0.25 + (co.x / 0.24) * 0.22, 0.02, 0.48)
                v = clamp(0.52 + ((co.z - 0.95) / 0.63) * 0.45, 0.52, 0.98)
                uv_layer.data[li].uv = (u, v)
        else:
            for li in poly.loop_indices:
                co = mesh.vertices[mesh.loops[li].vertex_index].co
                u = clamp(0.75 - (co.x / 0.24) * 0.22, 0.52, 0.98)
                v = clamp(0.52 + ((co.z - 0.95) / 0.63) * 0.45, 0.52, 0.98)
                uv_layer.data[li].uv = (u, v)

    # Duplicate for Summer BEFORE adding winter zipper/drawstrings
    hoodie_summer = hoodie.copy()
    hoodie_summer.data = hoodie.data.copy()
    hoodie_summer.name = "Hoodie_Summer"
    hoodie_summer.data.name = "Hoodie_Summer_Mesh"
    bpy.context.scene.collection.objects.link(hoodie_summer)

    hoodie.name = "Hoodie_Winter"
    hoodie.data.name = "Hoodie_Winter_Mesh"

    # Build hanging drawstrings onto a helper mesh and join into both hoodies cleanly
    def build_drawstrings_obj(obj_name: str, ref_hoodie: bpy.types.Object) -> bpy.types.Object:
        dbm = bmesh.new()
        for side_x in (-0.028, 0.028):
            pts = []
            for s in range(10):
                t = s / 9.0
                z = (collar_z - 0.005) - t * 0.165
                sx = side_x * (1.0 + 0.15 * math.sin(t * math.pi))
                hit, loc, _, _ = ref_hoodie.ray_cast(Vector((sx, -0.5, z)), Vector((0.0, 1.0, 0.0)))
                if hit:
                    pts.append(loc + Vector((0.0, -0.0055, 0.0)))
            if len(pts) >= 4:
                prev_r = None
                for p in pts:
                    r = [
                        dbm.verts.new((p.x + 0.0032 * math.cos(a), p.y + 0.0032 * math.sin(a), p.z))
                        for a in [k * math.pi / 3.0 for k in range(6)]
                    ]
                    if prev_r is not None:
                        for k in range(6):
                            nk = (k + 1) % 6
                            f = dbm.faces.new((prev_r[k], prev_r[nk], r[nk], r[k]))
                            f.material_index = 0
                    prev_r = r
        dmesh = bpy.data.meshes.new(obj_name + "_Mesh")
        dbm.to_mesh(dmesh)
        dbm.free()
        dobj = bpy.data.objects.new(obj_name, dmesh)
        bpy.context.scene.collection.objects.link(dobj)
        assign_smooth_shading(dobj)
        duv = dobj.data.uv_layers.new(name="UVMap")
        for poly in dobj.data.polygons:
            for li in poly.loop_indices:
                duv.data[li].uv = (0.82, 0.25)
        return dobj

    ds_winter = build_drawstrings_obj("Drawstrings_W", hoodie)
    ds_summer = build_drawstrings_obj("Drawstrings_S", hoodie_summer)

    # Add metal center zipper track & slider onto Hoodie_Winter (material slot 1)
    zip_bm = bmesh.new()
    z_steps = 22
    zip_pts = []
    for s in range(z_steps):
        z = 0.960 + ((collar_z - 0.014) - 0.960) * (s / (z_steps - 1))
        hit, loc, nrm, _ = hoodie.ray_cast(Vector((0.0, -0.5, z)), Vector((0.0, 1.0, 0.0)))
        if hit:
            zip_pts.append(loc + Vector((0.0, -0.0028, 0.0)))
    if len(zip_pts) >= 4:
        prev_ring = None
        for p in zip_pts:
            r = [
                zip_bm.verts.new((p.x - 0.0032, p.y, p.z)),
                zip_bm.verts.new((p.x + 0.0032, p.y, p.z)),
                zip_bm.verts.new((p.x + 0.0032, p.y + 0.003, p.z)),
                zip_bm.verts.new((p.x - 0.0032, p.y + 0.003, p.z)),
            ]
            if prev_ring is not None:
                for k in range(4):
                    nk = (k + 1) % 4
                    zip_bm.faces.new((prev_ring[k], prev_ring[nk], r[nk], r[k]))
            prev_ring = r
        tp = zip_pts[-2]
        bmesh.ops.create_cube(zip_bm, size=1.0, matrix=Matrix.Translation((tp.x, tp.y - 0.0055, tp.z - 0.012)) @ Matrix.Diagonal((0.009, 0.004, 0.024, 1.0)))

    zip_mesh = bpy.data.meshes.new("Zipper_Mesh")
    zip_bm.to_mesh(zip_mesh)
    zip_bm.free()
    zip_obj = bpy.data.objects.new("Zipper_Temp", zip_mesh)
    bpy.context.scene.collection.objects.link(zip_obj)

    mat_winter = make_pbr_material(
        "Mat_Hoodie_Winter",
        albedo_path=TEX_DIR / "hoodie_winter_albedo.png",
        normal_path=TEX_DIR / "hoodie_normal.png",
        normal_strength=0.55,
        roughness_path=TEX_DIR / "hoodie_roughness.png",
    )
    mat_summer = make_pbr_material(
        "Mat_Hoodie_Summer",
        albedo_path=TEX_DIR / "hoodie_summer_albedo.png",
        normal_path=TEX_DIR / "hoodie_normal.png",
        normal_strength=0.55,
        roughness_path=TEX_DIR / "hoodie_roughness.png",
    )
    mat_metal = make_pbr_material(
        "Mat_Metal_Hardware",
        base_color=(0.76, 0.78, 0.80, 1.0),
        roughness_val=0.22,
        metallic=0.9,
    )

    set_single_material(hoodie, mat_winter)
    set_single_material(ds_winter, mat_winter)
    set_single_material(hoodie_summer, mat_summer)
    set_single_material(ds_summer, mat_summer)
    set_single_material(zip_obj, mat_metal)

    transfer_weights_and_bind(body, hoodie, rig)
    transfer_weights_and_bind(body, ds_winter, rig)
    transfer_weights_and_bind(body, hoodie_summer, rig)
    transfer_weights_and_bind(body, ds_summer, rig)
    transfer_weights_and_bind(body, zip_obj, rig)

    # Strip any leaked head bone weights from hoodie parts so collar never rotates with jaw/chin
    for hpart in (hoodie, ds_winter, hoodie_summer, ds_summer, zip_obj):
        hvg = hpart.vertex_groups.get("head")
        if hvg:
            hpart.vertex_groups.remove(hvg)
        sp3 = hpart.vertex_groups.get("spine_03") or hpart.vertex_groups.new(name="spine_03")
        for v in hpart.data.vertices:
            if sum(g.weight for g in v.groups) < 1e-4:
                sp3.add([v.index], 1.0, "REPLACE")
        if len(hpart.vertex_groups) > 0:
            bpy.ops.object.select_all(action="DESELECT")
            bpy.context.view_layer.objects.active = hpart
            hpart.select_set(True)
            bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)

    bpy.ops.object.select_all(action="DESELECT")
    zip_obj.select_set(True)
    ds_winter.select_set(True)
    hoodie.select_set(True)
    bpy.context.view_layer.objects.active = hoodie
    bpy.ops.object.join()

    bpy.ops.object.select_all(action="DESELECT")
    ds_summer.select_set(True)
    hoodie_summer.select_set(True)
    bpy.context.view_layer.objects.active = hoodie_summer
    bpy.ops.object.join()

    return hoodie, hoodie_summer


def build_pants(body: bpy.types.Object, rig: bpy.types.Object) -> tuple[bpy.types.Object, bpy.types.Object]:
    """Extract relaxed-fit baggy sweatpants from basemesh, cloth-simulate folds, and produce Winter & Summer."""

    def in_pants(co: Vector) -> bool:
        return 0.135 <= co.z <= 1.045 and abs(co.x) < 0.30

    pants = duplicate_body_subset(body, "Pants_Base", in_pants)

    bm = bmesh.new()
    bm.from_mesh(pants.data)
    bm.verts.ensure_lookup_table()
    for _ in range(4):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()

    pin_indices = []
    for i, v in enumerate(bm.verts):
        co = v.co.copy()
        n = v.normal.normalized() if v.normal.length > 1e-6 else Vector((0, -1, 0))
        # Baggy sweatpants profile: roomy through thighs & knees, snugger waist tucked under hoodie
        cuff_t = 1.0 - smoothstep(0.135, 0.25, co.z)
        waist_t = smoothstep(0.88, 1.045, co.z)
        knee_bag = math.exp(-((co.z - 0.50) / 0.26) ** 2)
        offset = 0.025 + 0.012 * knee_bag - 0.014 * cuff_t - 0.016 * waist_t
        v.co = co + n * offset
        if waist_t > 0.65 or cuff_t > 0.75:
            pin_indices.append(i)

    bm.to_mesh(pants.data)
    bm.free()

    pin_vg = pants.vertex_groups.new(name="ClothPin")
    pin_vg.add(pin_indices, 1.0, "REPLACE")

    col_mod = body.modifiers.new("BodyCollideP", "COLLISION")
    body.collision.thickness_outer = 0.008
    body.collision.cloth_friction = 3.0

    cloth_mod = pants.modifiers.new("PantsCloth", "CLOTH")
    cs = cloth_mod.settings
    cs.quality = 6
    cs.mass = 0.35
    cs.tension_stiffness = 14.0
    cs.compression_stiffness = 8.0
    cs.bending_stiffness = 0.8
    cs.air_damping = 2.0
    cs.vertex_group_mass = "ClothPin"
    cloth_mod.collision_settings.use_collision = True
    cloth_mod.collision_settings.distance_min = 0.007

    for f in range(1, 15):
        bpy.context.scene.frame_set(f)

    deps = bpy.context.evaluated_depsgraph_get()
    eval_obj = pants.evaluated_get(deps)
    new_mesh = bpy.data.meshes.new_from_object(eval_obj)
    pants.modifiers.remove(cloth_mod)
    body.modifiers.remove(col_mod)
    old_mesh = pants.data
    pants.data = new_mesh
    bpy.data.meshes.remove(old_mesh)
    vg_pin = pants.vertex_groups.get("ClothPin")
    if vg_pin:
        pants.vertex_groups.remove(vg_pin)
    bpy.context.scene.frame_set(1)

    sm = pants.modifiers.new("PantsSmooth", "SMOOTH")
    sm.factor = 0.40
    sm.iterations = 3
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = pants
    pants.select_set(True)
    bpy.ops.object.modifier_apply(modifier=sm.name)
    assign_smooth_shading(pants)

    # Clear inherited skin UVMap before adding Pants UVMap
    while pants.data.uv_layers:
        pants.data.uv_layers.remove(pants.data.uv_layers[0])
    uv_layer = pants.data.uv_layers.new(name="UVMap")
    mesh = pants.data
    for poly in mesh.polygons:
        ctr = poly.center
        cx = 0.14 if ctr.x >= 0 else -0.14
        if ctr.z > 0.90:
            cx = 0.0
        ref_ang = math.atan2(ctr.y, ctr.x - cx)
        for li in poly.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            ang = math.atan2(co.y, co.x - cx)
            while ang - ref_ang > math.pi:
                ang -= 2 * math.pi
            while ang - ref_ang < -math.pi:
                ang += 2 * math.pi
            u = clamp(ang / (2 * math.pi) + 0.5, 0.0, 1.0)
            v = clamp((co.z - 0.13) / (1.09 - 0.13), 0.0, 1.0)
            uv_layer.data[li].uv = (u, v)

    pants_summer = pants.copy()
    pants_summer.data = pants.data.copy()
    pants_summer.name = "Pants_Summer"
    pants_summer.data.name = "Pants_Summer_Mesh"
    bpy.context.scene.collection.objects.link(pants_summer)

    pants.name = "Pants_Winter"
    pants.data.name = "Pants_Winter_Mesh"

    mat_gray = make_pbr_material(
        "Mat_Pants_Winter",
        albedo_path=TEX_DIR / "pants_gray_albedo.png",
        normal_path=TEX_DIR / "pants_normal.png",
        normal_strength=0.65,
        roughness_path=TEX_DIR / "pants_roughness.png",
    )
    mat_dark = make_pbr_material(
        "Mat_Pants_Summer",
        albedo_path=TEX_DIR / "pants_dark_albedo.png",
        normal_path=TEX_DIR / "pants_normal.png",
        normal_strength=0.65,
        roughness_path=TEX_DIR / "pants_roughness.png",
    )
    set_single_material(pants, mat_gray)
    set_single_material(pants_summer, mat_dark)

    transfer_weights_and_bind(body, pants, rig)
    transfer_weights_and_bind(body, pants_summer, rig)
    return pants, pants_summer


def build_headwear(body: bpy.types.Object, brows: bpy.types.Object, rig: bpy.types.Object) -> tuple[bpy.types.Object, bpy.types.Object]:
    """Build cozy sculpted Carhartt-style knit beanie and structured 6-panel cap clearing full forehead bounds."""
    brow_z = max(v.co.z for v in brows.data.vertices if v.co.y < -0.10) + 0.009
    # Include FULL forehead & cranium (no y > -0.145 cutoff!) so front never pokes through hat!
    skull_vs = [v.co for v in body.data.vertices if v.co.z > brow_z - 0.005 and abs(v.co.x) < 0.11]
    hx = sum(v.x for v in skull_vs) / len(skull_vs)
    front_y = min(v.y for v in skull_vs if v.z < brow_z + 0.065)
    back_y = max(v.y for v in skull_vs if v.z < brow_z + 0.065)
    hy = 0.5 * (front_y + back_y)
    ry_head = 0.5 * (back_y - front_y)
    rx_head = 0.5 * (max(v.x for v in skull_vs) - min(v.x for v in skull_vs))

    # 1. Winter Carhartt A18 Beanie: snug ribbed cuff with broad, soft-folded saggy crown (Photo 3)
    bm = bmesh.new()
    segs = 64
    profile = [
        (brow_z + 0.000, rx_head + 0.003, ry_head + 0.002, -0.002,  0.000, 0.0, 0.0),  # cuff inner tuck
        (brow_z - 0.006, rx_head + 0.011, ry_head + 0.010, -0.003,  0.000, 0.7, 0.0),  # cuff bottom outer
        (brow_z + 0.013, rx_head + 0.016, ry_head + 0.015, -0.002,  0.000, 1.0, 0.0),  # snug cuff lower
        (brow_z + 0.036, rx_head + 0.014, ry_head + 0.013, -0.001,  0.000, 1.0, 0.0),  # snug cuff upper
        (brow_z + 0.048, rx_head + 0.007, ry_head + 0.007,  0.001,  0.000, 0.5, 0.0),  # cuff fold groove
        (brow_z + 0.068, rx_head + 0.004, ry_head + 0.006,  0.007,  0.002, 0.6, 0.0),  # soft knit body
        (brow_z + 0.088, rx_head - 0.005, ry_head + 0.002,  0.017,  0.005, 0.5, 0.08), # inward sag crease
        (brow_z + 0.105, rx_head - 0.008, ry_head - 0.006,  0.021,  0.008, 0.5, 0.16), # soft baggy flop lip!
        (brow_z + 0.122, rx_head - 0.025, ry_head - 0.025,  0.024,  0.009, 0.3, 0.30), # broad soft rounded top
        (brow_z + 0.132, 0.032,           0.034,            0.024,  0.009, 0.1, 0.20), # wide soft cap top
        (brow_z + 0.135, 0.001,           0.001,            0.024,  0.009, 0.0, 0.0),  # soft apex
    ]
    rings = []
    for r_idx, (pz, rx, ry, py, px_sag, rib_w, gather_w) in enumerate(profile):
        ring = []
        for s in range(segs):
            a = 2 * math.pi * s / segs
            back_drop = 0.031 * max(0.0, math.sin(a)) * (1.0 - 0.75 * (r_idx / len(profile)))
            side_drop = 0.009 * (math.cos(a) ** 2) * max(0.0, 1.0 - r_idx / 5.0)
            fold_dent = -0.008 * math.exp(-((r_idx - 6.0) / 0.70) ** 2) * max(0.0, math.sin(a + 0.4))
            flop_out = 0.007 * math.exp(-((r_idx - 7.0) / 0.65) ** 2) * max(0.0, math.sin(a + 0.4))
            rib_disp = 0.0012 * math.cos(40.0 * a) * rib_w
            gather_disp = -0.0028 * abs(math.sin(2.0 * a)) * gather_w
            r_mult_x = rx + rib_disp + gather_disp + (fold_dent + flop_out) * 0.7
            r_mult_y = ry + rib_disp + gather_disp + fold_dent + flop_out
            z = pz - back_drop - side_drop + fold_dent * 0.4
            x = hx + px_sag + r_mult_x * math.cos(a)
            y = hy + py + r_mult_y * math.sin(a)
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)
    for r in range(len(rings) - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((rings[r][s], rings[r][ns], rings[r + 1][ns], rings[r + 1][s]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    beanie_mesh = bpy.data.meshes.new("Beanie_Winter_Mesh")
    bm.to_mesh(beanie_mesh)
    bm.free()
    beanie = bpy.data.objects.new("Beanie_Winter", beanie_mesh)
    bpy.context.scene.collection.objects.link(beanie)
    assign_smooth_shading(beanie)

    uv = beanie.data.uv_layers.new(name="UVMap")
    for poly in beanie.data.polygons:
        ctr = poly.center
        ref_a = math.atan2(ctr.y - hy, ctr.x - hx)
        for li in poly.loop_indices:
            co = beanie.data.vertices[beanie.data.loops[li].vertex_index].co
            a = math.atan2(co.y - hy, co.x - hx)
            while a - ref_a > math.pi:
                a -= 2 * math.pi
            while a - ref_a < -math.pi:
                a += 2 * math.pi
            u = a / (2 * math.pi) + 0.5
            v = clamp((co.z - brow_z) / 0.16, 0.0, 1.0)
            uv.data[li].uv = (u, v)

    mat_beanie = make_pbr_material(
        "Mat_Beanie_Winter",
        albedo_path=TEX_DIR / "beanie_albedo.png",
        normal_path=TEX_DIR / "beanie_normal.png",
        normal_strength=0.65,
        roughness_path=TEX_DIR / "beanie_roughness.png",
    )
    set_single_material(beanie, mat_beanie)

    # Woven front Carhartt square patch seated cleanly over the snug ribbed cuff
    pbm = bmesh.new()
    pz0 = brow_z + 0.012
    pz1 = brow_z + 0.042
    p_cols = 9
    bot_v, top_v = [], []
    for k in range(p_cols):
        t = (k / (p_cols - 1)) * 2.0 - 1.0
        a = -math.pi * 0.5 + t * 0.175
        rib_p = 0.0012 * math.cos(40.0 * a)
        px_b = hx + (rx_head + 0.0175 + rib_p) * math.cos(a)
        py_b = hy - 0.002 + (ry_head + 0.0165 + rib_p) * math.sin(a)
        px_t = hx + (rx_head + 0.0155 + rib_p) * math.cos(a)
        py_t = hy - 0.001 + (ry_head + 0.0145 + rib_p) * math.sin(a)
        bot_v.append(pbm.verts.new((px_b, py_b, pz0)))
        top_v.append(pbm.verts.new((px_t, py_t, pz1)))
    for k in range(p_cols - 1):
        pbm.faces.new((bot_v[k], bot_v[k + 1], top_v[k + 1], top_v[k]))
    pmesh = bpy.data.meshes.new("Beanie_Patch_Mesh")
    pbm.to_mesh(pmesh)
    pbm.free()
    patch_obj = bpy.data.objects.new("Beanie_Patch", pmesh)
    bpy.context.scene.collection.objects.link(patch_obj)
    puv = patch_obj.data.uv_layers.new(name="UVMap")
    for k, poly in enumerate(patch_obj.data.polygons):
        u0, u1 = k / (p_cols - 1), (k + 1) / (p_cols - 1)
        for li, uv_c in zip(poly.loop_indices, [(u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0)]):
            puv.data[li].uv = uv_c
    mat_patch = make_pbr_material("Mat_Beanie_Patch", albedo_path=TEX_DIR / "beanie_patch.png", roughness_val=0.82)
    set_single_material(patch_obj, mat_patch)

    bind_single_bone(beanie, rig, "head")
    bind_single_bone(patch_obj, rig, "head")
    bpy.ops.object.select_all(action="DESELECT")
    patch_obj.select_set(True)
    beanie.select_set(True)
    bpy.context.view_layer.objects.active = beanie
    bpy.ops.object.join()

    # 2. Summer 6-Panel Snapback Cap: structured upright front crown clearing full eyebrows + watertight brim
    cbm = bmesh.new()
    segs_c = 60
    cap_z = brow_z + 0.011
    c_prof = [
        (cap_z + 0.000, rx_head + 0.012, ry_head + 0.012, 0.000),
        (cap_z + 0.035, rx_head + 0.014, ry_head + 0.014, 0.000),
        (cap_z + 0.072, rx_head + 0.008, ry_head + 0.008, 0.001),
        (cap_z + 0.102, rx_head - 0.014, ry_head - 0.014, 0.002),
        (cap_z + 0.120, rx_head - 0.048, ry_head - 0.052, 0.003),
        (cap_z + 0.126, 0.002,           0.002,           0.003),
    ]
    crings = []
    for r_idx, (pz, rx, ry, py) in enumerate(c_prof):
        ring = []
        for s in range(segs_c):
            a = 2 * math.pi * s / segs_c
            back_drop = 0.031 * max(0.0, math.sin(a)) * (1.0 - 0.72 * (r_idx / len(c_prof)))
            # Crisp front vertical panel support + subtle 6-panel seam pinch grooves
            front_lift = 0.010 * max(0.0, -math.sin(a)) * math.sin((r_idx / (len(c_prof) - 1)) * math.pi)
            seam_groove = -0.0010 * (math.cos(6.0 * a) ** 8)
            x = hx + (rx + seam_groove) * math.cos(a)
            y = hy + py + (ry + seam_groove) * math.sin(a)
            z = pz - back_drop + front_lift
            ring.append(cbm.verts.new((x, y, z)))
        crings.append(ring)

    # Create crown with small back snapback keyhole arch at lower back (sin(a) > 0.85, r_idx < 2)
    for r in range(len(crings) - 1):
        for s in range(segs_c):
            ns = (s + 1) % segs_c
            a_mid = 2 * math.pi * (s + 0.5) / segs_c
            if r < 2 and math.sin(a_mid) > 0.86:
                continue
            cbm.faces.new((crings[r][s], crings[r][ns], crings[r + 1][ns], crings[r + 1][s]))

    # Snapback plastic strap across the lower back keyhole arch
    strap_y = hy + 0.002 + ry_head + 0.012
    strap_z = cap_z - 0.024
    bmesh.ops.create_cube(
        cbm, size=1.0,
        matrix=Matrix.Translation((hx, strap_y, strap_z)) @ Matrix.Diagonal((0.088, 0.006, 0.015, 1.0)),
    )

    # Top covered squatchee button
    bmesh.ops.create_icosphere(
        cbm, subdivisions=2, radius=0.009,
        matrix=Matrix.Translation((hx, hy + 0.003, cap_z + 0.126)) @ Matrix.Diagonal((1.0, 1.0, 0.50, 1.0)),
    )

    # Watertight wide sturdy slightly-curved athletic brim (closed shell so normals stay strictly outward)
    bu_segs = 28
    bv_rings = 7
    b_top = []
    b_bot = []
    for j in range(bv_rings):
        tv = j / (bv_rings - 1)
        row_t = []
        row_b = []
        for k in range(bu_segs):
            u = (k / (bu_segs - 1)) * 2.0 - 1.0
            x = hx + u * (rx_head + 0.014)
            reach = math.sqrt(max(0.0, 1.0 - 0.88 * u * u))
            y = hy - (ry_head - 0.005) - reach * (0.018 + 0.090 * tv)
            z = cap_z + 0.003 - 0.007 * u * u + 0.002 * tv
            taper_edge = 0.0012 if tv > 0.85 else 0.0
            row_t.append(cbm.verts.new((x, y, z + 0.0025 - taper_edge)))
            row_b.append(cbm.verts.new((x, y, z - 0.0018 + taper_edge * 0.5)))
        b_top.append(row_t)
        b_bot.append(row_b)
    for j in range(bv_rings - 1):
        for k in range(bu_segs - 1):
            cbm.faces.new((b_top[j][k], b_top[j + 1][k], b_top[j + 1][k + 1], b_top[j][k + 1]))
            cbm.faces.new((b_bot[j][k], b_bot[j][k + 1], b_bot[j + 1][k + 1], b_bot[j + 1][k]))
    for k in range(bu_segs - 1):
        cbm.faces.new((b_top[-1][k], b_bot[-1][k], b_bot[-1][k + 1], b_top[-1][k + 1]))
        cbm.faces.new((b_top[0][k], b_top[0][k + 1], b_bot[0][k + 1], b_bot[0][k]))
    for j in range(bv_rings - 1):
        cbm.faces.new((b_top[j][0], b_bot[j][0], b_bot[j + 1][0], b_top[j + 1][0]))
        cbm.faces.new((b_top[j][-1], b_top[j + 1][-1], b_bot[j + 1][-1], b_bot[j][-1]))

    bmesh.ops.recalc_face_normals(cbm, faces=cbm.faces[:])
    cap_mesh = bpy.data.meshes.new("Cap_Summer_Mesh")
    cbm.to_mesh(cap_mesh)
    cbm.free()
    cap = bpy.data.objects.new("Cap_Summer", cap_mesh)
    bpy.context.scene.collection.objects.link(cap)
    assign_smooth_shading(cap)

    # Exact 1:1 front crown panel mapping around red 'M' (U=0.25, V=0.707)
    cuv = cap.data.uv_layers.new(name="UVMap")
    for poly in cap.data.polygons:
        ctr = poly.center
        if ctr.z < cap_z + 0.012 and ctr.y < hy - 0.092 and poly.normal.z < -0.2:
            for li in poly.loop_indices:
                cuv.data[li].uv = (0.75, 0.15)
        elif ctr.z < cap_z + 0.012 and ctr.y < hy - 0.092:
            for li in poly.loop_indices:
                cuv.data[li].uv = (0.25, 0.15)
        elif ctr.z >= cap_z + 0.008 and ctr.y < hy - 0.032 and abs(ctr.x - hx) < 0.086 and ctr.z < cap_z + 0.110:
            # Uniform scale 0.20 / 0.145 in both X and Z -> crisp 1:1 square 'M' with zero horizontal stretch!
            scale_uv = 0.20 / 0.145
            for li in poly.loop_indices:
                co = cap.data.vertices[cap.data.loops[li].vertex_index].co
                u = clamp(0.25 + (co.x - hx) * scale_uv, 0.04, 0.46)
                v = clamp(0.707 + (co.z - (cap_z + 0.056)) * scale_uv, 0.52, 0.94)
                cuv.data[li].uv = (u, v)
        else:
            for li in poly.loop_indices:
                cuv.data[li].uv = (0.80, 0.70)

    mat_cap = make_pbr_material(
        "Mat_Cap_Summer",
        albedo_path=TEX_DIR / "cap_albedo.png",
        normal_path=TEX_DIR / "cap_normal.png",
        normal_strength=0.50,
        roughness_path=TEX_DIR / "cap_roughness.png",
    )
    set_single_material(cap, mat_cap)
    bind_single_bone(cap, rig, "head")
    return beanie, cap


def build_boots(body: bpy.types.Object, rig: bpy.types.Object) -> bpy.types.Object:
    """Build clean sculpted lace-up brown outdoor work boots fitted to actual foot_l / foot_r bounds."""
    bm = bmesh.new()
    mat_leather = make_pbr_material(
        "Mat_Boot_Leather",
        albedo_path=TEX_DIR / "boot_leather_albedo.png",
        normal_path=TEX_DIR / "boot_normal.png",
        normal_strength=0.75,
        roughness_path=TEX_DIR / "boot_roughness.png",
    )
    mat_rubber = make_pbr_material(
        "Mat_Boot_Rubber",
        base_color=(0.08, 0.075, 0.07, 1.0),
        normal_path=TEX_DIR / "boot_normal.png",
        normal_strength=0.4,
        roughness_val=0.84,
    )
    mat_collar = make_pbr_material(
        "Mat_Boot_Collar",
        base_color=(0.17, 0.155, 0.145, 1.0),
        roughness_val=0.88,
    )
    mat_lace = make_pbr_material(
        "Mat_Boot_Lace",
        base_color=(0.68, 0.58, 0.42, 1.0),
        roughness_val=0.85,
    )

    foot_parts = []
    for side in ("l", "r"):
        foot_b = rig.data.bones[f"foot_{side}"]
        ball_b = rig.data.bones[f"ball_{side}"]
        ankle_x = foot_b.head_local.x
        heel_y = foot_b.head_local.y + 0.064
        toe_y = ball_b.tail_local.y - 0.032
        cy = 0.5 * (heel_y + toe_y)
        half_l = 0.5 * abs(heel_y - toe_y)
        half_w = 0.056

        # Centre the collar under the trouser cuff, along the sloping shin.
        shin = rig.data.bones[f"calf_{side}"].head_local - foot_b.head_local
        collar = foot_b.head_local.y - cy

        def boot_x(z: float) -> float:
            return ankle_x + max(0, z - foot_b.head_local.z) * shin.x / shin.z

        # Build boot for one foot with 4 material indices: 0 leather, 1 rubber sole, 2 collar, 3 lace
        fbm = bmesh.new()
        segs = 28

        def add_loft(rows, mat_idx: int):
            rings = []
            for z, sx, sy, y_off in rows:
                ring = []
                for k in range(segs):
                    a = 2 * math.pi * k / segs
                    ring.append(fbm.verts.new((boot_x(z) + sx * math.cos(a), cy + y_off + sy * math.sin(a), z)))
                rings.append(ring)
            for r in range(len(rings) - 1):
                for k in range(segs):
                    nk = (k + 1) % segs
                    f = fbm.faces.new((rings[r][k], rings[r][nk], rings[r + 1][nk], rings[r + 1][k]))
                    f.material_index = mat_idx
            # Cap bottom/top if closed
            if rows[0][1] > 0.01:
                f = fbm.faces.new(rings[0][::-1])
                f.material_index = mat_idx

        # Lugged dark rubber outsole (z = -0.018 to 0.018)
        add_loft([
            (-0.018, half_w * 0.98, half_l * 0.98, 0.0),
            (0.016, half_w * 1.02, half_l * 1.02, 0.0),
            (0.024, half_w * 0.96, half_l * 0.96, 0.0),
        ], 1)

        # Tan-brown nubuck upper (vamp + quarter shaft up to z=0.165)
        add_loft([
            (0.020, half_w * 0.95, half_l * 0.95, 0.0),
            (0.048, half_w * 0.90, half_l * 0.88, 0.008),
            (0.075, half_w * 0.84, half_l * 0.62, 0.039),
            (0.115, half_w * 0.80, half_l * 0.48, collar - 0.016),
            (0.158, half_w * 0.78, half_l * 0.39, collar - 0.004),
        ], 0)

        # Dark padded ankle collar (z = 0.145 to 0.185)
        add_loft([
            (0.148, half_w * 0.80, half_l * 0.40, collar - 0.005),
            (0.172, half_w * 0.84, half_l * 0.41, collar),
            (0.185, half_w * 0.72, half_l * 0.35, collar),
            (0.155, half_w * 0.62, half_l * 0.30, collar),
        ], 2)

        # Crisscross laces along front instep
        for j in range(4):
            lz = 0.088 + j * 0.018
            ly = cy - 0.019 + j * 0.016
            for dir_s in (-1, 1):
                p0 = Vector((boot_x(lz) - 0.022, ly - 0.008 * dir_s, lz))
                p1 = Vector((boot_x(lz) + 0.022, ly + 0.008 * dir_s, lz + 0.007))
                mid = 0.5 * (p0 + p1)
                d = p1 - p0
                rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
                m = Matrix.Translation(mid) @ rot @ Matrix.Diagonal((0.004, 0.004, d.length, 1.0))
                ret = bmesh.ops.create_cube(fbm, size=1.0, matrix=m)
                for v in ret["verts"]:
                    for f in v.link_faces:
                        f.material_index = 3

        bmesh.ops.triangulate(fbm, faces=fbm.faces[:])
        fmesh = bpy.data.meshes.new(f"Boot_{side}_Mesh")
        fbm.to_mesh(fmesh)
        fbm.free()
        fobj = bpy.data.objects.new(f"Boot_{side}", fmesh)
        bpy.context.scene.collection.objects.link(fobj)
        assign_smooth_shading(fobj)
        fuv = fobj.data.uv_layers.new(name="UVMap")
        for poly in fobj.data.polygons:
            for li in poly.loop_indices:
                co = fobj.data.vertices[fobj.data.loops[li].vertex_index].co
                fuv.data[li].uv = (clamp((co.x - ankle_x) * 4 + 0.5, 0, 1), clamp(co.y * 2 + 0.5, 0, 1))
        for m in (mat_leather, mat_rubber, mat_collar, mat_lace):
            fobj.data.materials.append(m)

        # Weight boot lower part to ball/foot, shaft to foot/calf
        fobj.parent = rig
        fobj.matrix_parent_inverse = rig.matrix_world.inverted()
        vg_foot = fobj.vertex_groups.new(name=f"foot_{side}")
        vg_ball = fobj.vertex_groups.new(name=f"ball_{side}")
        vg_calf = fobj.vertex_groups.new(name=f"calf_{side}")
        for v in fobj.data.vertices:
            toe_w = (1.0 - smoothstep(cy - 0.09, cy - 0.02, v.co.y)) * (1.0 - smoothstep(0.04, 0.08, v.co.z))
            # Match the cuff's calf influence at the overlap. Keep the sole rigid.
            calf_w = smoothstep(0.08, 0.17, v.co.z) * 0.91
            foot_w = max(0.0, 1.0 - toe_w - calf_w)
            if foot_w > 0:
                vg_foot.add([v.index], foot_w, "REPLACE")
            if toe_w > 0:
                vg_ball.add([v.index], toe_w, "REPLACE")
            if calf_w > 0:
                vg_calf.add([v.index], calf_w, "REPLACE")
        foot_parts.append(fobj)

    bpy.ops.object.select_all(action="DESELECT")
    for fo in foot_parts:
        fo.select_set(True)
    bpy.context.view_layer.objects.active = foot_parts[0]
    bpy.ops.object.join()
    boots = bpy.context.view_layer.objects.active
    boots.name = "Boots"
    arm_mod = boots.modifiers.new("Armature", "ARMATURE")
    arm_mod.object = rig
    return boots


def build_braces(teeth: bpy.types.Object, rig: bpy.types.Object) -> bpy.types.Object:
    """Build crisp metallic orthodontic braces + subtle teal ligatures fitted cleanly onto outer faces of teeth."""
    tvs = [v.co for v in teeth.data.vertices if v.co.y < -0.145]
    bm = bmesh.new()

    def add_arch(z_min: float, z_max: float, z_bias: float):
        pts = []
        for k in range(8):
            tx = -0.0195 + (0.0390) * (k / 7.0)
            near = [v for v in tvs if z_min <= v.z <= z_max and abs(v.x - tx) < 0.0038]
            if near:
                front_v = min(near, key=lambda v: v.y)
                z_mid = sum(v.z for v in near) / len(near) + z_bias
                pts.append(Vector((tx, front_v.y - 0.0015, z_mid)))
        if len(pts) < 4:
            return
        # Archwire (slot 0 gunmetal-silver so it reads crisply against white teeth)
        for i in range(len(pts) - 1):
            a, b = pts[i], pts[i + 1]
            d = b - a
            rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
            m = Matrix.Translation(0.5 * (a + b)) @ rot @ Matrix.Diagonal((0.0011, 0.0011, d.length, 1.0))
            ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
            for v in ret["verts"]:
                for f in v.link_faces:
                    f.material_index = 0
        # Silver brackets + teal ligature dot (slot 1)
        for p in pts:
            ang_y = -p.x * 18.0
            rot = Euler((0.0, 0.0, ang_y), "XYZ").to_matrix().to_4x4()
            m = Matrix.Translation(p) @ rot @ Matrix.Diagonal((0.0025, 0.0016, 0.0025, 1.0))
            ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
            for v in ret["verts"]:
                for f in v.link_faces:
                    f.material_index = 0
            tie_pos = p + Vector((0.0, -0.0006, 0.0))
            m_tie = Matrix.Translation(tie_pos) @ rot @ Matrix.Diagonal((0.0017, 0.0009, 0.0017, 1.0))
            t_ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m_tie)
            for v in t_ret["verts"]:
                for f in v.link_faces:
                    f.material_index = 1

    z_split = 0.5 * (max(v.z for v in tvs) + min(v.z for v in tvs))
    add_arch(z_split + 0.001, z_split + 0.020, -0.0024)
    add_arch(z_split - 0.018, z_split - 0.001, 0.0015)

    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new("Braces_Mesh")
    mat_braces = make_pbr_material("Mat_Braces", base_color=(0.34, 0.38, 0.44, 1.0), roughness_val=0.18, metallic=0.92)
    mat_tie = make_pbr_material("Mat_Braces_Tie", base_color=(0.14, 0.36, 0.44, 1.0), roughness_val=0.32, metallic=0.10)
    mesh.materials.append(mat_braces)
    mesh.materials.append(mat_tie)
    bm.to_mesh(mesh)
    bm.free()
    braces = bpy.data.objects.new("Braces", mesh)
    bpy.context.scene.collection.objects.link(braces)
    bind_single_bone(braces, rig, "head")
    return braces


def fit_brows(body: bpy.types.Object, brows: bpy.types.Object, eyes: bpy.types.Object):
    """Fit both brow cards to the forehead in elevation, preserving the clearance above the lids."""
    from mathutils.bvhtree import BVHTree

    skin = body.vertex_groups["body"].index
    indices = {v.index for v in body.data.vertices if any(g.group == skin and g.weight > 0.5 for g in v.groups)}
    polygons = [tuple(p.vertices) for p in body.data.polygons if all(i in indices for i in p.vertices)]
    surface = BVHTree.FromPolygons([v.co for v in body.data.vertices], polygons)
    eye_z = sum(v.co.z for v in eyes.data.vertices) / len(eyes.data.vertices)
    mesh = brows.data
    # Project in -Y front view. Nearest-point fitting can move the roots down the orbital rim.
    for v in mesh.vertices:
        x = v.co.x
        z = v.co.z + 0.004
        hit, _, _, _ = surface.ray_cast(Vector((x, -0.25, z)), Vector((0, 1, 0)))
        if hit is None:
            raise ValueError(f"Brow misses forehead at {x}, {z}")
        v.co = hit + Vector((0, -0.0014, 0))
    # Both sides sample the same inner-to-outer painted stroke, independent of the asset atlas.
    for loop in mesh.loops:
        co = mesh.vertices[loop.vertex_index].co
        mesh.uv_layers.active.data[loop.index].uv = (abs(co.x) / 0.072, (co.z - eye_z + 0.004) / 0.032)
    mesh.update()


def build_upper_lash(bm_obj: bpy.types.Object, eyes: bpy.types.Object, rig: bpy.types.Object) -> bpy.types.Object:
    """Build a crisp, BotW-style upper-eyelid-only shadow line (zero lower-eyelash eyeliner!)."""
    bm = bmesh.new()
    min_ey = min(v.co.y for v in eyes.data.vertices)
    for sgn in (-1.0, 1.0):
        e_vs = [v.co for v in eyes.data.vertices if (v.co.x * sgn) > 0.01 and v.co.y < min_ey + 0.025]
        cx = sum(v.x for v in e_vs) / len(e_vs)
        cz = sum(v.z for v in e_vs) / len(e_vs)
        fy = min(v.y for v in e_vs) - 0.0005

        # Sample body upper-eyelid arch right in front of the iris
        arch_pts = []
        for k in range(7):
            t = k / 6.0  # 0 inner canthus -> 1 outer corner
            lx = cx + sgn * (-0.0135 + 0.0275 * t)
            # Flatter, straighter upper lid curve matching resting calm eyelid closure
            lz = cz + 0.0010 + 0.0031 * (math.sin(t * math.pi) ** 0.66)
            ly = fy + 0.0025 * (2.0 * (t - 0.5)) ** 2
            arch_pts.append(Vector((lx, ly, lz)))

        # Create tapered flat ribbon hugging the upper eyelid rim
        rings = []
        for k, p in enumerate(arch_pts):
            t = k / 6.0
            th = 0.00016 + 0.00062 * math.sin(t * math.pi)
            r = [
                bm.verts.new((p.x, p.y - 0.0012, p.z - th * 0.4)),
                bm.verts.new((p.x, p.y - 0.0012, p.z + th * 1.1)),
                bm.verts.new((p.x, p.y + 0.0022, p.z + th * 1.1)),
                bm.verts.new((p.x, p.y + 0.0022, p.z - th * 0.4)),
            ]
            rings.append(r)
        for k in range(len(rings) - 1):
            for s in range(4):
                ns = (s + 1) % 4
                bm.faces.new((rings[k][s], rings[k][ns], rings[k + 1][ns], rings[k + 1][s]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new("UpperLash_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    lash = bpy.data.objects.new("UpperLash", mesh)
    bpy.context.scene.collection.objects.link(lash)
    assign_smooth_shading(lash)
    mat_lash = make_pbr_material("Mat_UpperLash", base_color=(0.20, 0.14, 0.10, 1.0), roughness_val=0.62, double_sided=True)
    set_single_material(lash, mat_lash)
    bind_single_bone(lash, rig, "head")
    transfer_shape_keys(bm_obj, lash, ["Blink", "Smile"], max_dist=0.025)
    return lash


def transfer_shape_keys(src: bpy.types.Object, dst: bpy.types.Object, key_names: list[str], max_dist: float = 0.03):
    """Transfer exact vertex-displacement shape keys (Smile, Blink, etc.) from basemesh to attached facial parts."""
    if not src.data.shape_keys or not dst.data.vertices:
        return
    src_basis = src.data.shape_keys.key_blocks["Basis"].data
    if not dst.data.shape_keys:
        dst.shape_key_add(name="Basis", from_mix=False)

    # Build quick lookup from src basis positions
    from mathutils.kdtree import KDTree
    kd = KDTree(len(src_basis))
    for i, item in enumerate(src_basis):
        kd.insert(item.co, i)
    kd.balance()

    nearest = []
    for v in dst.data.vertices:
        _, idx, dist = kd.find(v.co)
        nearest.append((idx, dist))

    for kname in key_names:
        sk_src = src.data.shape_keys.key_blocks.get(kname)
        if not sk_src:
            continue
        sk_dst = dst.shape_key_add(name=kname, from_mix=False)
        for vi, (s_idx, dist) in enumerate(nearest):
            if dist <= max_dist:
                delta = sk_src.data[s_idx].co - src_basis[s_idx].co
                sk_dst.data[vi].co = dst.data.vertices[vi].co + delta


def add_fringe(bm: bmesh.types.BMesh):
    """Sweep tapered locks out of the short02 forelock, in the existing hair material."""
    # Root and tip offsets, tip height, half width and sweep in mm from the model centreline.
    locks = [
        (-57, -70, 1717, 6, -3), (-48, -49, 1723, 8, -4),
        (-35, -41, 1726, 9, 2), (-26, -22, 1714, 8, -5),
        (-16, -12, 1720, 6, -4), (-5, 5, 1717, 9, -6),
        (8, 18, 1725, 7, 2), (21, 26, 1712, 9, 5),
        (31, 34, 1726, 6, 4), (43, 56, 1718, 8, 4), (54, 65, 1711, 6, 5),
    ]
    uv = bm.loops.layers.uv.active
    for i, (root, tip, height, width, sweep) in enumerate(locks):
        previous = []
        for t in (0.0, 0.30, 0.60, 0.82, 1.0):
            arc = math.sin(math.pi * t)
            x = root + (tip - root) * t + sweep * arc
            z = height + (1 - t) * (64 + 6 * math.cos(i * 2.0))
            # Bury the root and turn the tip back towards the forehead.
            depth = 161 + 15 * t + 19 * arc - 0.009 * x * x
            radius = width * (1 - t ** 1.65)
            row = []
            for side in ((0,) if t == 1 else (-1, 0, 1)):
                y = -depth + abs(side) * radius * 0.32 + side * radius * x * 0.018
                row.append(bm.verts.new((0.001 * (x + side * radius), 0.001 * y, 0.001 * z)))
            if previous:
                for j in range(2):
                    lower = row[j:j+2] if len(row) > 1 else row
                    face = bm.faces.new([previous[j], *lower, previous[j+1]])
                    # Sample two warm values in the opaque part of the crown atlas.
                    for loop in face.loops:
                        loop[uv].uv = (0.57 + 0.012 * j + 0.004 * (i % 3), 0.76 + (loop.vert.co.z - 1.71))
            previous = row


def prepare_short02_hair(hair_full: bpy.types.Object, body: bpy.types.Object, brows: bpy.types.Object, rig: bpy.types.Object) -> tuple[bpy.types.Object, bpy.types.Object]:
    """Shape tousled short02 bangs for Lincoln, apply dome BotW normals, and build clean Hair_UnderHat."""
    brow_z = max(v.co.z for v in brows.data.vertices if v.co.y < -0.10) + 0.004
    skull_vs = [v.co for v in body.data.vertices if v.co.z > brow_z - 0.01 and abs(v.co.x) < 0.11 and v.co.y > -0.145]
    hx = sum(v.x for v in skull_vs) / len(skull_vs)
    hy = 0.5 * (min(v.y for v in skull_vs) + max(v.y for v in skull_vs))
    skull_ctr = Vector((hx, hy, brow_z + 0.022))

    # Sculpt natural floppy tousled teen hair: tapered above ears, natural crown & soft draped bangs
    bm = bmesh.new()
    bm.from_mesh(hair_full.data)
    for v in bm.verts:
        if abs(v.co.x - hx) > 0.060 and v.co.z < brow_z + 0.030:
            taper = 1.0 - smoothstep(brow_z - 0.005, brow_z + 0.030, v.co.z)
            v.co.x -= math.copysign(0.011 * taper, v.co.x - hx)
        elif abs(v.co.x - hx) > 0.052 and v.co.z >= brow_z + 0.030:
            wobble = 0.003 * math.sin(v.co.y * 120.0 + v.co.z * 90.0)
            v.co.x -= math.copysign(0.003 + wobble, v.co.x - hx)
        if v.co.z > brow_z + 0.045:
            v.co.z += 0.002 + 0.005 * math.sin(v.co.x * 130.0 + v.co.y * 110.0)
        if v.co.y < hy - 0.042 and v.co.z < brow_z + 0.070:
            # Break the front edge into offset locks. Keep the temples clear.
            fringe = 1.0 - smoothstep(0.035, 0.075, abs(v.co.x))
            v.co.z -= 0.006 + fringe * (0.012 + 0.006 * math.sin(v.co.x * 215.0 + v.co.y * 60.0))
            v.co.x += 0.004 * fringe * math.sin(v.co.z * 104.0)
            v.co.y -= 0.003
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(hair_full.data)
    bm.free()
    assign_smooth_shading(hair_full)

    # Trim a separate hat mesh before adding the longer bangs.
    under = hair_full.copy()
    under.data = hair_full.data.copy()
    under.name = "Hair_UnderHat"
    under.data.name = "Hair_UnderHat_Mesh"
    bpy.context.scene.collection.objects.link(under)

    ubm = bmesh.new()
    ubm.from_mesh(under.data)
    to_del = []
    for v in ubm.verts:
        cut_z = brow_z + 0.010 - 0.028 * smoothstep(-0.04, 0.06, v.co.y)
        if v.co.z > cut_z or v.co.y < hy - 0.025:
            to_del.append(v)
        elif v.co.z > cut_z - 0.012:
            d = Vector((v.co.x - skull_ctr.x, v.co.y - skull_ctr.y, 0.0))
            if d.length > 0.02:
                v.co.x -= d.normalized().x * 0.005
                v.co.y -= d.normalized().y * 0.005
        elif abs(v.co.x - hx) > 0.060 and v.co.y >= hy - 0.020 and v.co.z < brow_z + 0.004:
            d = Vector((v.co.x - skull_ctr.x, v.co.y - skull_ctr.y, 0.0))
            if d.length > 0.02:
                v.co.x += d.normalized().x * 0.003
                v.co.y += d.normalized().y * 0.003
    if to_del:
        bmesh.ops.delete(ubm, geom=to_del, context="VERTS")
        loose = [v for v in ubm.verts if len(v.link_faces) == 0]
        if loose:
            bmesh.ops.delete(ubm, geom=loose, context="VERTS")
    # Prune tiny disconnected cheek/temple face islands (< 12 faces) left after trimming
    visited_f = set()
    tiny_verts = set()
    for start_f in ubm.faces:
        if start_f in visited_f:
            continue
        island = []
        stack = [start_f]
        visited_f.add(start_f)
        while stack:
            cur_f = stack.pop()
            island.append(cur_f)
            for ed in cur_f.edges:
                for nf in ed.link_faces:
                    if nf not in visited_f:
                        visited_f.add(nf)
                        stack.append(nf)
        if len(island) < 12:
            for f in island:
                for v in f.verts:
                    tiny_verts.add(v)
    if tiny_verts:
        bmesh.ops.delete(ubm, geom=list(tiny_verts), context="VERTS")
        loose2 = [v for v in ubm.verts if len(v.link_faces) == 0]
        if loose2:
            bmesh.ops.delete(ubm, geom=loose2, context="VERTS")
    bmesh.ops.triangulate(ubm, faces=ubm.faces[:])
    ubm.to_mesh(under.data)
    ubm.free()
    assign_smooth_shading(under)
    bind_single_bone(under, rig, "head")

    bm = bmesh.new()
    bm.from_mesh(hair_full.data)
    add_fringe(bm)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(hair_full.data)
    bm.free()
    assign_smooth_shading(hair_full)
    bind_single_bone(hair_full, rig, "head")

    def apply_stylized_hair_normals(hobj: bpy.types.Object):
        hmesh = hobj.data
        hverts = hmesh.vertices
        ln = []
        for loop in hmesh.loops:
            v = hverts[loop.vertex_index]
            orig = v.normal.normalized() if v.normal.length > 1e-6 else Vector((0, 0, 1))
            dome = (v.co - skull_ctr)
            dome = dome.normalized() if dome.length > 1e-5 else Vector((0, 0, 1))
            if orig.dot(dome) < 0:
                orig = -orig
            ln.append(tuple((orig * 0.45 + dome * 0.55).normalized()))
        hmesh.normals_split_custom_set(ln)

    apply_stylized_hair_normals(hair_full)
    apply_stylized_hair_normals(under)
    return hair_full, under


def apply_stylized_skin_normals(bm_obj: bpy.types.Object, rig: bpy.types.Object, eyes: bpy.types.Object, teeth: bpy.types.Object):
    """Blend face normals toward a smooth head ellipsoid and relax hand knuckle normals using actual head/eye/teeth Z."""
    mesh = bm_obj.data
    eye_cz = sum(v.co.z for v in eyes.data.vertices) / len(eyes.data.vertices)
    teeth_cz = sum(v.co.z for v in teeth.data.vertices if v.co.y < -0.12) / max(1, sum(1 for v in teeth.data.vertices if v.co.y < -0.12))
    nose_z = eye_cz - 0.040
    chin_floor = teeth_cz - 0.068

    head_vs = [v.co for v in mesh.vertices if v.co.z > chin_floor and abs(v.co.x) < 0.09]
    cx = 0.0
    cy = 0.5 * (min(v.y for v in head_vs) + max(v.y for v in head_vs))
    cz = 0.5 * (min(v.z for v in head_vs) + max(v.z for v in head_vs)) - 0.012
    rx, ry, rz = 0.088, 0.108, 0.120

    hand_l_ctr = rig.data.bones["hand_l"].tail_local.copy()
    hand_r_ctr = rig.data.bones["hand_r"].tail_local.copy()

    loop_normals = []
    verts = mesh.vertices
    for loop in mesh.loops:
        v = verts[loop.vertex_index]
        co = v.co
        orig_n = v.normal.normalized() if v.normal.length > 1e-6 else Vector((0, -1, 0))
        if co.z > chin_floor and co.y < -0.02 and abs(co.x) < 0.088:
            en = Vector(((co.x - cx) / (rx * rx), (co.y - cy) / (ry * ry), (co.z - cz) / (rz * rz))).normalized()
            # smoothstep expects ascending edges. Positive depth faces the camera in front view.
            depth = -co.y
            w = 0.72 * smoothstep(chin_floor, chin_floor + 0.033, co.z)
            w *= (1.0 - smoothstep(0.068, 0.088, abs(co.x))) * smoothstep(0.02, 0.07, depth)
            nose = math.exp(-((co.x / 0.018) ** 2 + ((co.z - nose_z) / 0.028) ** 2))
            lips = math.exp(-((co.x / 0.032) ** 2 + ((co.z - teeth_cz) / 0.012) ** 2))
            w *= 1.0 - (0.72 * nose + 0.68 * lips) * smoothstep(0.105, 0.145, depth)
            blended = (orig_n * (1.0 - w) + en * w).normalized()
            loop_normals.append(tuple(blended))
        elif abs(co.x) > 0.35 and co.z < 1.38:
            hc = hand_l_ctr if co.x > 0 else hand_r_ctr
            radial = (co - hc)
            radial = radial.normalized() if radial.length > 1e-5 else orig_n
            blended = (orig_n * 0.68 + radial * 0.32).normalized()
            loop_normals.append(tuple(blended))
        else:
            loop_normals.append(tuple(orig_n))

    mesh.normals_split_custom_set(loop_normals)


def aim_bone(rig: bpy.types.Object, bone_name: str, world_dir: Vector, roll_deg: float = 0.0):
    """Rotate pose bone so its local Y axis (head->tail) aligns with world_dir."""
    pb = rig.pose.bones[bone_name]
    pb.rotation_mode = "QUATERNION"
    bpy.context.view_layer.update()
    cur_dir = (pb.matrix.to_3x3() @ Vector((0, 1, 0))).normalized()
    tgt = world_dir.normalized()
    q_world = cur_dir.rotation_difference(tgt)
    # Convert world rotation delta into bone-local quaternion
    bone_rot_world = pb.matrix.to_quaternion()
    new_world_rot = q_world @ bone_rot_world
    if abs(roll_deg) > 1e-4:
        new_world_rot = Quaternion(tgt, math.radians(roll_deg)) @ new_world_rot
    # Compute parent-space matrix
    parent_mat = pb.parent.matrix if pb.parent else Matrix.Identity(4)
    rest_local = pb.bone.matrix_local
    if pb.bone.parent:
        rest_local = pb.bone.parent.matrix_local.inverted() @ pb.bone.matrix_local
    target_local_mat = parent_mat.to_3x3().inverted() @ new_world_rot.to_matrix()
    pb.rotation_quaternion = (rest_local.to_3x3().inverted() @ target_local_mat).to_quaternion()


def reset_pose(rig: bpy.types.Object):
    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        pb.location = Vector((0, 0, 0))
    bpy.context.view_layer.update()


def set_keyframe_pose(rig: bpy.types.Object, frame: int, bones: list[str] | None = None):
    target_bones = bones or [pb.name for pb in rig.pose.bones]
    for bname in target_bones:
        pb = rig.pose.bones[bname]
        pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
        if bname == "pelvis":
            pb.keyframe_insert(data_path="location", frame=frame)


def pose_hand_fingers(rig: bpy.types.Object, side: str, style: str = "relaxed"):
    """Adduct fingers cleanly side-by-side (zero spider claw!) and apply natural relaxed/rod/reel grip."""
    s_sgn = 1.0 if side == "l" else -1.0
    # Adduction Z offsets pull index & ring/pinky inward toward middle finger so fingers stay grouped
    adduct_01 = {"index": -0.06 * s_sgn, "middle": 0.0, "ring": 0.05 * s_sgn, "pinky": 0.11 * s_sgn}

    if style == "rod":
        # Firm cylindrical rod-handle grip (index slightly trigger-relaxed, thumb forward on top)
        curls = {"index": 0.72, "middle": 0.92, "ring": 1.02, "pinky": 1.12}
        t1_rot = Euler((0.28, 0.15 * s_sgn, -0.35 * s_sgn), "XYZ")
        t2_rot = Euler((0.24, 0.0, 0.0), "XYZ")
    elif style == "reel":
        # Loose spinning-reel handle pinch/cup
        curls = {"index": 0.62, "middle": 0.72, "ring": 0.86, "pinky": 0.98}
        t1_rot = Euler((0.36, 0.10 * s_sgn, -0.45 * s_sgn), "XYZ")
        t2_rot = Euler((0.40, 0.0, 0.0), "XYZ")
    else:
        # Soft natural idle cascade
        curls = {"index": 0.32, "middle": 0.45, "ring": 0.58, "pinky": 0.70}
        t1_rot = Euler((0.22, 0.06 * s_sgn, -0.32 * s_sgn), "XYZ")
        t2_rot = Euler((0.20, 0.0, 0.0), "XYZ")

    for f_name, base_c in curls.items():
        for seg, mult in [("01", 0.58), ("02", 0.92), ("03", 0.68)]:
            pb = rig.pose.bones[f"{f_name}_{seg}_{side}"]
            pb.rotation_mode = "QUATERNION"
            z_add = adduct_01[f_name] if seg == "01" else 0.0
            pb.rotation_quaternion = Euler((base_c * mult, 0.0, z_add), "XYZ").to_quaternion()

    t1 = rig.pose.bones[f"thumb_01_{side}"]
    t1.rotation_mode = "QUATERNION"
    t1.rotation_quaternion = t1_rot.to_quaternion()
    t2 = rig.pose.bones[f"thumb_02_{side}"]
    t2.rotation_mode = "QUATERNION"
    t2.rotation_quaternion = t2_rot.to_quaternion()


def relax_fingers(rig: bpy.types.Object, style: str = "relaxed"):
    for side in ("l", "r"):
        pose_hand_fingers(rig, side, style=style)


def apply_natural_standing_base(rig: bpy.types.Object, hip_shift_x: float = -0.015, breath: float = 0.0):
    reset_pose(rig)
    rig.pose.bones["pelvis"].location = Vector((hip_shift_x, 0.0, -0.012))
    # Subtle natural teenage posture: slight lumbar/chest curve, relaxed shoulders
    aim_bone(rig, "spine_01", Vector((0.02, 0.04, 1.0)))
    aim_bone(rig, "spine_02", Vector((-0.01, -0.02 - 0.02 * breath, 1.0)))
    aim_bone(rig, "spine_03", Vector((-0.01, -0.03 - 0.03 * breath, 1.0)))
    aim_bone(rig, "neck_01", Vector((0.0, -0.14, 1.0)))
    aim_bone(rig, "head", Vector((0.0, -0.04, 1.0)))

    # Relaxed hanging arms with natural elbow bend
    for s, side in ((1.0, "l"), (-1.0, "r")):
        aim_bone(rig, f"clavicle_{side}", Vector((s * 0.96, -0.05, -0.16 - 0.03 * breath)))
        aim_bone(rig, f"upperarm_{side}", Vector((s * 0.14, 0.03, -0.99)), roll_deg=s * 12)
        aim_bone(rig, f"lowerarm_{side}", Vector((-s * 0.04, -0.22, -0.97)))
        aim_bone(rig, f"hand_{side}", Vector((-s * 0.06, -0.18, -0.98)))

    # Natural stance: feet closer together, knees soft, feet flat
    for s, side in ((1.0, "l"), (-1.0, "r")):
        aim_bone(rig, f"thigh_{side}", Vector((-s * 0.055, -0.05, -0.997)))
        aim_bone(rig, f"calf_{side}", Vector((s * 0.01, 0.05, -0.998)))
        aim_bone(rig, f"foot_{side}", Vector((0.0, -0.96, -0.28)))
        aim_bone(rig, f"ball_{side}", Vector((0.0, -1.0, 0.02)))

    relax_fingers(rig, style="relaxed")
    bpy.context.view_layer.update()


def build_animations(rig: bpy.types.Object, smile_objs: list[bpy.types.Object]):
    """Author 4 clean NLA animations so Godot imports them into AnimationPlayer."""
    if not rig.animation_data:
        rig.animation_data_create()

    def push_action(name: str, fn, frames: int):
        act = bpy.data.actions.new(name=name)
        rig.animation_data.action = act
        fn()
        track = rig.animation_data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 1, act)
        strip.action_frame_start = 1
        strip.action_frame_end = frames
        rig.animation_data.action = None

    def make_idle():
        for f, b in [(1, 0.0), (25, 1.0), (50, 0.0)]:
            apply_natural_standing_base(rig, hip_shift_x=-0.015, breath=b)
            set_keyframe_pose(rig, f)

    def make_fishing_ready():
        for f, b in [(1, 0.0), (25, 1.0), (50, 0.0)]:
            apply_natural_standing_base(rig, hip_shift_x=0.0, breath=b)
            # Natural torso stance + separated rod-handle (right) & reel-crank (left) hands (~20cm apart)
            aim_bone(rig, "spine_02", Vector((0.02, -0.07, 1.0)))
            aim_bone(rig, "spine_03", Vector((0.04, -0.08 - 0.02 * b, 1.0)), roll_deg=-6)
            aim_bone(rig, "head", Vector((-0.03, -0.10, 1.0)))
            # Right arm holding rod handle comfortably forward-right of center
            aim_bone(rig, "clavicle_r", Vector((-0.95, -0.10, -0.12)))
            aim_bone(rig, "upperarm_r", Vector((-0.18, -0.20, -0.96)))
            aim_bone(rig, "lowerarm_r", Vector((0.08, -0.94, 0.33)), roll_deg=-15)
            aim_bone(rig, "hand_r", Vector((0.02, -0.96, 0.28)))
            # Left arm reaching smoothly to reel crank ~20cm left of right hand (no collision)
            aim_bone(rig, "clavicle_l", Vector((0.94, -0.18, -0.12)))
            aim_bone(rig, "upperarm_l", Vector((0.16, -0.32, -0.93)))
            aim_bone(rig, "lowerarm_l", Vector((-0.24, -0.92, 0.30)), roll_deg=18)
            aim_bone(rig, "hand_l", Vector((-0.18, -0.94, 0.29)))
            pose_hand_fingers(rig, "r", style="rod")
            pose_hand_fingers(rig, "l", style="reel")
            set_keyframe_pose(rig, f)

    def make_catch_hold():
        for f, b in [(1, 0.0), (25, 1.0), (50, 0.0)]:
            apply_natural_standing_base(rig, hip_shift_x=-0.02, breath=b)
            # Counter-lean torso right as left arm lifts fish high
            aim_bone(rig, "spine_02", Vector((-0.08, 0.02, 1.0)))
            aim_bone(rig, "spine_03", Vector((-0.10, -0.02, 1.0)), roll_deg=10)
            aim_bone(rig, "head", Vector((0.12, -0.10, 1.0)))
            # Left arm holding fish cleanly to the side so portrait view stays unobstructed
            aim_bone(rig, "clavicle_l", Vector((0.92, -0.12, 0.24)))
            aim_bone(rig, "upperarm_l", Vector((0.44, -0.58, -0.18)))
            aim_bone(rig, "lowerarm_l", Vector((-0.18, -0.42, 0.89)))
            aim_bone(rig, "hand_l", Vector((-0.05, -0.78, 0.62)))
            # Right arm resting down holding rod
            aim_bone(rig, "upperarm_r", Vector((-0.16, -0.05, -0.98)))
            aim_bone(rig, "lowerarm_r", Vector((0.04, -0.55, -0.83)))
            pose_hand_fingers(rig, "l", style="reel")
            pose_hand_fingers(rig, "r", style="rod")
            set_keyframe_pose(rig, f)

    def make_walk():
        steps = [
            (1, 0.0),
            (7, 0.25),
            (13, 0.50),
            (19, 0.75),
            (25, 1.0),
        ]
        for f, phase in steps:
            ang = phase * 2 * math.pi
            s = math.sin(ang)
            c = math.cos(ang)
            apply_natural_standing_base(rig, hip_shift_x=0.022 * c)
            rig.pose.bones["pelvis"].location = Vector((0.022 * c, 0.0, -0.02 + 0.025 * abs(s)))
            aim_bone(rig, "spine_02", Vector((0.0, -0.07, 1.0)), roll_deg=-6.0 * s)
            aim_bone(rig, "spine_03", Vector((0.0, -0.08, 1.0)), roll_deg=-8.0 * s)
            for sign, side, ph in ((1.0, "l", ang), (-1.0, "r", ang + math.pi)):
                ls = math.sin(ph)
                lc = math.cos(ph)
                aim_bone(rig, f"thigh_{side}", Vector((-sign * 0.03, -0.45 * ls, -0.89)))
                knee_bend = max(0.0, -lc) * 0.65 + 0.12
                aim_bone(rig, f"calf_{side}", Vector((0.0, -0.45 * ls + knee_bend, -0.88)))
                aim_bone(rig, f"foot_{side}", Vector((0.0, -0.94, -0.25 + 0.30 * ls)))
                aim_bone(rig, f"ball_{side}", Vector((0.0, -1.0, 0.08 * max(0.0, -ls))))
                aim_bone(rig, f"upperarm_{side}", Vector((sign * 0.12, 0.32 * ls, -0.94)))
                aim_bone(rig, f"lowerarm_{side}", Vector((-sign * 0.04, -0.35 + 0.20 * ls, -0.93)))
            relax_fingers(rig, style="relaxed")
            set_keyframe_pose(rig, f)

    push_action("Idle_Relaxed", make_idle, 50)
    push_action("Fishing_Ready", make_fishing_ready, 50)
    push_action("Catch_Hold", make_catch_hold, 50)
    push_action("Walk_Cycle", make_walk, 25)
    reset_pose(rig)


def main():
    global TEX_DIR
    with tempfile.TemporaryDirectory(prefix="lincoln_tex_") as tmp_tex:
        TEX_DIR = Path(tmp_tex)
        subprocess.run(
            [find_uv(), "run", str(ROOT / "tools" / "lincoln_textures.py"), "--out", str(TEX_DIR)],
            check=True,
        )
        _build_scene()


def _build_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.preferences.addon_enable(module="bl_ext.blender_org.mpfb")

    HumanService = dimp("mpfb.services.humanservice", "HumanService")
    TargetService = dimp("mpfb.services.targetservice", "TargetService")
    AssetService = dimp("mpfb.services.assetservice", "AssetService")
    FaceService = dimp("mpfb.services.faceservice", "FaceService")

    # 1. Create 15yo, 6'2" (~1.86m barefoot -> 1.88m in boots), slim/lanky teen male with softer youth face
    macro = TargetService.get_default_macro_info_dict()
    macro.update({
        "gender": 1.0,
        "age": 0.22,
        "weight": 0.14,
        "muscle": 0.14,
        "height": 0.85,
        "proportions": 0.56,
        "race": {"caucasian": 1.0, "asian": 0.0, "african": 0.0},
    })
    bm_obj = HumanService.create_human(
        mask_helpers=False,
        detailed_helpers=True,
        extra_vertex_groups=True,
        feet_on_ground=True,
        scale=0.1,
        macro_detail_dict=macro,
    )
    bm_obj.name = "Lincoln_Body"

    # 2. Keep the long face, with softer cheeks and a less projected chin.
    likeness = [
        # Straighter sturdy athletic teen neck + slim lanky 6'2" torso/arms
        {"target": "neck-scale-vert-incr", "value": 0.22},
        {"target": "neck-scale-horiz-incr", "value": 0.26},
        {"target": "neck-scale-depth-incr", "value": 0.08},
        {"target": "measure-shoulder-dist-decr", "value": 0.16},
        {"target": "torso-scale-horiz-decr", "value": 0.16},
        {"target": "torso-scale-depth-decr", "value": 0.12},
        {"target": "l-upperarm-muscle-decr", "value": 0.16},
        {"target": "r-upperarm-muscle-decr", "value": 0.16},
        # Smooth longer oval teen face (no boxy chin block; natural athletic U-jaw)
        {"target": "head-oval", "value": 0.44},
        {"target": "head-scale-horiz-decr", "value": 0.30},
        {"target": "head-scale-vert-incr", "value": 0.36},
        {"target": "head-fat-decr", "value": 0.09},
        {"target": "l-cheek-volume-decr", "value": 0.03},
        {"target": "r-cheek-volume-decr", "value": 0.03},
        {"target": "chin-height-incr", "value": 0.36},
        {"target": "chin-jaw-drop-incr", "value": 0.22},
        {"target": "chin-prominent-incr", "value": 0.13},
        {"target": "chin-prognathism-incr", "value": 0.03},
        # Retain width across the alae and soften the downward tip.
        {"target": "nose-trans-up", "value": 0.24},
        {"target": "nose-scale-vert-incr", "value": 0.12},
        {"target": "nose-scale-depth-incr", "value": 0.08},
        {"target": "nose-point-down", "value": 0.04},
        {"target": "nose-flaring-decr", "value": 0.08},
        {"target": "nose-compression-compress", "value": 0.20},
        {"target": "nose-volume-decr", "value": 0.16},
        {"target": "nose-nostrils-width-decr", "value": 0.08},
        {"target": "nose-point-width-decr", "value": 0.08},
        {"target": "nose-nostrils-angle-down", "value": 0.08},
        {"target": "nose-septumangle-decr", "value": 0.18},
        # Calm, flat-topped square-ish eyes + higher calm brows (EyeToBrow ~0.24)
        {"target": "l-eye-scale-incr", "value": 0.16},
        {"target": "r-eye-scale-incr", "value": 0.16},
        {"target": "l-eye-height1-decr", "value": 0.32},
        {"target": "r-eye-height1-decr", "value": 0.32},
        {"target": "l-eye-height2-decr", "value": 0.39},
        {"target": "r-eye-height2-decr", "value": 0.39},
        {"target": "l-eye-height3-decr", "value": 0.30},
        {"target": "r-eye-height3-decr", "value": 0.30},
        {"target": "l-eye-eyefold-down", "value": 0.32},
        {"target": "r-eye-eyefold-down", "value": 0.32},
        {"target": "l-eye-eyefold-concave", "value": 0.22},
        {"target": "r-eye-eyefold-concave", "value": 0.22},
        {"target": "l-eye-push1-in", "value": 0.04},
        {"target": "r-eye-push1-in", "value": 0.04},
        {"target": "eyebrows-trans-up", "value": 0.34},
        # Leave enough width at rest for a small lift at the corners.
        {"target": "mouth-trans-up", "value": 0.36},
        {"target": "mouth-scale-horiz-incr", "value": 0.54},
        {"target": "mouth-upperlip-height-decr", "value": 0.18},
        {"target": "mouth-upperlip-volume-decr", "value": 0.14},
        {"target": "mouth-lowerlip-height-incr", "value": 0.07},
        {"target": "mouth-lowerlip-volume-incr", "value": 0.06},
        {"target": "mouth-cupidsbow-decr", "value": 0.14},
        {"target": "mouth-laugh-lines-in", "value": 0.12},
        # Keep the helix visible and let the lower rim sit beside the mouth.
        {"target": "l-ear-wing-decr", "value": 0.35},
        {"target": "r-ear-wing-decr", "value": 0.35},
        {"target": "l-ear-flap-incr", "value": 0.28},
        {"target": "r-ear-flap-incr", "value": 0.28},
        {"target": "l-ear-lobe-decr", "value": 0.05},
        {"target": "r-ear-lobe-decr", "value": 0.05},
        {"target": "l-ear-shape-round", "value": 0.30},
        {"target": "r-ear-shape-round", "value": 0.30},
        {"target": "l-ear-scale-incr", "value": 0.14},
        {"target": "r-ear-scale-incr", "value": 0.14},
        {"target": "l-ear-scale-vert-incr", "value": 0.16},
        {"target": "r-ear-scale-vert-incr", "value": 0.16},
        {"target": "l-ear-trans-down", "value": 0.26},
        {"target": "r-ear-trans-down", "value": 0.26},
    ]
    TargetService.bulk_load_targets(bm_obj, likeness)
    TargetService.bake_targets(bm_obj)

    # Re-seat feet on ground exactly at Z=0
    b_idx = bm_obj.vertex_groups["body"].index
    body_z_min = min(v.co.z for v in bm_obj.data.vertices if any(g.group == b_idx and g.weight > 0.5 for g in v.groups))
    bm_obj.location = (0.0, 0.0, -body_z_min)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = bm_obj
    bm_obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Straighten concave mid-neck waist (z=1.52..1.60) into Lincoln's vertical athletic neck cylinder
    for v in bm_obj.data.vertices:
        z = v.co.z
        if 1.495 <= z <= 1.610 and -0.098 < v.co.y < 0.055 and abs(v.co.x) > 0.022:
            y_mask = smoothstep(-0.098, -0.062, v.co.y)
            pinch_fill = 0.17 * math.exp(-((z - 1.560) / 0.030) ** 2)
            trap_trim = -0.08 * math.exp(-((z - 1.515) / 0.018) ** 2)
            v.co.x *= 1.0 + (pinch_fill + trap_trim) * y_mask

    # Shape the ear rim without pulling the adjacent temple.
    if "ears" in bm_obj.vertex_groups:
        ear_vg = bm_obj.vertex_groups["ears"].index
        ear_verts = []
        for v in bm_obj.data.vertices:
            ew = next((g.weight for g in v.groups if g.group == ear_vg), 0.0)
            if ew > 0.05:
                ear_verts.append((v, ew))
        if ear_verts:
            ez0 = min(v.co.z for v, _ in ear_verts)
            ez1 = max(v.co.z for v, _ in ear_verts)
            ez_span = max(1e-5, ez1 - ez0)
            for v, ew in ear_verts:
                tz = clamp((v.co.z - ez0) / ez_span, 0.0, 1.0)
                out_t = smoothstep(0.072, 0.092, abs(v.co.x)) * ew
                top_tuck = -0.002 * (max(0.0, (tz - 0.44) / 0.56) ** 1.35)
                low_mid_bow = 0.0012 * math.sin(clamp((tz - 0.12) / 0.44, 0.0, 1.0) * math.pi)
                lobe_round = -0.0022 * (max(0.0, (0.16 - tz) / 0.16) ** 1.4)
                sgn = 1.0 if v.co.x >= 0.0 else -1.0
                v.co.x += (top_tuck + low_mid_bow + lobe_round) * out_t * sgn
            # Log verified 6-bin ear silhouette from lobe (0) to top helix (5)
            bins = []
            for bi in range(6):
                bz0, bz1 = ez0 + bi * ez_span / 6.0, ez0 + (bi + 1) * ez_span / 6.0
                bxs = [abs(v.co.x) for v, _ in ear_verts if bz0 <= v.co.z <= bz1]
                bins.append(f"{max(bxs):.4f}" if bxs else "-")
            print(f"Ear silhouette max_|x| (lobe->top, z={ez0:.3f}..{ez1:.3f}): {bins}")

    # 3. Add 53-bone game_engine humanoid rig
    rig = HumanService.add_builtin_rig(bm_obj, "game_engine", import_weights=True)
    rig.name = "Lincoln_Rig"
    rig.data.name = "Lincoln_Armature"

    # 4. Attach eyes, eyebrows, eyelashes, teeth, tongue, hair
    def add_part(sub: str, frag: str, clean_name: str) -> bpy.types.Object:
        p = AssetService.find_asset_absolute_path(frag, sub)
        obj = HumanService.add_mhclo_asset(p, bm_obj, asset_type=sub, subdiv_levels=0, material_type="MAKESKIN")
        obj.name = clean_name
        assign_smooth_shading(obj)
        return obj

    eyes = add_part("eyes", "high-poly/high-poly.mhclo", "Eyes")
    brows = add_part("eyebrows", "eyebrow012/eyebrow012.mhclo", "Eyebrows")
    fit_brows(bm_obj, brows, eyes)
    teeth = add_part("teeth", "teeth_base/teeth_base.mhclo", "Teeth")
    tongue = add_part("tongue", "tongue01/tongue01.mhclo", "Tongue")
    hair_full = add_part("hair", "short02/short02.mhclo", "Hair_Full")

    # Strip ONLY the outer cornea shell polygons (U > 0.84 AND V < 0.25) so BOTH iris/sclera eyeballs stay intact!
    ebm = bmesh.new()
    ebm.from_mesh(eyes.data)
    euv_layer = ebm.loops.layers.uv.active
    cornea_faces = [
        f for f in ebm.faces
        if euv_layer
        and (sum(l[euv_layer].uv.x for l in f.loops) / len(f.loops)) > 0.84
        and (sum(l[euv_layer].uv.y for l in f.loops) / len(f.loops)) < 0.25
    ]
    if cornea_faces:
        bmesh.ops.delete(ebm, geom=cornea_faces, context="FACES")
        loose_ev = [v for v in ebm.verts if len(v.link_faces) == 0]
        if loose_ev:
            bmesh.ops.delete(ebm, geom=loose_ev, context="VERTS")
        ebm.to_mesh(eyes.data)
    ebm.free()
    assign_smooth_shading(eyes)

    # Ensure eyes/brows/teeth/tongue are weighted cleanly to Head
    for head_part in (eyes, brows, teeth, tongue):
        bind_single_bone(head_part, rig, "head")

    # Build orthodontic braces directly on teeth
    braces = build_braces(teeth, rig)

    # 5. Load ARKit expressions and merge into clean Smile, Blink, LookLeft, LookRight shape keys
    FaceService.set_expression(
        bm_obj,
        {
            "eyeBlinkLeft": 1.0,
            "eyeBlinkRight": 1.0,
            "mouthSmileLeft": 0.88,
            "mouthSmileRight": 0.88,
            "cheekSquintLeft": 0.52,
            "cheekSquintRight": 0.52,
            "eyeSquintLeft": 0.25,
            "eyeSquintRight": 0.25,
            "mouthUpperUpLeft": 0.60,
            "mouthUpperUpRight": 0.60,
            "mouthLowerDownLeft": 0.24,
            "mouthLowerDownRight": 0.24,
            "jawOpen": 0.10,
            "eyeLookOutLeft": 1.0,
            "eyeLookInRight": 1.0,
            "eyeLookInLeft": 1.0,
            "eyeLookOutRight": 1.0,
        },
    )

    def combine_shapekey(name: str, weights_map: dict[str, float]):
        kblocks = bm_obj.data.shape_keys.key_blocks
        for kb in kblocks:
            if kb.name != "Basis":
                kb.value = 0.0
        for unit, w in weights_map.items():
            sk_name = TargetService.expression_name_to_shapekey_name(unit)
            if sk_name in kblocks:
                kblocks[sk_name].value = w
        sk = bm_obj.shape_key_add(name=name, from_mix=True)
        sk.value = 0.0

    # Build absolute targets from the same relaxed face so blink and gaze never undo the smile.
    relaxed = {"eyeBlinkLeft": 0.10, "eyeBlinkRight": 0.10, "eyeSquintLeft": 0.09, "eyeSquintRight": 0.09,
               "mouthSmileLeft": 0.40, "mouthSmileRight": 0.40, "cheekSquintLeft": 0.14, "cheekSquintRight": 0.14}
    combine_shapekey("RestFace", relaxed)
    combine_shapekey("Blink", {**relaxed, "eyeBlinkLeft": 1.0, "eyeBlinkRight": 1.0})
    combine_shapekey(
        "Smile",
        {
            "mouthSmileLeft": 0.88,
            "mouthSmileRight": 0.88,
            "cheekSquintLeft": 0.52,
            "cheekSquintRight": 0.52,
            "eyeBlinkLeft": 0.10,
            "eyeBlinkRight": 0.10,
            "eyeSquintLeft": 0.32,
            "eyeSquintRight": 0.32,
            "mouthUpperUpLeft": 0.60,
            "mouthUpperUpRight": 0.60,
            "mouthLowerDownLeft": 0.24,
            "mouthLowerDownRight": 0.24,
            "jawOpen": 0.10,
        },
    )
    combine_shapekey("LookLeft", {**relaxed, "eyeLookOutLeft": 0.7, "eyeLookInRight": 0.7})
    combine_shapekey("LookRight", {**relaxed, "eyeLookInLeft": 0.7, "eyeLookOutRight": 0.7})

    # Bake the same resting expression into Basis and the underlying mesh.
    rest_kb = bm_obj.data.shape_keys.key_blocks["RestFace"]
    basis_kb = bm_obj.data.shape_keys.key_blocks["Basis"]
    for vi in range(len(basis_kb.data)):
        co = rest_kb.data[vi].co.copy()
        basis_kb.data[vi].co = co
        bm_obj.data.vertices[vi].co = co

    # Remove intermediate !ex-* and temporary RestFace shape keys, leaving only Basis, Blink, Smile, LookLeft, LookRight
    for kb in list(bm_obj.data.shape_keys.key_blocks):
        if kb.name not in {"Basis", "Blink", "Smile", "LookLeft", "LookRight"}:
            bm_obj.shape_key_remove(kb)

    # Propagate Blink & Smile deltas to brows, upper lash, teeth, braces
    upper_lash = build_upper_lash(bm_obj, eyes, rig)
    transfer_shape_keys(bm_obj, brows, ["Smile"], max_dist=0.03)
    # Teeth & braces only shift lower arch down on Smile using dynamic arch Z split!
    front_tvs = [v.co.z for v in teeth.data.vertices if v.co.y < -0.13]
    teeth_z_split = 0.5 * (max(front_tvs) + min(front_tvs))
    for dental in (teeth, braces):
        dental.shape_key_add(name="Basis", from_mix=False)
        sk = dental.shape_key_add(name="Smile", from_mix=False)
        split_z = teeth_z_split - 0.0025 if dental is braces else teeth_z_split
        for vi, v in enumerate(dental.data.vertices):
            if v.co.z < split_z:
                sk.data[vi].co = v.co + Vector((0.0, 0.001, -0.0024))

    # 6. Delete MPFB2 HelperGeometry / JointCubes from bm_obj BEFORE cloth & weight transfer
    b_idx = bm_obj.vertex_groups["body"].index
    bm_clean = bmesh.new()
    bm_clean.from_mesh(bm_obj.data)
    bm_clean.verts.ensure_lookup_table()
    helper_del = [
        bm_clean.verts[i]
        for i, v in enumerate(bm_obj.data.vertices)
        if not any(g.group == b_idx and g.weight > 0.5 for g in v.groups)
    ]
    if helper_del:
        bmesh.ops.delete(bm_clean, geom=helper_del, context="VERTS")
    bm_clean.to_mesh(bm_obj.data)
    bm_clean.free()
    assign_smooth_shading(bm_obj)

    # 7. Build cloth-simulated outfits, headwear, tousled short02 hair, and boots
    hoodie_w, hoodie_s = build_hoodie(bm_obj, rig)
    pants_w, pants_s = build_pants(bm_obj, rig)
    beanie, cap = build_headwear(bm_obj, brows, rig)
    hair_full, hair_under = prepare_short02_hair(hair_full, bm_obj, brows, rig)
    boots = build_boots(bm_obj, rig)

    sys.path.insert(0, str(ROOT / "tools"))
    import lincoln_scuba
    lincoln_scuba.build(bm_obj, rig, duplicate_body_subset, transfer_weights_and_bind)

    # 8. Strip covered torso & leg skin polygons on Lincoln_Body so skin never clips through clothes
    bm_skin = bmesh.new()
    bm_skin.from_mesh(bm_obj.data)
    bm_skin.verts.ensure_lookup_table()
    arm_s = rig.data.bones["upperarm_l"].head_local.copy()
    arm_s.x = abs(arm_s.x)
    arm_w = rig.data.bones["hand_l"].head_local.copy()
    arm_w.x = abs(arm_w.x)
    arm_ax = (arm_w - arm_s).normalized()
    arm_l = (arm_w - arm_s).length
    clav_z_skin = rig.data.bones["clavicle_l"].head_local.z
    hidden_skin = []
    for v in bm_skin.verts:
        co = v.co
        in_head_neck = (co.z > clav_z_skin + 0.065) or (co.z > 1.455 and abs(co.x) < 0.082)
        in_hand = False
        if abs(co.x) > 0.35 and co.z < 1.38:
            p_side = Vector((abs(co.x), co.y, co.z))
            along = (p_side - arm_s).dot(arm_ax) / arm_l
            in_hand = along > 0.86
        if not (in_head_neck or in_hand):
            hidden_skin.append(v)
    if hidden_skin:
        bmesh.ops.delete(bm_skin, geom=hidden_skin, context="VERTS")
    bm_skin.to_mesh(bm_obj.data)
    bm_skin.free()
    apply_stylized_skin_normals(bm_obj, rig, eyes, teeth)

    # 9. Assign Materials to skin, eyes, eyebrows, upper lash, short01 hair, teeth, tongue
    mat_skin = make_pbr_material(
        "Mat_Skin",
        albedo_path=TEX_DIR / "skin_albedo.png",
        normal_path=TEX_DIR / "skin_normal.png",
        normal_strength=0.14,
        roughness_path=TEX_DIR / "skin_roughness.png",
    )
    set_single_material(bm_obj, mat_skin)

    mat_eye_iris = make_pbr_material(
        "Mat_Eye_Iris",
        albedo_path=TEX_DIR / "eye_albedo.png",
        roughness_val=0.10,
    )
    set_single_material(eyes, mat_eye_iris)

    mat_brow = make_pbr_material(
        "Mat_Eyebrows",
        albedo_path=TEX_DIR / "eyebrow_albedo.png",
        roughness_val=0.72,
        alpha_clip=True,
        double_sided=True,
    )
    set_single_material(brows, mat_brow)

    mat_hair = make_pbr_material(
        "Mat_Hair",
        albedo_path=TEX_DIR / "hair_albedo.png",
        roughness_val=0.58,
        alpha_clip=True,
        double_sided=True,
    )
    set_single_material(hair_full, mat_hair)
    set_single_material(hair_under, mat_hair)

    mat_teeth = make_pbr_material("Mat_Teeth", albedo_path=TEX_DIR / "teeth_albedo.png", roughness_val=0.22)
    set_single_material(teeth, mat_teeth)

    mat_tongue = make_pbr_material("Mat_Tongue", base_color=(0.64, 0.34, 0.34, 1.0), roughness_val=0.45)
    set_single_material(tongue, mat_tongue)

    # 10. Author 4 starter NLA clips, then reset to neutral rest pose for export
    build_animations(rig, [bm_obj, brows, upper_lash, teeth, braces])

    # Ensure every mesh has a valid UV layer so Godot never warns when importing
    for o in bpy.data.objects:
        if o.type == "MESH" and len(o.data.uv_layers) == 0:
            uv_layer = o.data.uv_layers.new(name="UVMap")
            for loop_uv in uv_layer.data:
                loop_uv.uv = (0.5, 0.5)

    # 11. Pack images, export runtime GLB (all outfits + hats visible), then save editable .blend
    bpy.ops.file.pack_all()

    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=str(GLB_OUT),
        export_format="GLB",
        export_tangents=False,
        export_animations=True,
        export_nla_strips=True,
        export_morph=True,
        export_skins=True,
        export_all_influences=False,
        export_image_format="AUTO",
    )

    # Keep alternate outfits and hats available in the Outliner while showing winter Lincoln + full hair by default
    for hide_name in ("DiveSuit", "DivePack", "DiveDry", "DiveWet", "Beanie_Winter", "Cap_Summer", "Hair_UnderHat", "Hoodie_Summer", "Pants_Summer"):
        if hide_name in bpy.data.objects:
            bpy.data.objects[hide_name].hide_set(True)
            bpy.data.objects[hide_name].hide_render = True
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_OUT), compress=True)

    total_tris = 0
    for o in bpy.data.objects:
        if o.type == "MESH":
            tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
            total_tris += tris
            skeys = [k.name for k in o.data.shape_keys.key_blocks] if o.data.shape_keys else []
            print(f"Mesh {o.name:16s}: {len(o.data.vertices):5d} verts, {tris:5d} tris, keys={skeys}")
    print(f"Total triangles: {total_tris}, Bones: {len(rig.data.bones)}, Size: {GLB_OUT.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
