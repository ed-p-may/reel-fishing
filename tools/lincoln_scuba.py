"""Tailored MPFB2 wetsuit and two equipment configurations for tools/lincoln.py."""

from math import pi
import bmesh
import bpy
from mathutils import Vector


def build(body, rig, subset, transfer):
    sc = bpy.context.scene

    def mat(name, hexstr, rough=0.56, metal=0):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        c = tuple((int(hexstr[j : j + 2], 16) / 255.0) ** 2.2 for j in (0, 2, 4)) + (1,)
        m.diffuse_color = c
        p = m.node_tree.nodes.get("Principled BSDF").inputs
        p["Base Color"].default_value = c
        p["Roughness"].default_value = rough
        p["Metallic"].default_value = metal
        return m

    navy = mat("Ink neoprene", "394e69")
    green = mat("Pine", "638873")
    rubber = mat("Graphite", "303943", 0.44)
    web = mat("Webbing", "414d53", 0.78)
    gold = mat("Marigold enamel", "f8c33e", 0.31, 0.22)
    steel = mat("Stainless", "a2b3ba", 0.28, 0.78)
    slate = mat("Molded fittings", "495766", 0.38, 0.32)

    glass = mat("Sea glass", "578c92", 0.16)
    glass.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.22

    def finish(o, n, m, e=0):
        pieces.append((o, bone))
        o.name = n
        o.data.materials.append(m)
        if e:
            b = o.modifiers.new("Edge radius", "BEVEL")
            b.width = e
            b.segments = 2
            o.modifiers.new("Normals", "WEIGHTED_NORMAL")
        return o

    def box(n, x, y, z, w, d, h, m, e=0.005):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z))
        o = bpy.context.object
        o.dimensions = (w, d, h)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        return finish(o, n, m, e)

    def ball(n, x, y, z, w, d, h, m):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, location=(x, y, z))
        o = bpy.context.object
        o.scale = (w, d, h)
        for f in o.data.polygons:
            f.use_smooth = True
        return finish(o, n, m)

    def drum(n, x, y, z, r, h, m, e=0.003, front=False):
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=r, depth=h, location=(x, y, z))
        o = bpy.context.object
        if front:
            o.rotation_euler.x = pi / 2
        return finish(o, n, m, e)

    def line(n, v, w, m, loop=False):
        c = bpy.data.curves.new(n, "CURVE")
        c.dimensions = "3D"
        c.bevel_depth = w
        c.bevel_resolution = 1
        c.resolution_u = 4
        sp = c.splines.new("BEZIER")
        sp.bezier_points.add(len(v) - 1)
        sp.use_cyclic_u = loop
        for a, p in zip(sp.bezier_points, v):
            a.co = p
            a.handle_left_type = a.handle_right_type = "AUTO"
        o = bpy.data.objects.new(n, c)
        sc.collection.objects.link(o)
        return finish(o, n, m)

    # Cut at the wrist, overlapping the exposed skin. Keep a single deforming surface.
    shoulder = rig.data.bones["upperarm_l"].head_local
    arm = rig.data.bones["hand_l"].head_local - shoulder

    def span(v):
        return (Vector((abs(v.x), v.y, v.z)) - shoulder).dot(arm) / arm.length_squared

    suit = subset(
        body,
        "DiveSuit",
        lambda v: v.z < 1.55 and (v.z < 1.49 or v.y > -0.1) and (abs(v.x) < 0.32 or span(v) < 1.01),
    )
    suit.data.materials.clear()
    for m in (navy, green, rubber, slate):
        suit.data.materials.append(m)
    for v in suit.data.vertices:
        v.co += v.normal * 0.006
    # Slice seams across the original quads so panels have clean borders at any pose.
    mesh = bmesh.new()
    mesh.from_mesh(suit.data)
    for height in (0.16, 0.18, 0.415, 0.57, 1.405, 1.516):
        bmesh.ops.bisect_plane(
            mesh,
            geom=list(mesh.verts) + list(mesh.edges) + list(mesh.faces),
            plane_co=(0, 0, height),
            plane_no=(0, 0, 1),
            dist=0.00001,
        )
    bmesh.ops.bisect_plane(
        mesh,
        geom=list(mesh.verts) + list(mesh.edges) + list(mesh.faces),
        plane_co=(0, 0, 1.532),
        plane_no=(0, 0, 1),
        clear_outer=True,
        dist=0.00001,
    )
    for side in (-1, 1):
        axis = Vector((arm.x * side, arm.y, arm.z))
        origin = Vector((shoulder.x * side, shoulder.y, shoulder.z))
        for fraction in (0.48, 0.82, 0.88):
            region = [f for f in mesh.faces if f.calc_center_median().x * side > 0.2]
            edges = {e for f in region for e in f.edges}
            verts = {v for e in edges for v in e.verts}
            bmesh.ops.bisect_plane(
                mesh,
                geom=[*verts, *edges, *region],
                plane_co=origin + axis * fraction,
                plane_no=axis.normalized(),
                dist=0.00001,
            )
    mesh.to_mesh(suit.data)
    mesh.free()
    suit.data.update()
    for f in suit.data.polygons:
        v = f.center
        sleeve = abs(v.x) > 0.20 and v.z > 1
        if v.z < 0.16 or (0.415 < v.z < 0.57) or v.z > 1.516 or (sleeve and span(v) > 0.88):
            f.material_index = 2
        elif v.z > 1.405 or (sleeve and span(v) < 0.48):
            f.material_index = 1
        elif v.z < 0.18 or (sleeve and span(v) > 0.82):
            f.material_index = 3
        else:
            f.material_index = 0
    transfer(body, suit, rig)
    pieces = []

    def assemble(name):
        # Bake bevels and curves in bind space. Join by visibility state to share material draws.
        bpy.ops.object.select_all(action="DESELECT")
        for obj, _ in pieces:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = pieces[0][0]
        bpy.ops.object.convert(target="MESH")
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        for obj, joint in pieces:
            vg = obj.vertex_groups.new(name=joint)
            vg.add(list(range(len(obj.data.vertices))), 1, "REPLACE")
            if obj.name.startswith("Regulator hose") and joint == "spine_03" and name == "DiveWet":
                head = obj.vertex_groups.new(name="head")
                for v in obj.data.vertices:
                    w = max(0, min(1, (-v.co.y - 0.07) / 0.14))
                    head.add([v.index], w, "REPLACE")
                    vg.add([v.index], 1 - w, "REPLACE")
        bpy.ops.object.join()
        obj = bpy.context.object
        obj.name = name
        obj.parent = rig
        obj.modifiers.new("Armature", "ARMATURE").object = rig
        pieces.clear()

    bone = "neck_01"
    drum("Neck seal", 0, -0.023, 1.534, 0.078, 0.034, rubber, 0.006)
    bone = "spine_03"
    for s in (-1, 1):
        box("Pocket", s * 0.154, 0.025, 1.153, 0.079, 0.18, 0.154, web, 0.032)
        box("Pocket flap", s * 0.16, 0.019, 1.2, 0.078, 0.18, 0.061, rubber, 0.014)
        box("Pull", s * 0.2, -0.013, 1.178, 0.009, 0.032, 0.033, gold, 0.003)
        for j in range(-2, 3):
            line(
                "Shoulder webbing",
                [
                    (s * (x + j * 0.009), y, z)
                    for x, y, z in [
                        (0.138, -0.084, 1.097),
                        (0.121, -0.117, 1.27),
                        (0.104, -0.124, 1.414),
                        (0.109, -0.075, 1.485),
                        (0.111, -0.001, 1.513),
                        (0.106, 0.074, 1.48),
                        (0.094, 0.11, 1.298),
                    ]
                ],
                0.009,
                web,
            )
        box("Adjuster", s * 0.109, -0.14, 1.38, 0.073, 0.022, 0.062, rubber, 0.009)
        box("Trim", s * 0.109, -0.154, 1.38, 0.052, 0.009, 0.028, slate, 0.004)
        line(
            "Ring",
            [
                (s * 0.11 + a, -0.147, 1.319 + b)
                for a, b in [(-0.02, 0.025), (0.02, 0.025), (0.018, -0.004), (0, -0.014), (-0.018, -0.004)]
            ],
            0.0033,
            steel,
            True,
        )
    box("Belt", 0, -0.098, 1.112, 0.317, 0.061, 0.089, rubber, 0.023)
    box("Buckle", 0, -0.132, 1.112, 0.091, 0.025, 0.061, slate, 0.009)
    box("Catch", 0, -0.145, 1.112, 0.052, 0.008, 0.044, rubber, 0.003)
    box("Chest strap", 0, -0.136, 1.383, 0.214, 0.014, 0.031, rubber)
    box("Clip", 0.018, -0.148, 1.383, 0.059, 0.017, 0.046, slate)
    box("Backplate", 0, 0.111, 1.29, 0.297, 0.098, 0.422, web, 0.044)
    drum("Cylinder", 0, 0.219, 1.257, 0.085, 0.524, gold, 0.038)
    for h in [1.125, 1.402]:
        drum("Band", 0, 0.219, h, 0.089, 0.044, rubber)
    drum("Base", 0, 0.219, 1.022, 0.087, 0.064, rubber, 0.009)
    drum("Neck", 0, 0.219, 1.514, 0.035, 0.037, gold)
    drum("Valve", 0, 0.219, 1.547, 0.023, 0.05, steel)
    box("Valve body", 0, 0.219, 1.557, 0.105, 0.034, 0.032, steel)
    box("Knob", 0.062, 0.219, 1.557, 0.041, 0.048, 0.05, rubber, 0.012)

    assemble("DivePack")
    for dry in (True, False):
        bone = "spine_03"
        line(
            "Regulator hose",
            [
                (-0.049, 0.218, 1.556),
                (-0.135, 0.126, 1.546),
                (-0.183, -0.049, 1.508),
                (-0.201, -0.209, 1.478),
                (-0.137, -0.243, 1.523),
                (-0.03, -0.222, 1.606),
            ],
            0.009,
            rubber,
        )
        drum("Second stage", 0, -0.21, 1.603, 0.036, 0.062, rubber, 0.007, True)
        drum("Bezel", 0, -0.244, 1.603, 0.03, 0.01, steel, 0.003, True)
        drum("Cover", 0, -0.25, 1.603, 0.026, 0.008, web, 0.002, True)
        for h in [-1, 0, 1]:
            box("Vent", 0, -0.255, 1.603 + 0.009 * h, 0.032, 0.003, 0.004, slate, 0.001)

        if dry:
            for obj, _ in pieces:
                if obj.type == "CURVE":
                    for p, q in zip(
                        obj.data.splines[0].bezier_points,
                        [
                            (-0.049, 0.218, 1.556),
                            (-0.135, 0.126, 1.546),
                            (-0.183, -0.049, 1.508),
                            (-0.174, -0.154, 1.414),
                            (-0.191, -0.163, 1.289),
                            (-0.14, -0.172, 1.258),
                        ],
                    ):
                        p.co = q
                else:
                    obj.location += Vector((-0.107, 0.034, -0.345))
        else:
            pieces[1:] = [(o, "head") for o, _ in pieces[1:]]
            for s in (-1, 1):
                bone = "foot_l" if s > 0 else "foot_r"
                # Narrow heel, flared blade and underside rails visible from chase view.
                blade = box("Fin", 0.195 * s, -0.23, 0.002, 0.19, 0.58, 0.018, rubber, 0.008)
                for v in blade.data.vertices:
                    if v.co.y > 0:
                        v.co.x *= 0.60
                ball("Foot pocket", 0.195 * s, -0.105, 0.033, 0.057, 0.118, 0.052, web)
                box("Fin tip", 0.195 * s, -0.479, 0.002, 0.19, 0.083, 0.023, gold, 0.007)
                for t in [-1, 1]:
                    line(
                        "Sole rib",
                        [
                            (0.195 * s + t * a, y, -0.008)
                            for a, y in [(0.028, -0.11), (0.036, -0.29), (0.058, -0.46)]
                        ],
                        0.006,
                        slate,
                    )
                    line(
                        "Blade rail",
                        [
                            (0.195 * s + t * a, y, z)
                            for a, y, z in [
                                (0.04, -0.045, 0.046),
                                (0.07, -0.184, 0.033),
                                (0.087, -0.32, 0.016),
                                (0.089, -0.512, 0.011),
                            ]
                        ],
                        0.009,
                        web,
                    )
                    line(
                        "Flute",
                        [
                            (0.195 * s + t * 0.036, -0.176, 0.025),
                            (0.195 * s + t * 0.046, -0.3, 0.013),
                            (0.195 * s + t * 0.054, -0.473, 0.013),
                        ],
                        0.005,
                        slate,
                    )

        bone = "head"
        start = len(pieces)
        for s in [-1, 1]:
            line(
                "Mask strap",
                [
                    (s * 0.069, -0.175, 1.683),
                    (s * 0.086, -0.109, 1.686),
                    (s * 0.084, -0.034, 1.698),
                    (s * 0.055, 0.026, 1.703),
                    (0, 0.042, 1.701),
                ],
                0.011,
                rubber,
            )
            box("Mask buckle", s * 0.081, -0.155, 1.686, 0.025, 0.045, 0.026, slate)
            pts = [
                (s * x, -0.2 + x * 0.33, 1.684 + z)
                for x, z in [
                    (0.006, 0.023),
                    (0.04, 0.032),
                    (0.073, 0.024),
                    (0.074, -0.012),
                    (0.042, -0.028),
                    (0.024, -0.025),
                ]
            ]
            rim = line("Mask", pts, 0.008, rubber, True)
            # Recess a clear lens in the rubber skirt, following the curved frame.
            from mathutils.geometry import interpolate_bezier

            points = rim.data.splines[0].bezier_points
            outline = []
            for i, a in enumerate(points):
                b = points[(i + 1) % len(points)]
                outline.extend(interpolate_bezier(a.co, a.handle_right, b.handle_left, b.co, 5)[:-1])
            if s > 0:
                outline.reverse()
            count = len(outline)
            lens = bpy.data.meshes.new("Face seal")
            lens.from_pydata(
                outline + [(v.x * 0.98, v.y + 0.046, v.z) for v in outline],
                [],
                [(i, (i + 1) % count, (i + 1) % count + count, i + count) for i in range(count)]
                + [tuple(range(count))],
            )
            obj = bpy.data.objects.new("Face seal", lens)
            sc.collection.objects.link(obj)
            finish(obj, "Face seal", rubber)
            lens.materials.append(glass)
            lens.polygons[-1].material_index = 1
            line("Edge", [(x, y - 0.006, z) for x, y, z in pts], 0.002, slate, True)
            line(
                "Glint",
                [(s * 0.053, -0.185, 1.703), (s * 0.063, -0.183, 1.7), (s * 0.066, -0.182, 1.694)],
                0.0012,
                steel,
            )
        ball("Nose pocket", 0, -0.18, 1.661, 0.022, 0.025, 0.032, rubber)
        box("Bridge", 0, -0.194, 1.704, 0.024, 0.017, 0.017, rubber)

        for obj, _ in pieces[start:]:
            obj.location.y += 0.012
            if dry:
                if obj.name.startswith("Mask strap"):
                    for p in obj.data.splines[0].bezier_points:
                        p.co.z += min(0.075, max(0.02, (-p.co.y + 0.075) * 0.35))
                        p.co.y -= 0.017
                else:
                    obj.location.z += 0.077
                    obj.location.y -= 0.022
        assemble("DiveDry" if dry else "DiveWet")
