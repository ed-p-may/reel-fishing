"""Small shared mesh primitives for the fleet and the underwater finds. Metres, Z up."""

from functools import lru_cache
from math import cos, sin, tau

import bmesh
import bpy
from mathutils import Vector


@lru_cache(None)
def paint(hexcode):
    color = tuple(((v / 255 + 0.055) / 1.055) ** 2.4 for v in bytes.fromhex(hexcode))
    mat = bpy.data.materials.new(hexcode)
    mat.use_nodes = True
    bs = mat.node_tree.nodes.get("Principled BSDF")
    mat.diffuse_color = (*color, 1)
    bs.inputs["Base Color"].default_value = (*color, 1)
    metal = hexcode in ("bccacf", "eebb65", "e2e6db")
    bs.inputs["Metallic"].default_value = 0.46 if metal else 0
    bs.inputs["Roughness"].default_value = (
        0.28 if metal else (0.76 if hexcode in ("53616a", "26333a") else 0.42)
    )
    if hexcode == "497787":
        bs.inputs["Alpha"].default_value = 0.52
    return mat


def group(name):
    global parent
    parent = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(parent)
    return parent


def mesh(name, color, vertices, faces, bevel=0, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if bevel:
        bmesh.ops.bevel(
            bm, geom=list(bm.edges), offset=bevel, segments=3, affect="EDGES", clamp_overlap=True
        )
    bm.to_mesh(data)
    bm.free()
    data.update()
    for face in data.polygons:
        face.use_smooth = smooth
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    data.materials.append(paint(color))
    return obj


def loft(name, c, rings, smooth=False):
    n = len(rings[0])
    faces = [tuple(range(n)), tuple(range((len(rings) - 1) * n, len(rings) * n))]
    for k in range(0, (len(rings) - 1) * n, n):
        for i in range(n):
            a, b = k + i, k + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    return mesh(name, c, [p for row in rings for p in row], faces, smooth=smooth)


def box(c, x, y, z, w, length, h, b=0.009, name="Fitting", angle=0):
    v = [
        (
            x + i * w / 2,
            y + j * length / 2 * cos(angle) - k * h / 2 * sin(angle),
            z + j * length / 2 * sin(angle) + k * h / 2 * cos(angle),
        )
        for k in (-1, 1)
        for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    ]
    return mesh(
        name,
        c,
        v,
        [(0, 1, 2, 3), (4, 5, 6, 7)] + [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)],
        min(b, w * 0.45, length * 0.45, h * 0.45),
    )


def rod(c, a, b, r=0.013, n=10, name="Rail"):
    d = (Vector(b) - Vector(a)).normalized()
    u = d.orthogonal().normalized()
    v = d.cross(u)
    return loft(
        name,
        c,
        [
            [Vector(p) + r * (cos(i * tau / n) * u + sin(i * tau / n) * v) for i in range(n)]
            for p in (a, b)
        ],
        True,
    )


def path(c, points, r=0.012):
    for a, b in zip(points, points[1:]):
        rod(c, a, b, r, 8)


def disc(c, x, y, z, r, h=0.012):
    rod(c, (x, y, z), (x, y, z + h), r, 24, "Cap")


def ball(c, x, y, z, rx, ry, rz, name="Orb", n=10):
    return loft(name, c, [
        [(x + rx * cos(a) * cos(tau * j / n), y + ry * cos(a) * sin(tau * j / n),
          z + rz * sin(a)) for j in range(n)]
        for a in (1.51 * (2 * i / (n // 2) - 1) for i in range(n // 2 + 1))
    ], True)
