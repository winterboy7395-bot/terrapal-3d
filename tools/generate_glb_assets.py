#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
TerraPal v3.1 — Sharp Angular / Faceted Low-Poly Binary glTF 2.0 (.glb) Generator
Generates 17 spec-compliant multi-part PBR .glb models with:
  - True per-face flat-shading normals (unshared vertices per triangle)
  - Crisp low-segment faceted geometry (4–6 sided prisms, pyramids, octahedrons, boxes)
  - Ground-origin pivot (y=0)
Zero external dependencies (uses only Python stdlib: json, math, os, struct).
"""
import json
import math
import os
import struct


def hex_to_rgba(hex_str, alpha=1.0):
    h = hex_str.lstrip('#')
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    return [r ** 2.2, g ** 2.2, b ** 2.2, alpha]  # linear sRGB


def _to_flat_shaded(pos, idx):
    """Unshares vertices per triangle and computes exact per-face flat normals."""
    fpos, fnrm, fidx = [], [], []
    out_i = 0
    for t in range(0, len(idx), 3):
        i0, i1, i2 = idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3
        v0 = (pos[i0], pos[i0 + 1], pos[i0 + 2])
        v1 = (pos[i1], pos[i1 + 1], pos[i1 + 2])
        v2 = (pos[i2], pos[i2 + 1], pos[i2 + 2])
        e1 = (v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2])
        e2 = (v2[0] - v0[0], v2[1] - v0[1], v2[2] - v0[2])
        nx = e1[1] * e2[2] - e1[2] * e2[1]
        ny = e1[2] * e2[0] - e1[0] * e2[2]
        nz = e1[0] * e2[1] - e1[1] * e2[0]
        ln = math.sqrt(nx * nx + ny * ny + nz * nz)
        if ln < 1e-8:
            continue
        nx, ny, nz = nx / ln, ny / ln, nz / ln
        fpos.extend(v0); fnrm.extend((nx, ny, nz)); fidx.append(out_i); out_i += 1
        fpos.extend(v1); fnrm.extend((nx, ny, nz)); fidx.append(out_i); out_i += 1
        fpos.extend(v2); fnrm.extend((nx, ny, nz)); fidx.append(out_i); out_i += 1
    return fpos, fnrm, fidx


class MeshBuilder:
    def __init__(self, name):
        self.name = name
        self.primitives = []  # list of (mat_dict, flat_pos, flat_nrm, flat_idx)

    def _push_flat(self, mat, pos, idx):
        fpos, fnrm, fidx = _to_flat_shaded(pos, idx)
        if fidx:
            self.primitives.append((mat, fpos, fnrm, fidx))

    def add_sphere(self, center, radii, mat, seg_u=6, seg_v=4):
        """Sharp faceted low-poly ellipsoid (unshared flat triangles)."""
        cx, cy, cz = center
        rx, ry, rz = radii
        pos, idx = [], []
        for iv in range(seg_v + 1):
            v = math.pi * iv / seg_v
            sv, cv = math.sin(v), math.cos(v)
            for iu in range(seg_u + 1):
                u = 2 * math.pi * iu / seg_u + (math.pi / seg_u if iv % 2 == 1 else 0.0)
                cu, su = math.cos(u), math.sin(u)
                pos.extend([cx + rx * sv * cu, cy + ry * cv, cz + rz * sv * su])
        stride = seg_u + 1
        for iv in range(seg_v):
            for iu in range(seg_u):
                a = iv * stride + iu
                b = a + stride
                idx.extend([a, b, a + 1, a + 1, b, b + 1])
        self._push_flat(mat, pos, idx)

    def add_octa(self, center, radii, mat):
        """Crisp 8-face diamond/octahedron primitive."""
        cx, cy, cz = center
        rx, ry, rz = radii
        verts = [
            (cx, cy + ry, cz),
            (cx + rx, cy, cz),
            (cx, cy, cz + rz),
            (cx - rx, cy, cz),
            (cx, cy, cz - rz),
            (cx, cy - ry, cz),
        ]
        pos = []
        for vx, vy, vz in verts:
            pos.extend([vx, vy, vz])
        idx = [
            0, 2, 1,  0, 3, 2,  0, 4, 3,  0, 1, 4,
            5, 1, 2,  5, 2, 3,  5, 3, 4,  5, 4, 1,
        ]
        self._push_flat(mat, pos, idx)

    def add_cylinder(self, center, r_top, r_bot, height, mat, seg=6):
        """Crisp flat-shaded polygonal prism."""
        cx, cy, cz = center
        hh = height * 0.5
        pos, idx = [], []
        for i in range(seg + 1):
            a = 2 * math.pi * i / seg
            ca, sa = math.cos(a), math.sin(a)
            pos.extend([cx + r_bot * ca, cy - hh, cz + r_bot * sa])
            pos.extend([cx + r_top * ca, cy + hh, cz + r_top * sa])
        for i in range(seg):
            b0, t0 = i * 2, i * 2 + 1
            b1, t1 = (i + 1) * 2, (i + 1) * 2 + 1
            idx.extend([b0, b1, t0, t0, b1, t1])
        bot_c = len(pos) // 3
        pos.extend([cx, cy - hh, cz])
        top_c = len(pos) // 3
        pos.extend([cx, cy + hh, cz])
        for i in range(seg):
            a0 = 2 * math.pi * i / seg
            a1 = 2 * math.pi * (i + 1) / seg
            p0 = len(pos) // 3
            pos.extend([cx + r_bot * math.cos(a0), cy - hh, cz + r_bot * math.sin(a0)])
            pos.extend([cx + r_bot * math.cos(a1), cy - hh, cz + r_bot * math.sin(a1)])
            idx.extend([bot_c, p0 + 1, p0])
            p1 = len(pos) // 3
            pos.extend([cx + r_top * math.cos(a0), cy + hh, cz + r_top * math.sin(a0)])
            pos.extend([cx + r_top * math.cos(a1), cy + hh, cz + r_top * math.sin(a1)])
            idx.extend([top_c, p1, p1 + 1])
        self._push_flat(mat, pos, idx)

    def add_cone(self, center, radius, height, mat, seg=4):
        """Sharp pyramidal cone (4-6 flat sides)."""
        self.add_cylinder(center, 0.005, radius, height, mat, seg=seg)

    def add_box(self, center, size, mat):
        cx, cy, cz = center
        hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
        faces = [
            [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)],
            [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)],
            [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)],
            [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)],
            [(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)],
            [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)],
        ]
        pos, idx = [], []
        for verts in faces:
            base = len(pos) // 3
            for vx, vy, vz in verts:
                pos.extend([cx + vx, cy + vy, cz + vz])
            idx.extend([base, base + 1, base + 2, base, base + 2, base + 3])
        self._push_flat(mat, pos, idx)

    def export_glb(self, out_path):
        bin_buf = bytearray()
        buffer_views = []
        accessors = []
        materials = []
        gltf_prims = []

        def align4():
            pad = (4 - (len(bin_buf) % 4)) % 4
            if pad:
                bin_buf.extend(b'\x00' * pad)

        def push_vec3(floats):
            align4()
            offset = len(bin_buf)
            for f in floats:
                bin_buf.extend(struct.pack('<f', float(f)))
            bv_idx = len(buffer_views)
            buffer_views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(floats) * 4, 'target': 34962})
            xs, ys, zs = floats[0::3], floats[1::3], floats[2::3]
            acc_idx = len(accessors)
            accessors.append({
                'bufferView': bv_idx, 'componentType': 5126, 'count': len(floats) // 3, 'type': 'VEC3',
                'min': [min(xs), min(ys), min(zs)], 'max': [max(xs), max(ys), max(zs)]
            })
            return acc_idx

        def push_idx(indices):
            align4()
            offset = len(bin_buf)
            for i in indices:
                bin_buf.extend(struct.pack('<I', int(i)))
            bv_idx = len(buffer_views)
            buffer_views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(indices) * 4, 'target': 34963})
            acc_idx = len(accessors)
            accessors.append({'bufferView': bv_idx, 'componentType': 5125, 'count': len(indices), 'type': 'SCALAR'})
            return acc_idx

        total_tris = 0
        for mat, pos, nrm, idx in self.primitives:
            m_idx = len(materials)
            mat_def = {
                'name': mat.get('name', f'mat_{m_idx}'),
                'pbrMetallicRoughness': {
                    'baseColorFactor': hex_to_rgba(mat['color'], mat.get('alpha', 1.0)),
                    'metallicFactor': mat.get('metallic', 0.08),
                    'roughnessFactor': mat.get('roughness', 0.58),
                }
            }
            if 'emissive' in mat:
                mat_def['emissiveFactor'] = hex_to_rgba(mat['emissive'])[:3]
            materials.append(mat_def)

            p_acc = push_vec3(pos)
            n_acc = push_vec3(nrm)
            i_acc = push_idx(idx)
            total_tris += len(idx) // 3
            gltf_prims.append({'attributes': {'POSITION': p_acc, 'NORMAL': n_acc}, 'indices': i_acc, 'material': m_idx})

        align4()
        gltf = {
            'asset': {'version': '2.0', 'generator': 'TerraPal v3.1 Angular Faceted GLB Generator'},
            'scene': 0,
            'scenes': [{'nodes': [0]}],
            'nodes': [{'mesh': 0, 'name': self.name}],
            'meshes': [{'name': self.name, 'primitives': gltf_prims}],
            'materials': materials,
            'buffers': [{'byteLength': len(bin_buf)}],
            'bufferViews': buffer_views,
            'accessors': accessors
        }
        json_bytes = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
        j_pad = (4 - (len(json_bytes) % 4)) % 4
        if j_pad:
            json_bytes += b' ' * j_pad

        total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_buf)
        with open(out_path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, total_len))
            f.write(struct.pack('<I4s', len(json_bytes), b'JSON'))
            f.write(json_bytes)
            f.write(struct.pack('<I4s', len(bin_buf), b'BIN\x00'))
            f.write(bin_buf)
        return total_len, len(self.primitives), total_tris


def mat(color, roughness=0.58, metallic=0.08, name='m', emissive=None):
    d = {'color': color, 'roughness': roughness, 'metallic': metallic, 'name': name}
    if emissive:
        d['emissive'] = emissive
    return d


def build_all(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    m_body = mat('#34d399', name='primary')
    m_acc = mat('#059669', name='accent')
    m_bel = mat('#dcfce7', name='belly', roughness=0.72)
    m_eye = mat('#0f172a', roughness=0.18, name='eye')
    m_shine = mat('#ffffff', roughness=0.1, name='shine')
    m_gold = mat('#fde047', roughness=0.32, metallic=0.38, emissive='#78350f', name='gold')

    def eyes(mb, lx, rx, y, z, r=0.11):
        for ex in (lx, rx):
            mb.add_box((ex, y, z), (r * 1.65, r * 1.75, r * 0.9), m_eye)
            mb.add_box((ex + r * 0.35, y + r * 0.35, z + r * 0.45), (r * 0.48, r * 0.48, r * 0.35), m_shine)

    models = []

    # 1. Quadruped
    m = MeshBuilder('archetype_quadruped')
    m.add_box((0, 0.96, 0), (1.18, 0.88, 1.68), m_body)
    m.add_box((0, 0.72, 0.05), (0.86, 0.42, 1.25), m_bel)
    for lx, lz in [(-0.38, 0.56), (0.38, 0.56), (-0.38, -0.56), (0.38, -0.56)]:
        m.add_cylinder((lx, 0.34, lz), 0.16, 0.12, 0.68, m_acc, seg=4)
    m.add_box((0, 1.50, 0.78), (0.98, 0.84, 0.88), m_body)
    m.add_cone((0, 1.38, 1.44), 0.32, 0.56, m_bel, seg=4)
    m.add_cone((-0.32, 2.08, 0.70), 0.19, 0.56, m_acc, seg=4)
    m.add_cone((0.32, 2.08, 0.70), 0.19, 0.56, m_acc, seg=4)
    m.add_octa((0, 1.24, -1.16), (0.26, 0.34, 0.58), m_acc)
    eyes(m, -0.24, 0.24, 1.60, 1.22, 0.11)
    models.append(m)

    # 2. Bipedal
    m = MeshBuilder('archetype_bipedal')
    m.add_cylinder((0, 0.82, 0), 0.52, 0.66, 1.08, m_body, seg=5)
    m.add_box((0, 0.80, 0.36), (0.72, 0.74, 0.34), m_bel)
    m.add_box((-0.28, 0.16, 0.12), (0.34, 0.32, 0.52), m_acc)
    m.add_box((0.28, 0.16, 0.12), (0.34, 0.32, 0.52), m_acc)
    m.add_box((-0.66, 0.94, 0.05), (0.28, 0.56, 0.28), m_body)
    m.add_box((0.66, 0.94, 0.05), (0.28, 0.56, 0.28), m_body)
    m.add_octa((0, 1.68, 0.04), (0.64, 0.58, 0.60), m_body)
    m.add_cone((-0.30, 2.30, 0.02), 0.17, 0.68, m_acc, seg=4)
    m.add_cone((0.30, 2.30, 0.02), 0.17, 0.68, m_acc, seg=4)
    eyes(m, -0.23, 0.23, 1.72, 0.54, 0.11)
    models.append(m)

    # 3. Bear
    m = MeshBuilder('archetype_bear')
    m.add_box((0, 1.00, 0), (1.56, 1.38, 1.24), m_body)
    m.add_box((0, 0.90, 0.52), (1.02, 0.92, 0.38), m_bel)
    m.add_box((-0.44, 0.22, 0.12), (0.48, 0.44, 0.58), m_acc)
    m.add_box((0.44, 0.22, 0.12), (0.48, 0.44, 0.58), m_acc)
    m.add_box((-0.94, 1.06, 0.05), (0.38, 0.72, 0.40), m_body)
    m.add_box((0.94, 1.06, 0.05), (0.38, 0.72, 0.40), m_body)
    m.add_box((0, 1.92, 0.12), (1.04, 0.88, 0.92), m_body)
    m.add_octa((-0.44, 2.42, 0.08), (0.20, 0.22, 0.18), m_acc)
    m.add_octa((0.44, 2.42, 0.08), (0.20, 0.22, 0.18), m_acc)
    eyes(m, -0.24, 0.24, 1.98, 0.59, 0.11)
    models.append(m)

    # 4. Avian
    m = MeshBuilder('archetype_avian')
    m.add_octa((0, 1.36, 0), (0.64, 0.76, 0.82), m_body)
    m.add_box((0, 1.26, 0.30), (0.62, 0.62, 0.44), m_bel)
    m.add_octa((0, 2.12, 0.22), (0.50, 0.48, 0.48), m_body)
    m.add_cone((0, 2.04, 0.82), 0.18, 0.52, mat('#fbbf24', name='beak'), seg=4)
    m.add_box((-1.08, 1.50, -0.02), (1.25, 0.14, 0.60), m_acc)
    m.add_box((1.08, 1.50, -0.02), (1.25, 0.14, 0.60), m_acc)
    m.add_box((-1.48, 1.62, -0.14), (0.52, 0.12, 0.38), m_gold)
    m.add_box((1.48, 1.62, -0.14), (0.52, 0.12, 0.38), m_gold)
    m.add_cylinder((-0.22, 0.46, 0), 0.07, 0.06, 0.76, mat('#f59e0b', name='leg'), seg=4)
    m.add_cylinder((0.22, 0.46, 0), 0.07, 0.06, 0.76, mat('#f59e0b', name='leg'), seg=4)
    eyes(m, -0.20, 0.20, 2.18, 0.60, 0.10)
    models.append(m)

    # 5. Serpent
    m = MeshBuilder('archetype_serpent')
    for sx, sy, sz, sr in [(0, 0.55, 0.76, 0.52), (0.30, 0.48, 0.10, 0.46), (-0.26, 0.42, -0.58, 0.38), (0.18, 0.34, -1.16, 0.28)]:
        m.add_octa((sx, sy, sz), (sr * 1.05, sr * 0.92, sr * 1.05), m_body)
    m.add_box((0, 1.24, 0.86), (0.94, 0.74, 1.02), m_body)
    m.add_cone((-0.28, 1.82, 0.72), 0.13, 0.54, m_gold, seg=4)
    m.add_cone((0.28, 1.82, 0.72), 0.13, 0.54, m_gold, seg=4)
    eyes(m, -0.24, 0.24, 1.32, 1.36, 0.11)
    models.append(m)

    # 6. Turtle
    m = MeshBuilder('archetype_turtle')
    m.add_cylinder((0, 0.64, -0.06), 0.78, 1.08, 0.72, m_acc, seg=6)
    m.add_octa((0, 1.34, -0.06), (0.36, 0.56, 0.36), m_gold)
    for lx, lz in [(-0.56, 0.52), (0.56, 0.52), (-0.56, -0.52), (0.56, -0.52)]:
        m.add_box((lx, 0.24, lz), (0.36, 0.48, 0.36), m_body)
    m.add_box((0, 0.68, 1.08), (0.76, 0.62, 0.76), m_body)
    eyes(m, -0.18, 0.18, 0.78, 1.46, 0.10)
    models.append(m)

    # 7. Beetle
    m = MeshBuilder('archetype_beetle')
    m.add_octa((0, 0.70, -0.20), (0.74, 0.56, 0.94), m_body)
    m.add_box((0, 0.72, 0.76), (0.74, 0.62, 0.68), m_acc)
    m.add_cone((-0.24, 1.24, 0.92), 0.08, 0.62, m_gold, seg=4)
    m.add_cone((0.24, 1.24, 0.92), 0.08, 0.62, m_gold, seg=4)
    for lx in (-0.64, 0.64):
        for lz in (-0.36, 0.04, 0.42):
            m.add_box((lx, 0.26, lz), (0.14, 0.52, 0.14), m_acc)
    eyes(m, -0.18, 0.18, 0.80, 1.12, 0.10)
    models.append(m)

    # 8. Aquatic
    m = MeshBuilder('archetype_aquatic')
    m.add_octa((0, 1.06, 0), (0.60, 0.64, 1.02), m_body)
    m.add_box((0, 0.86, 0.14), (0.66, 0.48, 0.88), m_bel)
    m.add_cone((0, 1.76, -0.05), 0.28, 0.76, m_acc, seg=4)
    m.add_cone((0, 1.06, -1.18), 0.36, 0.72, m_acc, seg=4)
    m.add_box((-0.72, 0.96, 0.12), (0.48, 0.10, 0.34), m_acc)
    m.add_box((0.72, 0.96, 0.12), (0.48, 0.10, 0.34), m_acc)
    eyes(m, -0.22, 0.22, 1.18, 0.74, 0.11)
    models.append(m)

    # 9. Spirit
    m = MeshBuilder('archetype_spirit')
    m.add_cone((0, 1.05, 0), 0.74, 1.50, m_body, seg=5)
    m.add_octa((0, 1.82, 0), (0.64, 0.66, 0.64), m_body)
    m.add_octa((1.02, 1.84, 0), (0.18, 0.26, 0.18), m_gold)
    m.add_octa((-1.02, 1.58, 0), (0.16, 0.22, 0.16), m_gold)
    eyes(m, -0.22, 0.22, 1.86, 0.56, 0.12)
    models.append(m)

    # 10. Player
    m = MeshBuilder('player')
    m.add_cylinder((0, 0.85, 0), 0.42, 0.52, 1.10, mat('#0ea5e9', name='tunic'), seg=6)
    m.add_cylinder((0, 1.42, 0), 0.48, 0.48, 0.18, mat('#f59e0b', name='scarf'), seg=6)
    m.add_box((0, 1.84, 0), (0.76, 0.76, 0.76), mat('#fde68a', name='skin'))
    m.add_cylinder((0, 2.22, 0), 0.68, 0.68, 0.09, mat('#ef4444', name='hat_brim'), seg=6)
    m.add_cone((0, 2.48, 0), 0.48, 0.52, mat('#1e293b', name='hat_cap'), seg=4)
    m.add_box((0.68, 1.08, 0.52), (0.12, 0.16, 1.55), mat('#e2e8f0', metallic=0.65, roughness=0.22, emissive='#0284c7', name='blade'))
    models.append(m)

    # 11. Pine Tree
    m = MeshBuilder('tree_pine')
    m.add_cylinder((0, 1.6, 0), 0.40, 0.58, 3.2, mat('#6b3e1b', roughness=0.92, name='trunk'), seg=5)
    m.add_cone((0, 3.6, 0), 2.40, 3.4, mat('#15803d', roughness=0.80, name='leaf1'), seg=5)
    m.add_cone((0, 5.1, 0), 1.88, 2.9, mat('#22c55e', roughness=0.76, name='leaf2'), seg=5)
    m.add_cone((0, 6.45, 0), 1.28, 2.25, mat('#4ade80', roughness=0.72, name='leaf3'), seg=5)
    models.append(m)

    # 12. Boulder
    m = MeshBuilder('rock_boulder')
    m.add_octa((0, 0.76, 0), (1.42, 0.96, 1.22), mat('#64748b', roughness=0.88, name='rock'))
    m.add_octa((-0.58, 0.58, 0.48), (0.76, 0.60, 0.68), mat('#94a3b8', roughness=0.84, name='rock_hi'))
    m.add_box((0.62, 0.42, -0.32), (0.88, 0.52, 0.84), mat('#4ade80', roughness=0.84, name='moss'))
    models.append(m)

    # 13. Berry Bush
    m = MeshBuilder('berry_bush')
    m.add_octa((0, 0.72, 0), (1.02, 0.82, 1.02), mat('#16a34a', roughness=0.80, name='bush'))
    m.add_octa((-0.54, 0.56, 0.28), (0.64, 0.58, 0.64), mat('#15803d', roughness=0.82, name='bush2'))
    for bx, by, bz in [(-0.55, 0.94, 0.45), (0.48, 0.98, 0.52), (0.12, 1.32, 0.22), (-0.18, 0.86, -0.68), (0.62, 0.72, -0.40)]:
        m.add_octa((bx, by, bz), (0.20, 0.22, 0.20), mat('#c084fc', roughness=0.32, name='berry'))
    models.append(m)

    # 14. Campfire
    m = MeshBuilder('campfire')
    for i in range(6):
        a = 2 * math.pi * i / 6
        m.add_box((math.cos(a) * 0.92, 0.18, math.sin(a) * 0.92), (0.42, 0.30, 0.38), mat('#94a3b8', roughness=0.88, name='stone'))
    m.add_box((0, 0.22, 0), (1.35, 0.22, 0.26), mat('#7c2d12', name='log1'))
    m.add_box((0, 0.22, 0), (0.26, 0.22, 1.35), mat('#78350f', name='log2'))
    m.add_cone((0, 0.82, 0), 0.54, 1.24, mat('#f97316', emissive='#ea580c', roughness=0.28, name='flame'), seg=4)
    m.add_cone((0, 0.74, 0), 0.30, 0.80, mat('#fde047', emissive='#f59e0b', roughness=0.18, name='core'), seg=4)
    models.append(m)

    # 15. Workbench
    m = MeshBuilder('workbench')
    m.add_box((0, 0.52, 0), (2.25, 1.0, 1.05), mat('#78350f', roughness=0.86, name='base'))
    m.add_box((0, 1.12, 0), (2.68, 0.24, 1.48), mat('#b45309', roughness=0.76, name='top'))
    m.add_box((-0.66, 1.32, 0.10), (0.68, 0.18, 0.30), mat('#94a3b8', metallic=0.55, roughness=0.32, name='hammer'))
    m.add_box((0.55, 1.30, -0.15), (0.60, 0.12, 0.48), mat('#fde047', roughness=0.52, name='blueprint'))
    models.append(m)

    # 16. Berry Farm
    m = MeshBuilder('berry_farm')
    m.add_box((0, 0.14, 0), (3.1, 0.28, 2.4), mat('#452c1e', roughness=0.95, name='frame'))
    m.add_box((0, 0.32, 0), (2.8, 0.24, 2.1), mat('#6b4423', roughness=0.92, name='soil'))
    for gx in (-0.85, 0, 0.85):
        for gz in (-0.52, 0.52):
            m.add_octa((gx, 0.62, gz), (0.30, 0.30, 0.30), mat('#22c55e', roughness=0.78, name='crop'))
            m.add_octa((gx + 0.10, 0.82, gz), (0.12, 0.14, 0.12), mat('#e879f9', roughness=0.30, name='crop_berry'))
    models.append(m)

    # 17. Rest Tent
    m = MeshBuilder('rest_tent')
    m.add_cone((0, 1.36, 0), 2.20, 2.75, mat('#fef3c7', roughness=0.82, name='tent_body'), seg=4)
    m.add_cone((0, 1.40, 0.22), 1.48, 2.52, mat('#f59e0b', roughness=0.80, name='tent_stripe'), seg=4)
    m.add_box((0, 0.52, 1.15), (0.86, 1.02, 0.26), mat('#7c2d12', roughness=0.9, name='door'))
    models.append(m)

    report = []
    for mb in models:
        out_path = os.path.join(out_dir, f'{mb.name}.glb')
        size, prims, tris = mb.export_glb(out_path)
        report.append((mb.name + '.glb', size, prims, tris))
    return report


def validate_glb(path):
    data = open(path, 'rb').read()
    assert len(data) >= 28, f'Too short: {path}'
    magic, version, length = struct.unpack('<4sII', data[:12])
    assert magic == b'glTF', f'Bad magic in {path}'
    assert version == 2, f'Bad version in {path}'
    assert length == len(data), f'Length mismatch in {path}: {length} vs {len(data)}'
    jlen, jtype = struct.unpack('<I4s', data[12:20])
    assert jtype == b'JSON', f'Bad JSON chunk in {path}'
    gltf = json.loads(data[20:20 + jlen].decode('utf-8'))
    assert gltf['asset']['version'] == '2.0'
    prims = gltf['meshes'][0]['primitives']
    assert len(prims) > 0
    total_nrm = sum(gltf['accessors'][p['attributes']['NORMAL']]['count'] for p in prims)
    total_idx = sum(gltf['accessors'][p['indices']]['count'] for p in prims)
    assert total_nrm == total_idx, f'Expected flat-shaded unshared verts in {path}: nrm={total_nrm} vs idx={total_idx}'
    return len(prims), len(gltf['accessors']), total_idx // 3, total_nrm


if __name__ == '__main__':
    target = os.environ.get('GLB_OUT_DIR', 'artifacts/file_generation/ttl=63d/output/assets/glb')
    res = build_all(target)
    for fname, size, prims, tris in res:
        vp, va, vt, vn = validate_glb(os.path.join(target, fname))
        print(f'GLB_OK {fname:<26} {size:7d} B | prims={vp:2d} tris={vt:4d} flat_normals={vn:4d}')
    print(f'TOTAL_GLB_VALIDATED = {len(res)}')
