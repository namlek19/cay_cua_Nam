"use client";

import React, { useEffect, useRef, useState } from "react";
import { getTreeStageInfo } from "@/lib/treeConfig";
import {
  ISLAND_RADIUS,
  FLOWER_SLOTS_50,
  islandSurfaceY,
} from "@/lib/flowerSlots50";

// =========================================================================
// 1. CAMERA FRAMING & PARTICLE CONFIG FOR THE 10 PEACH TREE MILESTONES
// =========================================================================
const STAGE_VIEW_CONFIG = [
  { camDist: 5.2, camTargetY: 0.45, shadowRadius: 0.35, shadowStrength: 0.14, leafDrop: 1, petalDrop: 0 },
  { camDist: 5.7, camTargetY: 0.68, shadowRadius: 0.65, shadowStrength: 0.18, leafDrop: 2, petalDrop: 0 },
  { camDist: 6.2, camTargetY: 0.94, shadowRadius: 1.0, shadowStrength: 0.24, leafDrop: 3, petalDrop: 0 },
  { camDist: 6.7, camTargetY: 1.18, shadowRadius: 1.35, shadowStrength: 0.28, leafDrop: 4, petalDrop: 2 },
  { camDist: 7.2, camTargetY: 1.4, shadowRadius: 1.7, shadowStrength: 0.32, leafDrop: 4, petalDrop: 9 },
  { camDist: 7.7, camTargetY: 1.62, shadowRadius: 2.05, shadowStrength: 0.36, leafDrop: 4, petalDrop: 16 },
  { camDist: 8.2, camTargetY: 1.84, shadowRadius: 2.4, shadowStrength: 0.4, leafDrop: 4, petalDrop: 24 },
  { camDist: 8.8, camTargetY: 2.04, shadowRadius: 2.7, shadowStrength: 0.43, leafDrop: 5, petalDrop: 34 },
  { camDist: 9.4, camTargetY: 2.24, shadowRadius: 3.05, shadowStrength: 0.46, leafDrop: 5, petalDrop: 44 },
  { camDist: 10.0, camTargetY: 2.42, shadowRadius: 3.4, shadowStrength: 0.5, leafDrop: 6, petalDrop: 54 },
];

// =========================================================================
// 2. MATH & DETERMINISTIC PROCEDURAL HELPERS
// =========================================================================
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(x, min, max) {
  return Math.max(min, Math.min(max, x));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  lerp: (a, b, t) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ],
};

function bezierPoint(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return [
    uuu * p0[0] + 3 * uu * t * p1[0] + 3 * u * tt * p2[0] + ttt * p3[0],
    uuu * p0[1] + 3 * uu * t * p1[1] + 3 * u * tt * p2[1] + ttt * p3[1],
    uuu * p0[2] + 3 * uu * t * p1[2] + 3 * u * tt * p2[2] + ttt * p3[2],
  ];
}

function bezierTangent(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return v3.norm([
    3 * u * u * (p1[0] - p0[0]) +
      6 * u * t * (p2[0] - p1[0]) +
      3 * t * t * (p3[0] - p2[0]),
    3 * u * u * (p1[1] - p0[1]) +
      6 * u * t * (p2[1] - p1[1]) +
      3 * t * t * (p3[1] - p2[1]),
    3 * u * u * (p1[2] - p0[2]) +
      6 * u * t * (p2[2] - p1[2]) +
      3 * t * t * (p3[2] - p2[2]),
  ]);
}

function mat4Perspective(fovyRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovyRad / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function mat4LookAt(eye, center, up) {
  const z = v3.norm(v3.sub(eye, center));
  const x = v3.norm(v3.cross(up, z));
  const y = v3.cross(z, x);
  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -v3.dot(x, eye), -v3.dot(y, eye), -v3.dot(z, eye), 1,
  ]);
}

function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    const ai0 = a[i];
    const ai1 = a[i + 4];
    const ai2 = a[i + 8];
    const ai3 = a[i + 12];
    out[i] = ai0 * b[0] + ai1 * b[1] + ai2 * b[2] + ai3 * b[3];
    out[i + 4] = ai0 * b[4] + ai1 * b[5] + ai2 * b[6] + ai3 * b[7];
    out[i + 8] = ai0 * b[8] + ai1 * b[9] + ai2 * b[10] + ai3 * b[11];
    out[i + 12] = ai0 * b[12] + ai1 * b[13] + ai2 * b[14] + ai3 * b[15];
  }
  return out;
}

function projectToScreen(mvp, x, y, z, widthCss, heightCss) {
  const cx = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12];
  const cy = mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13];
  const cz = mvp[2] * x + mvp[6] * y + mvp[10] * z + mvp[14];
  const cw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
  if (cw <= 0.05) return null;
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  const ndcZ = cz / cw;
  if (ndcZ < -1 || ndcZ > 1) return null;
  return {
    sx: (ndcX * 0.5 + 0.5) * widthCss,
    sy: (0.5 - ndcY * 0.5) * heightCss,
    depth: ndcZ,
    cw,
  };
}

function distSegToSegSq(p1, q1, p2, q2) {
  const d1x = q1[0] - p1[0], d1y = q1[1] - p1[1], d1z = q1[2] - p1[2];
  const d2x = q2[0] - p2[0], d2y = q2[1] - p2[1], d2z = q2[2] - p2[2];
  const rx = p1[0] - p2[0], ry = p1[1] - p2[1], rz = p1[2] - p2[2];
  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;
  let s = 0;
  let t = 0;

  if (a <= 1e-6 && e <= 1e-6) {
    return rx * rx + ry * ry + rz * rz;
  }
  if (a <= 1e-6) {
    t = clamp(f / e, 0, 1);
  } else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e <= 1e-6) {
      s = clamp(-c / a, 0, 1);
    } else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z;
      const denom = a * e - b * b;
      s = denom !== 0 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = clamp((b - c) / a, 0, 1);
      }
    }
  }
  const cx = p1[0] + d1x * s - (p2[0] + d2x * t);
  const cy = p1[1] + d1y * s - (p2[1] + d2y * t);
  const cz = p1[2] + d1z * s - (p2[2] + d2z * t);
  return cx * cx + cy * cy + cz * cz;
}

function isOccludedByTree(eye, px, py, pz, stageNum, treeScale) {
  const rdx = px - eye[0];
  const rdy = py - eye[1];
  const rdz = pz - eye[2];
  const rayStart = [eye[0] + rdx * 0.04, eye[1] + rdy * 0.04, eye[2] + rdz * 0.04];
  const rayEnd = [eye[0] + rdx * 0.96, eye[1] + rdy * 0.96, eye[2] + rdz * 0.96];
  const baseY = islandSurfaceY(0, 0) - 0.02;

  if (stageNum <= 1) {
    const segA = [0, baseY * treeScale, 0];
    const segB = [0.02 * treeScale, (baseY + 0.66) * treeScale, 0.01 * treeScale];
    const r = 0.055 * treeScale;
    return distSegToSegSq(rayStart, rayEnd, segA, segB) < r * r;
  }

  const sNorm = (stageNum - 1) / 9;
  const trunkHeight = 1.05 + Math.pow(sNorm, 0.86) * 2.55;
  const baseRadius = 0.038 + Math.pow(sNorm, 1.25) * 0.24;
  const topRadius = Math.max(0.014, baseRadius * 0.34);
  const leanX = 0.26 + sNorm * 0.38;
  const leanZ = 0.10 + sNorm * 0.16;

  const tP0 = [0, (baseY - 0.03) * treeScale, 0];
  const tP1 = [leanX * 0.9 * treeScale, (baseY + trunkHeight * 0.32) * treeScale, leanZ * 0.8 * treeScale];
  const tP2 = [-leanX * 0.65 * treeScale, (baseY + trunkHeight * 0.68) * treeScale, -leanZ * 0.55 * treeScale];
  const tP3 = [leanX * 0.32 * treeScale, (baseY + trunkHeight) * treeScale, leanZ * 0.25 * treeScale];

  const trunkPts = [
    tP0,
    bezierPoint(tP0, tP1, tP2, tP3, 0.25),
    bezierPoint(tP0, tP1, tP2, tP3, 0.5),
    bezierPoint(tP0, tP1, tP2, tP3, 0.75),
    tP3,
  ];
  for (let k = 0; k < 4; k++) {
    const uMid = (k + 0.5) / 4;
    const flare = uMid < 0.25 && stageNum >= 3 ? baseRadius * 0.35 : 0;
    const rMid = (lerp(baseRadius, topRadius, Math.pow(uMid, 0.85)) + flare) * treeScale + 0.075;
    if (distSegToSegSq(rayStart, rayEnd, trunkPts[k], trunkPts[k + 1]) < rMid * rMid) {
      return true;
    }
  }

  if (stageNum >= 4) {
    const cx = leanX * 0.2 * treeScale;
    const cy = (baseY + trunkHeight * 0.96) * treeScale;
    const cz = leanZ * 0.14 * treeScale;
    const rx = (0.52 + sNorm * 1.38) * treeScale;
    const ry = (0.42 + sNorm * 0.92) * treeScale;
    const ex = (eye[0] - cx) / rx;
    const ey = (eye[1] - cy) / ry;
    const ez = (eye[2] - cz) / rx;
    const dx = rdx / rx;
    const dy = rdy / ry;
    const dz = rdz / rx;
    const A = dx * dx + dy * dy + dz * dz;
    if (A > 1e-6) {
      const B = ex * dx + ey * dy + ez * dz;
      const C = ex * ex + ey * ey + ez * ez - 1;
      const disc = B * B - A * C;
      if (disc >= 0) {
        const sq = Math.sqrt(disc);
        const t0 = (-B - sq) / A;
        const t1 = (-B + sq) / A;
        if (t1 > 0.05 && t0 < 0.95) {
          return true;
        }
      }
    }
  }
  return false;
}

// =========================================================================
// 3. CHUNKED 16-BIT MESH BUILDER (UNIVERSAL WEBGL COMPATIBILITY)
// =========================================================================
class ChunkedMeshBuilder {
  constructor() {
    this.chunks = [];
    this._newChunk();
  }
  _newChunk() {
    this.current = { verts: [], indices: [], vCount: 0 };
    this.chunks.push(this.current);
  }
  ensureCapacity(vertexCount) {
    if (this.current.vCount + vertexCount > 58000) {
      this._newChunk();
    }
  }
  addVertex(x, y, z, nx, ny, nz, r, g, b, swayWeight) {
    const c = this.current;
    c.verts.push(x, y, z, nx, ny, nz, r, g, b, swayWeight);
    return c.vCount++;
  }
  addTri(i0, i1, i2) {
    this.current.indices.push(i0, i1, i2);
  }
  upload(gl) {
    return this.chunks
      .filter((c) => c.indices.length > 0)
      .map((c) => {
        const vbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array(c.verts),
          gl.STATIC_DRAW
        );

        const ibo = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
        gl.bufferData(
          gl.ELEMENT_ARRAY_BUFFER,
          new Uint16Array(c.indices),
          gl.STATIC_DRAW
        );

        return { vbo, ibo, count: c.indices.length };
      });
  }
}

function disposeChunks(gl, chunks) {
  if (!chunks) return;
  for (let i = 0; i < chunks.length; i++) {
    if (chunks[i].vbo) gl.deleteBuffer(chunks[i].vbo);
    if (chunks[i].ibo) gl.deleteBuffer(chunks[i].ibo);
  }
}

// =========================================================================
// 4. SEAMLESS 3D SPRING LAKE ISLET WORLD (NO FLOATING POT OR BOTTOM BAND)
// =========================================================================
function buildGrassIslandMesh(gl, isLowPower) {
  const mb = new ChunkedMeshBuilder();
  const radialSteps = isLowPower ? 18 : 24;
  const angularSteps = isLowPower ? 52 : 64;
  const maxR = ISLAND_RADIUS;

  const ringIndices = [];
  for (let ri = 0; ri <= radialSteps; ri++) {
    const r = (ri / radialSteps) * maxR;
    const row = [];
    for (let ai = 0; ai <= angularSteps; ai++) {
      const th = (ai / angularSteps) * Math.PI * 2;
      const x = Math.cos(th) * r;
      const z = Math.sin(th) * r;
      const y = islandSurfaceY(r, th);

      const eps = 0.05;
      const dr = 0.04;
      const hR = islandSurfaceY(r + dr, th);
      const hL = islandSurfaceY(Math.max(0, r - dr), th);
      const hT1 = islandSurfaceY(r, th + eps);
      const hT0 = islandSurfaceY(r, th - eps);
      const dHdr = (hR - hL) / (r < dr ? dr : 2 * dr);
      const dHdt = r > 0.05 ? (hT1 - hT0) / (2 * eps * r) : 0;

      const cosT = Math.cos(th);
      const sinT = Math.sin(th);
      const n = v3.norm([
        -(dHdr * cosT - dHdt * sinT),
        1.0,
        -(dHdr * sinT + dHdt * cosT),
      ]);

      const soilBlend = 1.0 - smoothstep(0.25, 1.05, r);
      const shoreBlend = smoothstep(4.65, maxR, r);
      const patch =
        0.5 +
        0.5 * Math.sin(x * 1.9 + z * 1.5) * Math.cos(z * 2.1 - x * 1.1);
      const sunPatch = 0.5 + 0.5 * Math.sin(x * 0.85 - z * 1.05 + 0.7);

      // Fresh, lighter sunlit spring-meadow grass (xanh cốm tươi sáng)
      let colR = lerp(0.34, 0.48, patch) + sunPatch * 0.05;
      let colG = lerp(0.62, 0.76, patch) + sunPatch * 0.04;
      let colB = lerp(0.24, 0.33, patch) + sunPatch * 0.02;

      // Lighter warm loam soil right under the trunk collar
      colR = lerp(colR, 0.46, soilBlend * 0.58);
      colG = lerp(colG, 0.35, soilBlend * 0.58);
      colB = lerp(colB, 0.24, soilBlend * 0.58);

      // Warm golden-sand shore sloping into shallow turquoise water (no gray)
      colR = lerp(colR, 0.76, shoreBlend * 0.82);
      colG = lerp(colG, 0.68, shoreBlend * 0.82);
      colB = lerp(colB, 0.50, shoreBlend * 0.82);

      row.push(mb.addVertex(x, y, z, n[0], n[1], n[2], colR, colG, colB, 0.0));
    }
    ringIndices.push(row);
  }

  for (let ri = 0; ri < radialSteps; ri++) {
    for (let ai = 0; ai < angularSteps; ai++) {
      const a = ringIndices[ri][ai];
      const b = ringIndices[ri + 1][ai];
      const c = ringIndices[ri + 1][ai + 1];
      const d = ringIndices[ri][ai + 1];
      mb.addTri(a, c, b);
      mb.addTri(a, d, c);
    }
  }

  // Smooth natural stones & river pebbles along the shore and root collar
  const rand = mulberry32(9012);
  const stoneSpecs = [
    { a: 0.9, r: 0.92, s: 1.1 },
    { a: 2.3, r: 1.05, s: 0.95 },
    { a: 4.1, r: 0.88, s: 1.05 },
    { a: 0.3, r: 4.78, s: 1.45 },
    { a: 1.85, r: 4.84, s: 1.3 },
    { a: 3.4, r: 4.82, s: 1.6 },
    { a: 5.1, r: 4.9, s: 1.25 },
  ];
  for (let s = 0; s < stoneSpecs.length; s++) {
    const sp = stoneSpecs[s];
    const cx = Math.cos(sp.a) * sp.r;
    const cz = Math.sin(sp.a) * sp.r;
    const cy = islandSurfaceY(sp.r, sp.a) - 0.015;
    const rx = (0.11 + rand() * 0.09) * sp.s;
    const ry = (0.05 + rand() * 0.04) * sp.s;
    const rz = (0.09 + rand() * 0.09) * sp.s;
    const rot = rand() * Math.PI * 2;
    const tone = 0.56 + rand() * 0.14;

    mb.ensureCapacity(64);
    const latS = 4;
    const lonS = 7;
    const stGrid = [];
    for (let i = 0; i <= latS; i++) {
      const v = (i / latS) * Math.PI;
      const row = [];
      for (let j = 0; j <= lonS; j++) {
        const u = (j / lonS) * Math.PI * 2;
        const lx = Math.sin(v) * Math.cos(u) * rx;
        const ly = Math.cos(v) * ry;
        const lz = Math.sin(v) * Math.sin(u) * rz;
        const px = cx + lx * Math.cos(rot) - lz * Math.sin(rot);
        const pz = cz + lx * Math.sin(rot) + lz * Math.cos(rot);
        const py = cy + ly;
        const n = v3.norm([
          (lx * Math.cos(rot) - lz * Math.sin(rot)) / rx,
          ly / ry,
          (lx * Math.sin(rot) + lz * Math.cos(rot)) / rz,
        ]);
        row.push(
          mb.addVertex(px, py, pz, n[0], n[1], n[2], tone * 1.06, tone * 0.96, tone * 0.78, 0.0)
        );
      }
      stGrid.push(row);
    }
    for (let i = 0; i < latS; i++) {
      for (let j = 0; j < lonS; j++) {
        const a = stGrid[i][j];
        const b = stGrid[i + 1][j];
        const c = stGrid[i + 1][j + 1];
        const d = stGrid[i][j + 1];
        mb.addTri(a, c, b);
        mb.addTri(a, d, c);
      }
    }
  }

  return mb.upload(gl);
}

function buildDistantHorizonAndIsletsMesh(gl) {
  const mb = new ChunkedMeshBuilder();

  // 3 True-3D lush green & jade-teal mountain ranges on the 360° horizon (NO gray slabs!)
  const rings = [
    { radius: 27.0, baseH: 1.35, amp1: 1.45, amp2: 0.75, phase: 0.4, colBase: [0.18, 0.45, 0.27], colPeak: [0.42, 0.68, 0.34] },
    { radius: 35.5, baseH: 2.35, amp1: 2.05, amp2: 1.05, phase: 2.0, colBase: [0.17, 0.46, 0.45], colPeak: [0.44, 0.69, 0.50] },
    { radius: 44.5, baseH: 3.50, amp1: 2.65, amp2: 1.25, phase: 3.7, colBase: [0.22, 0.50, 0.64], colPeak: [0.64, 0.77, 0.68] },
  ];
  const segs = 72;

  for (let ri = 0; ri < rings.length; ri++) {
    const rg = rings[ri];
    mb.ensureCapacity((segs + 1) * 3);
    const botRow = [];
    const midRow = [];
    const topRow = [];
    for (let i = 0; i <= segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      const x = Math.cos(th) * rg.radius;
      const z = Math.sin(th) * rg.radius;
      const h =
        rg.baseH +
        rg.amp1 * (0.5 + 0.5 * Math.sin(th * 4.0 + rg.phase)) +
        rg.amp2 * (0.5 + 0.5 * Math.cos(th * 9.0 - rg.phase * 1.7));
      const nx = -Math.cos(th);
      const nz = -Math.sin(th);
      const midC = [
        lerp(rg.colBase[0], rg.colPeak[0], 0.52),
        lerp(rg.colBase[1], rg.colPeak[1], 0.52),
        lerp(rg.colBase[2], rg.colPeak[2], 0.52),
      ];
      botRow.push(mb.addVertex(x, -0.26, z, nx, 0.35, nz, rg.colBase[0], rg.colBase[1], rg.colBase[2], 0.0));
      midRow.push(mb.addVertex(x * 0.97, h * 0.48, z * 0.97, nx, 0.48, nz, midC[0], midC[1], midC[2], 0.0));
      topRow.push(mb.addVertex(x, h, z, nx, 0.60, nz, rg.colPeak[0], rg.colPeak[1], rg.colPeak[2], 0.0));
    }
    for (let i = 0; i < segs; i++) {
      mb.addTri(botRow[i], botRow[i + 1], midRow[i + 1]);
      mb.addTri(botRow[i], midRow[i + 1], midRow[i]);
      mb.addTri(midRow[i], midRow[i + 1], topRow[i + 1]);
      mb.addTri(midRow[i], topRow[i + 1], topRow[i]);
    }
  }

  // 4 Small mossy spring islets floating peacefully in the distant lake
  const islets = [
    { a: 0.85, d: 13.5, rx: 1.5, ry: 0.55, rz: 1.1 },
    { a: 2.45, d: 16.0, rx: 1.9, ry: 0.65, rz: 1.3 },
    { a: 4.05, d: 14.5, rx: 1.4, ry: 0.5, rz: 1.0 },
    { a: 5.35, d: 18.0, rx: 2.2, ry: 0.72, rz: 1.4 },
  ];
  for (let k = 0; k < islets.length; k++) {
    const isl = islets[k];
    const cx = Math.cos(isl.a) * isl.d;
    const cz = Math.sin(isl.a) * isl.d;
    mb.ensureCapacity(64);
    const latS = 4;
    const lonS = 8;
    const grid = [];
    for (let i = 0; i <= latS; i++) {
      const v = (i / latS) * (Math.PI * 0.55);
      const row = [];
      for (let j = 0; j <= lonS; j++) {
        const u = (j / lonS) * Math.PI * 2;
        const lx = Math.sin(v) * Math.cos(u) * isl.rx;
        const ly = Math.cos(v) * isl.ry - 0.18;
        const lz = Math.sin(v) * Math.sin(u) * isl.rz;
        const n = v3.norm([lx / isl.rx, Math.max(0.2, ly + 0.18) / isl.ry, lz / isl.rz]);
        const isTop = v < 0.7;
        const cr = isTop ? 0.36 : 0.64;
        const cg = isTop ? 0.65 : 0.56;
        const cb = isTop ? 0.27 : 0.40;
        row.push(mb.addVertex(cx + lx, ly, cz + lz, n[0], n[1], n[2], cr, cg, cb, 0.0));
      }
      grid.push(row);
    }
    for (let i = 0; i < latS; i++) {
      for (let j = 0; j < lonS; j++) {
        mb.addTri(grid[i][j], grid[i + 1][j + 1], grid[i + 1][j]);
        mb.addTri(grid[i][j], grid[i][j + 1], grid[i + 1][j + 1]);
      }
    }
  }

  return mb.upload(gl);
}

function buildLakeWaterMesh(gl) {
  const mb = new ChunkedMeshBuilder();
  const rings = [4.3, 5.15, 5.85, 7.2, 9.8, 14.0, 20.0, 30.0, 46.0];
  const segs = 64;
  const rows = [];

  for (let ri = 0; ri < rings.length; ri++) {
    const r = rings[ri];
    const row = [];
    for (let ai = 0; ai <= segs; ai++) {
      const th = (ai / segs) * Math.PI * 2;
      const x = Math.cos(th) * r;
      const z = Math.sin(th) * r;
      row.push(mb.addVertex(x, -0.15, z, 0, 1, 0, 0.34, 0.60, 0.76, 0.0));
    }
    rows.push(row);
  }

  for (let ri = 0; ri < rings.length - 1; ri++) {
    for (let ai = 0; ai < segs; ai++) {
      mb.addTri(rows[ri][ai], rows[ri + 1][ai + 1], rows[ri + 1][ai]);
      mb.addTri(rows[ri][ai], rows[ri][ai + 1], rows[ri + 1][ai + 1]);
    }
  }

  return mb.upload(gl);
}

// =========================================================================
// 5. GEOMETRY BUILDERS (SPLINES, DEEPER PEACH BLOSSOMS, SCULPTED TRÀ LƯU LY)
// =========================================================================
function addSplineTube(mb, p0, p1, p2, p3, rStart, rEnd, segs, radialSegs, opts) {
  const flare = (opts && opts.flare) || 0;
  const barkRidge = (opts && opts.barkRidge) || 0;
  const swayBase = (opts && opts.swayBase) || 0;
  const swayTip = (opts && opts.swayTip) || 0.25;
  const colStart = opts && opts.colStart;
  const colEnd = opts && opts.colEnd;

  mb.ensureCapacity((segs + 1) * (radialSegs + 1));

  let prevT = bezierTangent(p0, p1, p2, p3, 0);
  const ref = Math.abs(prevT[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let normal = v3.norm(v3.cross(ref, prevT));
  let binormal = v3.norm(v3.cross(prevT, normal));

  const rings = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pos = bezierPoint(p0, p1, p2, p3, t);
    const tan = bezierTangent(p0, p1, p2, p3, t);

    const axis = v3.cross(prevT, tan);
    const axisLen = v3.len(axis);
    if (axisLen > 1e-4) {
      const rotAxis = v3.scale(axis, 1 / axisLen);
      const angle = Math.asin(clamp(axisLen, -1, 1));
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const rotVec = (vec) => {
        const kDotV = v3.dot(rotAxis, vec);
        const kCrossV = v3.cross(rotAxis, vec);
        return [
          vec[0] * cosA + kCrossV[0] * sinA + rotAxis[0] * kDotV * (1 - cosA),
          vec[1] * cosA + kCrossV[1] * sinA + rotAxis[1] * kDotV * (1 - cosA),
          vec[2] * cosA + kCrossV[2] * sinA + rotAxis[2] * kDotV * (1 - cosA),
        ];
      };
      normal = v3.norm(rotVec(normal));
      binormal = v3.norm(v3.cross(tan, normal));
    }
    prevT = tan;

    const baseRadius =
      lerp(rStart, rEnd, Math.pow(t, 0.85)) + flare * Math.exp(-t * 8.5);
    const swayW = lerp(swayBase, swayTip, t);
    const ring = [];

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const phi = u * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      const furrow =
        barkRidge *
        (Math.sin(phi * 6.0 + t * 5.0) * 0.55 +
          Math.cos(phi * 11.0 - t * 9.0) * 0.45);
      const rootLobe =
        flare > 0.01
          ? Math.sin(phi * 5.0 + 0.4) * flare * 0.45 * Math.exp(-t * 7.5)
          : 0;
      const rad = Math.max(0.004, baseRadius * (1.0 + furrow) + rootLobe);

      const dir = [
        normal[0] * cosP + binormal[0] * sinP,
        normal[1] * cosP + binormal[1] * sinP,
        normal[2] * cosP + binormal[2] * sinP,
      ];
      const vx = pos[0] + dir[0] * rad;
      const vy = pos[1] + dir[1] * rad;
      const vz = pos[2] + dir[2] * rad;

      let colR;
      let colG;
      let colB;
      if (colStart && colEnd) {
        colR = lerp(colStart[0], colEnd[0], t);
        colG = lerp(colStart[1], colEnd[1], t);
        colB = lerp(colStart[2], colEnd[2], t);
      } else {
        const barkShade = 0.85 + 0.15 * Math.sin(phi * 6.0 + t * 5.0);
        const ageMix = clamp(rStart / 0.28, 0, 1);
        colR = lerp(0.32, 0.24, ageMix) * barkShade;
        colG = lerp(0.24, 0.15, ageMix) * barkShade;
        colB = lerp(0.20, 0.14, ageMix) * barkShade;
      }

      ring.push(
        mb.addVertex(vx, vy, vz, dir[0], dir[1], dir[2], colR, colG, colB, swayW)
      );
    }
    rings.push(ring);
  }

  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = rings[i][j];
      const b = rings[i + 1][j];
      const c = rings[i + 1][j + 1];
      const d = rings[i][j + 1];
      mb.addTri(a, b, c);
      mb.addTri(a, c, d);
    }
  }

  const tipPos = p3;
  const tipIdx = mb.addVertex(
    tipPos[0],
    tipPos[1],
    tipPos[2],
    prevT[0],
    prevT[1],
    prevT[2],
    colEnd ? colEnd[0] : 0.26,
    colEnd ? colEnd[1] : 0.17,
    colEnd ? colEnd[2] : 0.16,
    swayTip
  );
  const lastRing = rings[segs];
  for (let j = 0; j < radialSegs; j++) {
    mb.addTri(lastRing[j], tipIdx, lastRing[j + 1]);
  }
}

function makeBasis(dir) {
  const up = v3.norm(dir);
  const ref = Math.abs(up[1]) > 0.88 ? [1, 0, 0] : [0, 1, 0];
  const right = v3.norm(v3.cross(ref, up));
  const fwd = v3.cross(up, right);
  return { up, right, fwd };
}

function addEllipsoid(mb, center, rx, ry, rz, latS, lonS, colBase, colTop, swayW) {
  mb.ensureCapacity((latS + 1) * (lonS + 1));
  const grid = [];
  for (let i = 0; i <= latS; i++) {
    const phi = (i / latS) * Math.PI;
    const row = [];
    for (let j = 0; j <= lonS; j++) {
      const th = (j / lonS) * Math.PI * 2;
      const lx = Math.sin(phi) * Math.cos(th) * rx;
      const ly = Math.cos(phi) * ry;
      const lz = Math.sin(phi) * Math.sin(th) * rz;
      const n = v3.norm([lx / rx, ly / ry, lz / rz]);
      const tCol = clamp(Math.cos(phi) * 0.5 + 0.5, 0, 1);
      const cr = lerp(colBase[0], colTop[0], tCol);
      const cg = lerp(colBase[1], colTop[1], tCol);
      const cb = lerp(colBase[2], colTop[2], tCol);
      row.push(
        mb.addVertex(center[0] + lx, center[1] + ly, center[2] + lz, n[0], n[1], n[2], cr, cg, cb, swayW)
      );
    }
    grid.push(row);
  }
  for (let i = 0; i < latS; i++) {
    for (let j = 0; j < lonS; j++) {
      const a = grid[i][j];
      const b = grid[i + 1][j];
      const c = grid[i + 1][j + 1];
      const d = grid[i][j + 1];
      mb.addTri(a, c, b);
      mb.addTri(a, d, c);
    }
  }
}

function addCurvedSurface(mb, cols, rows, swayW, evalFn) {
  mb.ensureCapacity((cols + 1) * (rows + 1));
  const pts = [];
  const colors = [];

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const pRow = [];
    const cRow = [];
    for (let c = 0; c <= cols; c++) {
      const u = (c / cols) * 2 - 1;
      const res = evalFn(u, v);
      pRow.push(res.pos);
      cRow.push(res.col);
    }
    pts.push(pRow);
    colors.push(cRow);
  }

  const gridIdx = [];
  for (let r = 0; r <= rows; r++) {
    const idxRow = [];
    for (let c = 0; c <= cols; c++) {
      const sampleR = Math.max(1, r);
      const pL = pts[sampleR][Math.max(0, c - 1)];
      const pR = pts[sampleR][Math.min(cols, c + 1)];
      const pD = pts[Math.max(0, r - 1)][c];
      const pU = pts[Math.min(rows, r + 1)][c];
      const dU = v3.sub(pR, pL);
      const dV = v3.sub(pU, pD);
      let n = v3.cross(dV, dU);
      if (v3.len(n) < 1e-6) n = [0, 1, 0];
      else n = v3.norm(n);

      const col = colors[r][c];
      const p = pts[r][c];
      idxRow.push(mb.addVertex(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], swayW));
    }
    gridIdx.push(idxRow);
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = gridIdx[r][c];
      const b = gridIdx[r + 1][c];
      const cc = gridIdx[r + 1][c + 1];
      const d = gridIdx[r][c + 1];
      mb.addTri(a, b, cc);
      mb.addTri(a, cc, d);
    }
  }
}

// Deeper, richer Peach Blossom colors (Đào Bích + Đào Hồng + Đào Phai)
function addPeachBlossom(mb, pos, dir, clusterCenter, scale, shadeSeed, swayW) {
  mb.ensureCapacity(24);
  const { up, right, fwd } = makeBasis(dir);
  const diff = v3.sub(pos, clusterCenter);
  const clusterNorm = v3.len(diff) > 1e-4 ? v3.norm(diff) : up;

  const isDeep = shadeSeed > 0.60;
  const isPale = shadeSeed < 0.22;

  const throatCol = isDeep ? [0.64, 0.14, 0.32] : [0.74, 0.20, 0.39];
  const midCol = isDeep
    ? [0.88, 0.30, 0.50]
    : isPale
      ? [0.97, 0.64, 0.76]
      : [0.93, 0.44, 0.62];
  const tipCol = isDeep
    ? [0.97, 0.58, 0.73]
    : isPale
      ? [1.0, 0.82, 0.89]
      : [0.99, 0.70, 0.81];

  const blendNorm = (geoN) => v3.norm(v3.lerp(geoN, clusterNorm, 0.6));
  const rotOffset = shadeSeed * Math.PI * 2;

  for (let p = 0; p < 5; p++) {
    const ang = rotOffset + (p / 5) * Math.PI * 2;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);

    const rad = [
      right[0] * ca + fwd[0] * sa,
      right[1] * ca + fwd[1] * sa,
      right[2] * ca + fwd[2] * sa,
    ];
    const side = [
      -right[0] * sa + fwd[0] * ca,
      -right[1] * sa + fwd[1] * ca,
      -right[2] * sa + fwd[2] * ca,
    ];

    const geoN = v3.norm(v3.lerp(up, rad, 0.35));
    const n0 = blendNorm(up);
    const nOuter = blendNorm(geoN);

    const pBase = v3.add(pos, v3.scale(rad, 0.14 * scale));
    const pLeft = v3.add(
      pos,
      v3.add(
        v3.scale(rad, 0.62 * scale),
        v3.add(v3.scale(side, -0.42 * scale), v3.scale(up, 0.24 * scale))
      )
    );
    const pRight = v3.add(
      pos,
      v3.add(
        v3.scale(rad, 0.62 * scale),
        v3.add(v3.scale(side, 0.42 * scale), v3.scale(up, 0.24 * scale))
      )
    );
    const pTip = v3.add(
      pos,
      v3.add(v3.scale(rad, 1.0 * scale), v3.scale(up, 0.36 * scale))
    );

    const vBase = mb.addVertex(
      pBase[0], pBase[1], pBase[2], n0[0], n0[1], n0[2],
      throatCol[0], throatCol[1], throatCol[2], swayW
    );
    const vLeft = mb.addVertex(
      pLeft[0], pLeft[1], pLeft[2], nOuter[0], nOuter[1], nOuter[2],
      midCol[0], midCol[1], midCol[2], swayW
    );
    const vRight = mb.addVertex(
      pRight[0], pRight[1], pRight[2], nOuter[0], nOuter[1], nOuter[2],
      midCol[0], midCol[1], midCol[2], swayW
    );
    const vTip = mb.addVertex(
      pTip[0], pTip[1], pTip[2], nOuter[0], nOuter[1], nOuter[2],
      tipCol[0], tipCol[1], tipCol[2], swayW
    );

    mb.addTri(vBase, vLeft, vRight);
    mb.addTri(vLeft, vTip, vRight);
  }

  const nC = blendNorm(up);
  const sTop = v3.add(pos, v3.scale(up, 0.22 * scale));
  const s0 = v3.add(pos, v3.add(v3.scale(right, 0.14 * scale), v3.scale(up, 0.08 * scale)));
  const s1 = v3.add(pos, v3.add(v3.scale(fwd, 0.14 * scale), v3.scale(up, 0.08 * scale)));
  const s2 = v3.add(pos, v3.add(v3.scale(right, -0.14 * scale), v3.scale(up, 0.08 * scale)));

  const iTop = mb.addVertex(sTop[0], sTop[1], sTop[2], nC[0], nC[1], nC[2], 0.99, 0.80, 0.24, swayW);
  const i0 = mb.addVertex(s0[0], s0[1], s0[2], nC[0], nC[1], nC[2], 0.94, 0.56, 0.12, swayW);
  const i1 = mb.addVertex(s1[0], s1[1], s1[2], nC[0], nC[1], nC[2], 0.94, 0.56, 0.12, swayW);
  const i2 = mb.addVertex(s2[0], s2[1], s2[2], nC[0], nC[1], nC[2], 0.94, 0.56, 0.12, swayW);
  mb.addTri(i0, i1, iTop);
  mb.addTri(i1, i2, iTop);
  mb.addTri(i2, i0, iTop);
}

// Deeper Emerald-Jade Leaves
function addPeachLeaf(mb, pos, dir, length, width, shadeSeed, swayW) {
  mb.ensureCapacity(6);
  const { up, right, fwd } = makeBasis(dir);
  const tilt = v3.norm(v3.lerp(up, right, 0.55));
  const side = v3.norm(fwd);

  const nMid = v3.norm(v3.cross(side, tilt));
  const p0 = pos;
  const pMid = v3.add(pos, v3.add(v3.scale(tilt, length * 0.45), v3.scale(up, length * 0.12)));
  const pL = v3.add(pMid, v3.scale(side, -width * 0.5));
  const pR = v3.add(pMid, v3.scale(side, width * 0.5));
  const pTip = v3.add(pos, v3.add(v3.scale(tilt, length), v3.scale(up, -length * 0.08)));

  const fresh = shadeSeed > 0.45;
  const baseC = fresh ? [0.07, 0.27, 0.10] : [0.05, 0.21, 0.08];
  const midC = fresh ? [0.12, 0.39, 0.15] : [0.09, 0.31, 0.12];
  const tipC = fresh ? [0.20, 0.50, 0.20] : [0.15, 0.41, 0.16];

  const v0 = mb.addVertex(p0[0], p0[1], p0[2], nMid[0], nMid[1], nMid[2], baseC[0], baseC[1], baseC[2], swayW);
  const vM = mb.addVertex(pMid[0], pMid[1], pMid[2], nMid[0], nMid[1], nMid[2], midC[0], midC[1], midC[2], swayW);
  const vL = mb.addVertex(pL[0], pL[1], pL[2], nMid[0], nMid[1], nMid[2], midC[0], midC[1], midC[2], swayW);
  const vR = mb.addVertex(pR[0], pR[1], pR[2], nMid[0], nMid[1], nMid[2], midC[0], midC[1], midC[2], swayW);
  const vT = mb.addVertex(pTip[0], pTip[1], pTip[2], nMid[0], nMid[1], nMid[2], tipC[0], tipC[1], tipC[2], swayW);

  mb.addTri(v0, vL, vM);
  mb.addTri(v0, vM, vR);
  mb.addTri(vL, vT, vM);
  mb.addTri(vM, vT, vR);
}

function addPeachBud(mb, pos, dir, size, swayW) {
  mb.ensureCapacity(6);
  const { up, right, fwd } = makeBasis(dir);
  const pBase = pos;
  const pTip = v3.add(pos, v3.scale(up, size * 1.45));
  const mid = v3.add(pos, v3.scale(up, size * 0.55));
  const r = size * 0.52;

  const c0 = v3.add(mid, v3.scale(right, r));
  const c1 = v3.add(mid, v3.scale(fwd, r));
  const c2 = v3.add(mid, v3.scale(right, -r));
  const c3 = v3.add(mid, v3.scale(fwd, -r));

  const iBase = mb.addVertex(pBase[0], pBase[1], pBase[2], -up[0], -up[1], -up[2], 0.20, 0.40, 0.16, swayW);
  const iTip = mb.addVertex(pTip[0], pTip[1], pTip[2], up[0], up[1], up[2], 0.90, 0.30, 0.50, swayW);
  const i0 = mb.addVertex(c0[0], c0[1], c0[2], right[0], right[1], right[2], 0.78, 0.18, 0.38, swayW);
  const i1 = mb.addVertex(c1[0], c1[1], c1[2], fwd[0], fwd[1], fwd[2], 0.80, 0.20, 0.40, swayW);
  const i2 = mb.addVertex(c2[0], c2[1], c2[2], -right[0], -right[1], -right[2], 0.76, 0.17, 0.36, swayW);
  const i3 = mb.addVertex(c3[0], c3[1], c3[2], -fwd[0], -fwd[1], -fwd[2], 0.80, 0.20, 0.40, swayW);

  mb.addTri(iBase, i1, i0);
  mb.addTri(i0, i1, iTip);
  mb.addTri(iBase, i2, i1);
  mb.addTri(i1, i2, iTip);
  mb.addTri(iBase, i3, i2);
  mb.addTri(i2, i3, iTip);
  mb.addTri(iBase, i0, i3);
  mb.addTri(i3, i0, iTip);
}

// Sculpted 3-Tier Hoa Trà Lưu Ly (Xanh Lam Đậm -> Ngọc -> Trắng Sứ, nhụy Vàng Ánh Kim)
function addCamelliaVisitorFlower(mb, x, y, z, scale, rotSeed, isMine, isLowPower) {
  const swayW = 0.30;
  const tiltVec = [Math.cos(rotSeed) * 0.14, 1.0, Math.sin(rotSeed) * 0.14];
  const stemH = 0.38 * scale;

  const p0 = [x, y - 0.02, z];
  const p1 = [x + Math.cos(rotSeed) * 0.025 * scale, y + stemH * 0.35, z + Math.sin(rotSeed) * 0.025 * scale];
  const p2 = [x - Math.cos(rotSeed) * 0.01 * scale, y + stemH * 0.7, z - Math.sin(rotSeed) * 0.01 * scale];
  const p3 = [x + Math.cos(rotSeed) * 0.03 * scale, y + stemH, z + Math.sin(rotSeed) * 0.03 * scale];

  addSplineTube(mb, p0, p1, p2, p3, 0.022 * scale, 0.013 * scale, 4, 5, {
    colStart: [0.08, 0.26, 0.10],
    colEnd: [0.14, 0.38, 0.15],
    swayBase: 0.0,
    swayTip: swayW,
  });

  // Two deep-emerald curved leaves
  addPeachLeaf(mb, [x, y + stemH * 0.30, z], [Math.cos(rotSeed), 0.38, Math.sin(rotSeed)], 0.27 * scale, 0.12 * scale, 0.2, swayW * 0.45);
  addPeachLeaf(mb, [x, y + stemH * 0.44, z], [-Math.cos(rotSeed + 0.4), 0.42, -Math.sin(rotSeed + 0.4)], 0.24 * scale, 0.11 * scale, 0.25, swayW * 0.5);

  const { up, right, fwd } = makeBasis(tiltVec);
  const headOrigin = p3;
  const cols = isLowPower ? 3 : 4;
  const rows = isLowPower ? 4 : 5;

  // 5-sepal calyx under flower head
  for (let s = 0; s < 5; s++) {
    const ang = (s / 5) * Math.PI * 2 + 0.3;
    const rad = v3.add(v3.scale(right, Math.cos(ang)), v3.scale(fwd, Math.sin(ang)));
    const side = v3.add(v3.scale(right, -Math.sin(ang)), v3.scale(fwd, Math.cos(ang)));
    addCurvedSurface(mb, 2, 2, swayW, (u, v) => {
      const w = 0.22 * scale * 0.24 * (1 - v * 0.85);
      const reach = 0.22 * scale * 0.65 * v;
      const lift = -0.02 * scale * Math.sin(v * Math.PI * 0.7);
      const pos = v3.add(headOrigin, v3.add(v3.scale(rad, reach), v3.add(v3.scale(side, u * w), v3.scale(up, lift))));
      return { pos, col: v3.lerp([0.09, 0.28, 0.11], [0.18, 0.40, 0.16], v) };
    });
  }

  // 3-tier rounded spoon-cupped Camellia petals (4 + 5 + 6 = 15 petals)
  const tiers = [
    { count: 4, len: 0.17 * scale, maxW: 0.13 * scale, cupH: 0.14 * scale, cupIn: 0.44, rot: rotSeed },
    { count: 5, len: 0.23 * scale, maxW: 0.165 * scale, cupH: 0.11 * scale, cupIn: 0.24, rot: rotSeed + 0.52 },
    { count: 6, len: 0.28 * scale, maxW: 0.185 * scale, cupH: 0.065 * scale, cupIn: 0.08, rot: rotSeed + 0.26 },
  ];

  const baseBlue = isMine ? [0.06, 0.24, 0.74] : [0.08, 0.22, 0.66];
  const midBlue = isMine ? [0.14, 0.44, 0.92] : [0.15, 0.42, 0.88];
  const rimBlue = isMine ? [0.38, 0.70, 0.99] : [0.34, 0.66, 0.96];
  const dewTip = [0.70, 0.89, 1.0];

  for (let t = 0; t < tiers.length; t++) {
    const tr = tiers[t];
    for (let i = 0; i < tr.count; i++) {
      const ang = tr.rot + (i / tr.count) * Math.PI * 2;
      const rad = v3.add(v3.scale(right, Math.cos(ang)), v3.scale(fwd, Math.sin(ang)));
      const side = v3.add(v3.scale(right, -Math.sin(ang)), v3.scale(fwd, Math.cos(ang)));
      addCurvedSurface(mb, cols, rows, swayW, (u, v) => {
        const shape = Math.sin(Math.pow(v, 0.52) * Math.PI);
        const w = tr.maxW * 0.5 * shape * u;
        const archOut = tr.len * (v - tr.cupIn * 0.22 * v * v);
        const spoonCup = u * u * 0.030 * scale + Math.sin(v * Math.PI) * 0.020 * scale;
        const h = tr.cupH * Math.pow(v, 0.72) + spoonCup + (t === 2 ? -0.022 * scale * v * v : 0);
        const pos = v3.add(headOrigin, v3.add(v3.scale(rad, archOut), v3.add(v3.scale(side, w), v3.scale(up, h))));
        let col = v3.lerp(baseBlue, midBlue, smoothstep(0.0, 0.52, v));
        col = v3.lerp(col, rimBlue, smoothstep(0.48, 0.88, v) * 0.85);
        col = v3.lerp(col, dewTip, smoothstep(0.82, 1.0, v) * 0.42 + u * u * 0.08);
        return { pos, col };
      });
    }
  }

  // Warm golden-amber pollen crown inside
  addEllipsoid(
    mb,
    v3.add(headOrigin, v3.scale(up, 0.03 * scale)),
    0.044 * scale,
    0.032 * scale,
    0.044 * scale,
    3,
    6,
    [0.84, 0.46, 0.02],
    [1.0, 0.80, 0.12],
    swayW
  );
}

function buildVisitorFlowersMesh(gl, currentFlowers, isLowPower) {
  const mb = new ChunkedMeshBuilder();
  const anchors = [];

  for (let i = 0; i < currentFlowers.length; i++) {
    const branch = currentFlowers[i];
    const slot = FLOWER_SLOTS_50[i % FLOWER_SLOTS_50.length];
    const scale = branch.isMineToday ? 1.15 : 1.0;
    addCamelliaVisitorFlower(
      mb,
      slot.x,
      slot.y,
      slot.z,
      scale,
      slot.angle + i * 0.85,
      Boolean(branch.isMineToday),
      isLowPower
    );
    anchors.push({ x: slot.x, y: slot.y + 0.44 * scale, z: slot.z });
  }

  return {
    chunks: mb.upload(gl),
    anchors,
  };
}

// =========================================================================
// 6. 10-STAGE PEACH TREE GENERATOR
// =========================================================================
function buildStageGeometry(gl, stageNum, isLowPower) {
  const barkMB = new ChunkedMeshBuilder();
  const foliageMB = new ChunkedMeshBuilder();
  const rand = mulberry32(20260 + stageNum * 97);

  const sNorm = (stageNum - 1) / 9;
  const baseY = islandSurfaceY(0, 0) - 0.02;

  if (stageNum === 1) {
    const p0 = [0, baseY, 0];
    const p1 = [0.05, baseY + 0.22, 0.02];
    const p2 = [-0.04, baseY + 0.46, -0.02];
    const p3 = [0.02, baseY + 0.66, 0.01];
    addSplineTube(barkMB, p0, p1, p2, p3, 0.032, 0.014, 10, 7, {
      swayBase: 0.0,
      swayTip: 0.28,
    });
    addPeachLeaf(foliageMB, [0.01, baseY + 0.56, 0.0], [0.9, 0.55, 0.25], 0.34, 0.14, 0.7, 0.32);
    addPeachLeaf(foliageMB, [0.01, baseY + 0.56, 0.0], [-0.9, 0.55, -0.2], 0.34, 0.14, 0.65, 0.32);
    addPeachLeaf(foliageMB, p3, [0.25, 0.9, 0.35], 0.20, 0.08, 0.85, 0.35);
    addPeachBud(foliageMB, p3, [0.1, 1.0, 0.05], 0.055, 0.35);

    return {
      barkChunks: barkMB.upload(gl),
      foliageChunks: foliageMB.upload(gl),
    };
  }

  const trunkSegs = isLowPower ? 14 : 18;
  const trunkRadSegs = isLowPower ? 10 : 14;
  const boughRadSegs = isLowPower ? 6 : 8;
  const secRadSegs = isLowPower ? 5 : 6;
  const blossomScaleMul = isLowPower ? 1.12 : 1.0;
  const densityMul = isLowPower ? 0.68 : 1.0;

  const trunkHeight = 1.05 + Math.pow(sNorm, 0.86) * 2.55;
  const baseRadius = 0.038 + Math.pow(sNorm, 1.25) * 0.24;
  const topRadius = Math.max(0.014, baseRadius * 0.34);

  const leanX = 0.26 + sNorm * 0.38;
  const leanZ = 0.10 + sNorm * 0.16;

  const tP0 = [0, baseY - 0.03, 0];
  const tP1 = [leanX * 0.9, baseY + trunkHeight * 0.32, leanZ * 0.8];
  const tP2 = [-leanX * 0.65, baseY + trunkHeight * 0.68, -leanZ * 0.55];
  const tP3 = [leanX * 0.32, baseY + trunkHeight, leanZ * 0.25];

  addSplineTube(barkMB, tP0, tP1, tP2, tP3, baseRadius, topRadius, trunkSegs, trunkRadSegs, {
    flare: stageNum >= 3 ? baseRadius * 0.55 : 0,
    barkRidge: stageNum >= 5 ? 0.055 * smoothstep(4, 10, stageNum) : 0,
    swayBase: 0.0,
    swayTip: 0.14,
  });

  if (stageNum >= 3) {
    const rootCount = Math.min(6, 2 + Math.floor(stageNum / 2));
    for (let rIdx = 0; rIdx < rootCount; rIdx++) {
      const rAng = (rIdx / rootCount) * Math.PI * 2 + 0.35 + (rand() - 0.5) * 0.35;
      const rLen = baseRadius * (2.6 + sNorm * 2.2) + 0.12;
      const dirX = Math.cos(rAng);
      const dirZ = Math.sin(rAng);

      const rp0 = [dirX * baseRadius * 0.45, baseY + 0.05 + sNorm * 0.06, dirZ * baseRadius * 0.45];
      const rp1 = [dirX * rLen * 0.45, islandSurfaceY(rLen * 0.45, rAng) + 0.05, dirZ * rLen * 0.45];
      const rp2 = [dirX * rLen * 0.8, islandSurfaceY(rLen * 0.8, rAng) + 0.015, dirZ * rLen * 0.8];
      const rp3 = [dirX * rLen, islandSurfaceY(rLen, rAng) - 0.02, dirZ * rLen];

      addSplineTube(barkMB, rp0, rp1, rp2, rp3, baseRadius * 0.44, 0.012, 7, 6, {
        barkRidge: 0.04,
        swayBase: 0,
        swayTip: 0,
      });
    }
  }

  const clusterCenters = [];
  const boughCount =
    stageNum === 2
      ? 3
      : stageNum === 3
        ? 4
        : Math.min(8, 3 + Math.floor((stageNum - 1) * 0.65));

  for (let bi = 0; bi < boughCount; bi++) {
    const isTopCrown = bi === boughCount - 1;
    const trunkT = isTopCrown
      ? 0.96
      : lerp(0.44, 0.90, bi / Math.max(1, boughCount - 1.5));
    const attachPos = bezierPoint(tP0, tP1, tP2, tP3, trunkT);
    const attachRad = lerp(baseRadius, topRadius, Math.pow(trunkT, 0.85));

    const azim = isTopCrown ? 0.6 : bi * 2.39996 + (rand() - 0.5) * 0.35;
    const reach =
      (0.48 + sNorm * 1.45) * (isTopCrown ? 0.68 : lerp(1.12, 0.78, trunkT));
    const rise = reach * (isTopCrown ? 0.85 : lerp(0.40, 0.60, trunkT));

    const dx = Math.cos(azim);
    const dz = Math.sin(azim);

    const bP0 = attachPos;
    const bP1 = [attachPos[0] + dx * reach * 0.36, attachPos[1] + rise * 0.48, attachPos[2] + dz * reach * 0.36];
    const bP2 = [
      attachPos[0] + dx * reach * 0.74 - dz * 0.12 * reach,
      attachPos[1] + rise * 0.82 + 0.06,
      attachPos[2] + dz * reach * 0.74 + dx * 0.12 * reach,
    ];
    const bP3 = [attachPos[0] + dx * reach, attachPos[1] + rise, attachPos[2] + dz * reach];

    const bR0 = attachRad * 0.58;
    const bR1 = Math.max(0.011, bR0 * 0.28);

    addSplineTube(barkMB, bP0, bP1, bP2, bP3, bR0, bR1, 9, boughRadSegs, {
      barkRidge: stageNum >= 6 ? 0.03 : 0,
      swayBase: 0.12,
      swayTip: 0.38,
    });

    const secCount = stageNum <= 2 ? 1 : stageNum <= 4 ? 2 : stageNum <= 7 ? 3 : 4;
    for (let si = 0; si < secCount; si++) {
      const st = lerp(0.42, 0.94, si / Math.max(1, secCount - 1));
      const sOrigin = bezierPoint(bP0, bP1, bP2, bP3, st);
      const sRad = lerp(bR0, bR1, st) * 0.64;

      const sAzim = azim + (si % 2 === 0 ? 1 : -1) * (0.55 + rand() * 0.45);
      const sReach = reach * lerp(0.62, 0.44, st);
      const sRise = sReach * (0.28 + rand() * 0.32);

      const sdx = Math.cos(sAzim);
      const sdz = Math.sin(sAzim);

      const sP0 = sOrigin;
      const sP1 = [sOrigin[0] + sdx * sReach * 0.4, sOrigin[1] + sRise * 0.65, sOrigin[2] + sdz * sReach * 0.4];
      const sP2 = [sOrigin[0] + sdx * sReach * 0.75, sOrigin[1] + sRise * 0.9, sOrigin[2] + sdz * sReach * 0.75];
      const sP3 = [sOrigin[0] + sdx * sReach, sOrigin[1] + sRise, sOrigin[2] + sdz * sReach];

      addSplineTube(barkMB, sP0, sP1, sP2, sP3, sRad, 0.008, 6, secRadSegs, {
        swayBase: 0.28,
        swayTip: 0.56,
      });

      if (stageNum >= 5) {
        const twigCount = stageNum >= 8 ? 3 : 2;
        for (let ti = 0; ti < twigCount; ti++) {
          const tt = lerp(0.5, 0.96, ti / Math.max(1, twigCount - 1));
          const tOrig = bezierPoint(sP0, sP1, sP2, sP3, tt);
          const tAz = sAzim + (ti % 2 === 0 ? -0.65 : 0.65) + (rand() - 0.5) * 0.3;
          const tReach = sReach * (0.42 + rand() * 0.2);
          const tRise = tReach * (0.25 + rand() * 0.35);

          const tp1 = [
            tOrig[0] + Math.cos(tAz) * tReach * 0.5,
            tOrig[1] + tRise * 0.6,
            tOrig[2] + Math.sin(tAz) * tReach * 0.5,
          ];
          const tp3 = [
            tOrig[0] + Math.cos(tAz) * tReach,
            tOrig[1] + tRise,
            tOrig[2] + Math.sin(tAz) * tReach,
          ];
          addSplineTube(barkMB, tOrig, tp1, tp1, tp3, sRad * 0.45, 0.005, 4, 4, {
            swayBase: 0.48,
            swayTip: 0.72,
          });
          clusterCenters.push({ pos: tp3, radius: 0.24 + sNorm * 0.22, sway: 0.72 });
        }
      }

      clusterCenters.push({ pos: sP3, radius: 0.22 + sNorm * 0.25, sway: 0.62 });
    }

    clusterCenters.push({ pos: bP3, radius: 0.26 + sNorm * 0.28, sway: 0.52 });
  }

  const blossomsPerCluster = Math.round(
    [0, 0, 0, 0, 2, 11, 18, 24, 30, 38][stageNum - 1] * densityMul
  );
  const budsPerCluster = [0, 0, 0, 4, 5, 3, 2, 1, 1, 1][stageNum - 1];
  const leavesPerCluster = [0, 5, 7, 7, 5, 3, 3, 3, 3, 4][stageNum - 1];

  for (let ci = 0; ci < clusterCenters.length; ci++) {
    const cl = clusterCenters[ci];
    const center = cl.pos;
    const clRad = cl.radius;

    for (let f = 0; f < blossomsPerCluster; f++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const dist = Math.pow(rand(), 0.45) * clRad;

      const dir = [
        Math.sin(phi) * Math.cos(theta),
        Math.abs(Math.cos(phi)) * 0.78 + 0.15,
        Math.sin(phi) * Math.sin(theta),
      ];
      const fPos = [
        center[0] + Math.sin(phi) * Math.cos(theta) * dist,
        center[1] + Math.cos(phi) * dist * 0.65,
        center[2] + Math.sin(phi) * Math.sin(theta) * dist,
      ];
      const blossomSize = (0.088 + rand() * 0.055) * blossomScaleMul;
      addPeachBlossom(foliageMB, fPos, v3.norm(dir), center, blossomSize, rand(), cl.sway);
    }

    for (let bd = 0; bd < budsPerCluster; bd++) {
      const th = rand() * Math.PI * 2;
      const dist = (0.3 + rand() * 0.7) * clRad * 0.85;
      const bPos = [
        center[0] + Math.cos(th) * dist,
        center[1] + (rand() - 0.3) * clRad * 0.55,
        center[2] + Math.sin(th) * dist,
      ];
      const bDir = v3.norm([Math.cos(th), 0.5 + rand() * 0.5, Math.sin(th)]);
      addPeachBud(foliageMB, bPos, bDir, 0.045 + rand() * 0.025, cl.sway);
    }

    for (let lf = 0; lf < leavesPerCluster; lf++) {
      const th = rand() * Math.PI * 2;
      const dist = (0.2 + rand() * 0.8) * clRad * 0.9;
      const lPos = [
        center[0] + Math.cos(th) * dist,
        center[1] + (rand() - 0.3) * clRad * 0.55,
        center[2] + Math.sin(th) * dist,
      ];
      const lDir = v3.norm([Math.cos(th), 0.35 + rand() * 0.5, Math.sin(th)]);
      addPeachLeaf(foliageMB, lPos, lDir, 0.16 + rand() * 0.08, 0.058 + rand() * 0.025, rand(), cl.sway);
    }
  }

  // Fallen pink petals resting on the grassy lawn at Stage >= 6
  if (stageNum >= 6) {
    const fallenCount = Math.floor((stageNum - 5) * 26);
    for (let fp = 0; fp < fallenCount; fp++) {
      const ang = rand() * Math.PI * 2;
      const dist = 0.55 + Math.pow(rand(), 0.75) * 3.1;
      const fx = Math.cos(ang) * dist;
      const fz = Math.sin(ang) * dist;
      const fy = islandSurfaceY(dist, ang) + 0.01;
      const fRot = rand() * Math.PI * 2;
      const sz = 0.048 + rand() * 0.028;

      foliageMB.ensureCapacity(3);
      const c = Math.cos(fRot);
      const s = Math.sin(fRot);
      const v0 = foliageMB.addVertex(fx - c * sz, fy, fz - s * sz, 0, 1, 0, 0.92, 0.38, 0.58, 0);
      const v1 = foliageMB.addVertex(fx + s * sz * 0.7, fy + 0.005, fz - c * sz * 0.7, 0, 1, 0, 0.98, 0.68, 0.80, 0);
      const v2 = foliageMB.addVertex(fx + c * sz, fy, fz + s * sz, 0, 1, 0, 0.88, 0.30, 0.50, 0);
      foliageMB.addTri(v0, v1, v2);
    }
  }

  return {
    barkChunks: barkMB.upload(gl),
    foliageChunks: foliageMB.upload(gl),
  };
}

// =========================================================================
// 7. REACT WEBGL 3D COMPONENT
// =========================================================================
export default function PeachTreeScene3D({
  totalCount = 0,
  currentFlowers = [],
  isWatering = false,
  celebrateBurst = 0,
  autoRotate = true,
  flowerAnchorRefs,
}) {
  const canvasRef = useRef(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  const stateRef = useRef({
    stage: 1,
    microScale: 1.0,
    autoRotate: true,
    flowers: [],
  });

  const engineActionsRef = useRef({
    triggerWater: null,
    triggerCelebrate: null,
    rebuildFlowers: null,
  });

  const stageInfo = getTreeStageInfo(totalCount);

  useEffect(() => {
    stateRef.current.stage = stageInfo.stage;
    stateRef.current.microScale = stageInfo.microScale;
    stateRef.current.autoRotate = autoRotate;
  }, [stageInfo.stage, stageInfo.microScale, autoRotate]);

  useEffect(() => {
    stateRef.current.flowers = currentFlowers;
    if (engineActionsRef.current.rebuildFlowers) {
      engineActionsRef.current.rebuildFlowers(currentFlowers);
    }
  }, [currentFlowers]);

  const prevWateringRef = useRef(false);
  useEffect(() => {
    if (isWatering && !prevWateringRef.current) {
      if (engineActionsRef.current.triggerWater) {
        engineActionsRef.current.triggerWater();
      }
    }
    prevWateringRef.current = isWatering;
  }, [isWatering]);

  useEffect(() => {
    if (celebrateBurst > 0 && engineActionsRef.current.triggerCelebrate) {
      engineActionsRef.current.triggerCelebrate();
    }
  }, [celebrateBurst]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl =
      canvas.getContext("webgl", {
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      }) ||
      canvas.getContext("experimental-webgl", {
        antialias: true,
        alpha: false,
      });

    if (!gl) {
      setWebglUnsupported(true);
      return;
    }

    const isLowPower =
      (typeof navigator !== "undefined" &&
        ((navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
          (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
          /Android|iPhone|iPad|iPod/i.test(navigator.userAgent))) ||
      false;

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function compileShader(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.error("WebGL shader compile error:", gl.getShaderInfoLog(sh));
      }
      return sh;
    }

    function createProgram(vsSrc, fsSrc) {
      const prog = gl.createProgram();
      gl.attachShader(prog, compileShader(gl.VERTEX_SHADER, vsSrc));
      gl.attachShader(prog, compileShader(gl.FRAGMENT_SHADER, fsSrc));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error("WebGL program link error:", gl.getProgramInfoLog(prog));
      }
      return prog;
    }

    // 1. Seamless Atmospheric Spring Sky Shader (NO 2D horizon stripe!)
    const skyProg = createProgram(
      `
      attribute vec2 aPos;
      varying vec2 vUv;
      void main() {
        vUv = aPos * 0.5 + 0.5;
        gl_Position = vec4(aPos, 0.999, 1.0);
      }
      `,
      `
      precision mediump float;
      varying vec2 vUv;
      uniform float uCamAzimuth;
      uniform float uCamElevation;
      uniform float uTime;

      void main() {
        float pitchShift = clamp(uCamElevation * 0.16, -0.06, 0.20);
        vec3 horizon = vec3(0.98, 0.85, 0.70); // Nắng sớm vàng đào ấm áp (không trắng/xám)
        vec3 lowSky  = vec3(0.58, 0.84, 0.95); // Xanh ngọc trời xuân trong trẻo
        vec3 zenith  = vec3(0.24, 0.56, 0.88); // Xanh lam bầu trời cao

        vec3 col = mix(horizon, lowSky, smoothstep(0.04 - pitchShift, 0.42, vUv.y));
        col = mix(col, zenith, smoothstep(0.38, 0.98, vUv.y));

        // Soft sunlit spring sky clouds
        float cloudX = vUv.x + uCamAzimuth * 0.18 + uTime * 0.004;
        float c1 = sin(cloudX * 7.0) * cos(vUv.y * 10.0 - 2.0);
        float c2 = sin(cloudX * 13.0 + 1.4) * sin(vUv.y * 14.0);
        float cloud = smoothstep(0.35, 0.9, c1 * 0.6 + c2 * 0.4) * smoothstep(0.28, 0.72, vUv.y) * (1.0 - smoothstep(0.75, 0.98, vUv.y));
        col = mix(col, vec3(1.0, 0.96, 0.90), cloud * 0.32);

        // Warm morning sun glow rotating around 360°
        float sunX = fract(0.72 - uCamAzimuth * 0.159155);
        float dSun = distance(vUv, vec2(sunX, clamp(0.74 - pitchShift * 0.4, 0.38, 0.88)));
        float sunGlow = pow(max(0.0, 1.0 - dSun * 1.15), 2.2);
        col += vec3(0.18, 0.11, 0.04) * sunGlow;

        gl_FragColor = vec4(col, 1.0);
      }
      `
    );

    const skyVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, skyVBO);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    const skyLoc = {
      aPos: gl.getAttribLocation(skyProg, "aPos"),
      uCamAzimuth: gl.getUniformLocation(skyProg, "uCamAzimuth"),
      uCamElevation: gl.getUniformLocation(skyProg, "uCamElevation"),
      uTime: gl.getUniformLocation(skyProg, "uTime"),
    };

    // 2. Unified World, Lake Water, Tree & Saturated Botanical Foliage Shader
    const sceneProg = createProgram(
      `
      attribute vec3 aPos;
      attribute vec3 aNormal;
      attribute vec3 aColor;
      attribute float aWeight;

      uniform mat4 uMVP;
      uniform float uTime;
      uniform float uTreeScale;
      uniform float uWaterPulse;
      uniform float uSpinBend;
      uniform float uWindGust;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vColor;

      void main() {
        vec3 p = aPos;
        vec3 n = normalize(aNormal);

        float breeze = sin(uTime * 1.45 + p.x * 1.7 + p.z * 1.3 + p.y * 0.8) * 0.042;
        float gust   = cos(uTime * 0.85 + p.x * 0.7 - p.z * 0.9) * 0.022;
        p.x += (breeze + gust) * aWeight;
        p.z += (breeze * 0.65 - gust * 0.5) * aWeight;

        if (aWeight > 0.001) {
          float heightFactor = 0.4 + 0.6 * smoothstep(0.15, 2.8, max(0.0, p.y));
          float twist = uSpinBend * aWeight * heightFactor;
          float ct = cos(twist);
          float st = sin(twist);
          p.xz = vec2(p.x * ct - p.z * st, p.x * st + p.z * ct);
          p.y -= abs(twist) * 0.08 * aWeight;
          n.xz = vec2(n.x * ct - n.z * st, n.x * st + n.z * ct);

          float flutter = sin(uTime * 14.0 + aPos.x * 10.0 + aPos.y * 8.0 + aPos.z * 10.0) * 0.020 * uWindGust * aWeight;
          p.x += flutter;
          p.y += flutter * 0.5;
        }

        if (uTreeScale != 1.0) {
          p *= uTreeScale;
        }
        if (uWaterPulse > 0.001) {
          float squash = sin(uWaterPulse * 3.14159 * 2.0) * 0.035;
          p.y *= 1.0 + squash * smoothstep(0.0, 0.5, max(0.0, p.y));
          p.xz *= 1.0 - squash * 0.35 * smoothstep(0.0, 0.5, max(0.0, p.y));
        }

        vWorldPos = p;
        vNormal = normalize(n);
        vColor = aColor;
        gl_Position = uMVP * vec4(p, 1.0);
      }
      `,
      `
      precision mediump float;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vColor;

      uniform vec3 uCamPos;
      uniform float uFragTime;
      uniform float uIsFoliage;
      uniform float uIsIsland;
      uniform float uIsWater;
      uniform float uShadowRadius;
      uniform float uShadowStrength;
      uniform float uWaterShimmer;

      void main() {
        if (uIsWater > 0.5) {
          float r = length(vWorldPos.xz);
          float theta = atan(vWorldPos.z, vWorldPos.x);
          vec3 V = normalize(uCamPos - vWorldPos);
          vec3 L = normalize(vec3(0.58, 0.76, 0.38));

          // 4-octave directional water wave normals for realistic lake ripples
          float p1 = vWorldPos.x * 2.3 + vWorldPos.z * 1.6 + uFragTime * 1.45;
          float p2 = vWorldPos.x * -1.8 + vWorldPos.z * 2.5 - uFragTime * 1.15;
          float p3 = vWorldPos.x * 4.7 - vWorldPos.z * 3.9 + uFragTime * 2.10;
          float p4 = r * 5.2 - uFragTime * 1.85;
          float dHx = cos(p1) * 0.032 - cos(p2) * 0.026 + cos(p3) * 0.014 + (vWorldPos.x / max(r, 0.1)) * cos(p4) * 0.018;
          float dHz = cos(p1) * 0.022 + cos(p2) * 0.030 - cos(p3) * 0.012 + (vWorldPos.z / max(r, 0.1)) * cos(p4) * 0.018;
          vec3 Nw = normalize(vec3(-dHx, 1.0, -dHz));

          // Depth-based water absorption: warm sandy shallows -> crystal turquoise -> rich sapphire lake
          vec3 sandShelf  = vec3(0.50, 0.78, 0.66);
          vec3 shallowCol = vec3(0.12, 0.64, 0.68);
          vec3 midLakeCol = vec3(0.09, 0.47, 0.68);
          vec3 deepCol    = vec3(0.08, 0.36, 0.58);

          vec3 wCol = mix(sandShelf, shallowCol, smoothstep(4.85, 5.85, r));
          wCol = mix(wCol, midLakeCol, smoothstep(5.8, 11.5, r));
          wCol = mix(wCol, deepCol, smoothstep(11.5, 24.0, r));

          // Sunlit shallow water caustics near the island shore
          float caust = sin(vWorldPos.x * 5.5 + uFragTime * 1.8) * sin(vWorldPos.z * 5.5 - uFragTime * 1.5);
          float shallowMask = 1.0 - smoothstep(5.0, 7.8, r);
          wCol += vec3(0.14, 0.22, 0.18) * max(0.0, caust) * shallowMask * 0.55;

          // Organic breathing shoreline foam rings kissing the sandy shore
          float shoreWave = sin(theta * 3.0 + uFragTime * 0.9) * 0.06;
          float shoreDist = r - (5.16 + shoreWave);
          float ripple = sin(shoreDist * 13.0 - uFragTime * 2.4);
          float shoreMask = (1.0 - smoothstep(0.0, 1.25, max(0.0, shoreDist))) * smoothstep(-0.22, 0.10, shoreDist);
          float edgeFoam = smoothstep(0.16, -0.04, abs(shoreDist)) * 0.45;
          wCol = mix(wCol, vec3(0.95, 0.98, 0.96), clamp(smoothstep(0.42, 0.95, ripple) * shoreMask * 0.48 + edgeFoam, 0.0, 0.68));

          // Schlick Fresnel reflection of azure sky, green hills & warm sun path
          float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(Nw, V), 0.0), 3.6);
          float sunPath = pow(max(dot(normalize(vec2(-V.x, -V.z)), normalize(vec2(L.x, L.z))), 0.0), 4.0);
          vec3 reflCol = mix(vec3(0.28, 0.62, 0.84), vec3(0.96, 0.86, 0.70), sunPath * 0.55);
          wCol = mix(wCol, reflCol, clamp(fresnel * 0.58, 0.0, 0.62));

          // Dual-lobe sunlit water sparkle (glitter + broad sheen)
          vec3 H = normalize(L + V);
          float NdotH = max(dot(Nw, H), 0.0);
          float glitter = pow(NdotH, 110.0) * 0.85 + pow(NdotH, 26.0) * 0.18;
          wCol += vec3(1.0, 0.94, 0.82) * glitter;

          // Subtle warm turquoise-sage horizon blend (NO gray washout!)
          float fog = smoothstep(24.0, 46.0, r);
          wCol = mix(wCol, vec3(0.46, 0.74, 0.76), fog * 0.36);

          gl_FragColor = vec4(clamp(wCol, 0.0, 1.0), 1.0);
          return;
        }

        vec3 N = normalize(vNormal);
        vec3 V = normalize(uCamPos - vWorldPos);

        if (uIsFoliage > 0.5) {
          // Pure, luminous 360° botanical color: zero harsh shadows or dark backfaces at any angle!
          float viewFace = abs(dot(N, V));
          float skyLift = clamp(abs(N.y) * 0.5 + 0.5, 0.0, 1.0);
          float shade = 0.90 + 0.08 * skyLift + 0.07 * viewFace;
          vec3 petalLit = vColor * shade + vColor * (1.0 - viewFace) * 0.05;
          gl_FragColor = vec4(clamp(petalLit, 0.0, 1.0), 1.0);
          return;
        }

        // Camera-assisted soft daylight for trunk, island & hills (bright & even from all 360° angles)
        vec3 Lcam = normalize(V + vec3(0.25, 0.85, 0.20));
        float softDiff = clamp(dot(N, Lcam) * 0.5 + 0.5, 0.0, 1.0);
        float hemi = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 lit = vColor * (0.72 + 0.16 * hemi + 0.18 * softDiff);

        if (uIsIsland > 0.5) {
          float r = length(vWorldPos.xz);
          if (r < 5.5 && vWorldPos.y > -0.05) {
            float d = length(vWorldPos.xz - vec2(0.18, 0.08));
            float sh = 1.0 - (uShadowStrength * 0.72) * (1.0 - smoothstep(0.2, uShadowRadius, d));
            lit *= sh;

            if (uWaterShimmer > 0.001) {
              float ring = sin(r * 12.0 - (1.0 - uWaterShimmer) * 18.0);
              float mask = smoothstep(3.8, 0.3, r) * uWaterShimmer;
              lit += vec3(0.45, 0.72, 0.88) * max(0.0, ring) * mask * 0.25;
            }
          }
          // Warm sunlit sage-turquoise horizon mist (NO gray haze)
          float farFog = smoothstep(24.0, 46.0, r);
          lit = mix(lit, vec3(0.56, 0.78, 0.74), farFog * 0.28);
        }

        if (uIsIsland < 0.5 && uIsFoliage < 0.5) {
          float rootAO = smoothstep(-0.08, 0.35, vWorldPos.y);
          lit *= mix(0.84, 1.0, rootAO);
        }

        gl_FragColor = vec4(clamp(lit, 0.0, 1.0), 1.0);
      }
      `
    );

    const sLoc = {
      aPos: gl.getAttribLocation(sceneProg, "aPos"),
      aNormal: gl.getAttribLocation(sceneProg, "aNormal"),
      aColor: gl.getAttribLocation(sceneProg, "aColor"),
      aWeight: gl.getAttribLocation(sceneProg, "aWeight"),
      uMVP: gl.getUniformLocation(sceneProg, "uMVP"),
      uTime: gl.getUniformLocation(sceneProg, "uTime"),
      uFragTime: gl.getUniformLocation(sceneProg, "uFragTime"),
      uTreeScale: gl.getUniformLocation(sceneProg, "uTreeScale"),
      uWaterPulse: gl.getUniformLocation(sceneProg, "uWaterPulse"),
      uSpinBend: gl.getUniformLocation(sceneProg, "uSpinBend"),
      uWindGust: gl.getUniformLocation(sceneProg, "uWindGust"),
      uCamPos: gl.getUniformLocation(sceneProg, "uCamPos"),
      uIsFoliage: gl.getUniformLocation(sceneProg, "uIsFoliage"),
      uIsIsland: gl.getUniformLocation(sceneProg, "uIsIsland"),
      uIsWater: gl.getUniformLocation(sceneProg, "uIsWater"),
      uShadowRadius: gl.getUniformLocation(sceneProg, "uShadowRadius"),
      uShadowStrength: gl.getUniformLocation(sceneProg, "uShadowStrength"),
      uWaterShimmer: gl.getUniformLocation(sceneProg, "uWaterShimmer"),
    };

    // 3. 3D Falling Petals, Leaves & Water Droplets Shader
    const particleProg = createProgram(
      `
      attribute vec3 aLocalPos;
      attribute vec3 aOffset;
      attribute vec4 aMisc;

      uniform mat4 uMVP;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float ang = aMisc.x;
        float sz  = aMisc.y;
        float tp  = aMisc.z;
        vAlpha    = aMisc.w;

        float c1 = cos(ang), s1 = sin(ang);
        float c2 = cos(ang * 0.73 + 1.1), s2 = sin(ang * 0.73 + 1.1);
        vec3 p = aLocalPos * sz;
        p = vec3(p.x, p.y * c2 - p.z * s2, p.y * s2 + p.z * c2);
        p = vec3(p.x * c1 + p.z * s1, p.y, -p.x * s1 + p.z * c1);

        if (tp < 0.5) {
          vColor = mix(vec3(0.88, 0.30, 0.50), vec3(0.99, 0.72, 0.82), aLocalPos.y * 0.5 + 0.5);
        } else if (tp < 1.5) {
          vColor = mix(vec3(0.09, 0.31, 0.12), vec3(0.20, 0.50, 0.20), aLocalPos.y * 0.5 + 0.5);
        } else {
          vColor = vec3(0.68, 0.89, 0.99);
        }

        gl_Position = uMVP * vec4(aOffset + p, 1.0);
      }
      `,
      `
      precision mediump float;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        gl_FragColor = vec4(vColor, vAlpha);
      }
      `
    );

    const pLoc = {
      aLocalPos: gl.getAttribLocation(particleProg, "aLocalPos"),
      aOffset: gl.getAttribLocation(particleProg, "aOffset"),
      aMisc: gl.getAttribLocation(particleProg, "aMisc"),
      uMVP: gl.getUniformLocation(particleProg, "uMVP"),
    };

    // 4. Gossamer 3D Wind Ribbon Shader
    const ribbonProg = createProgram(
      `
      attribute vec3 aPos;
      attribute float aAlpha;
      uniform mat4 uMVP;
      varying float vAlpha;
      void main() {
        vAlpha = aAlpha;
        gl_Position = uMVP * vec4(aPos, 1.0);
      }
      `,
      `
      precision mediump float;
      varying float vAlpha;
      void main() {
        gl_FragColor = vec4(0.99, 0.95, 0.97, vAlpha);
      }
      `
    );

    const rLoc = {
      aPos: gl.getAttribLocation(ribbonProg, "aPos"),
      aAlpha: gl.getAttribLocation(ribbonProg, "aAlpha"),
      uMVP: gl.getUniformLocation(ribbonProg, "uMVP"),
    };

    // =========================================================================
    // GPU RESOURCES
    // =========================================================================
    const islandChunks = buildGrassIslandMesh(gl, isLowPower);
    const horizonChunks = buildDistantHorizonAndIsletsMesh(gl);
    const waterChunks = buildLakeWaterMesh(gl);

    let activeStageNum = -1;
    let activeStageMeshes = null;

    function ensureStageMeshes(stageNum) {
      if (stageNum !== activeStageNum || !activeStageMeshes) {
        if (activeStageMeshes) {
          disposeChunks(gl, activeStageMeshes.barkChunks);
          disposeChunks(gl, activeStageMeshes.foliageChunks);
        }
        activeStageMeshes = buildStageGeometry(gl, stageNum, isLowPower);
        activeStageNum = stageNum;
      }
      return activeStageMeshes;
    }

    let visitorFlowerData = { chunks: [], anchors: [] };
    function rebuildVisitorFlowers(flowersList) {
      disposeChunks(gl, visitorFlowerData.chunks);
      visitorFlowerData = buildVisitorFlowersMesh(gl, flowersList || [], isLowPower);
    }
    rebuildVisitorFlowers(stateRef.current.flowers);
    engineActionsRef.current.rebuildFlowers = rebuildVisitorFlowers;

    const MAX_PARTICLES = isLowPower ? 105 : 160;
    const particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      bonus: false,
      x: 0,
      y: 0,
      z: 0,
      vy: -0.3,
      phase: 0,
      rot: 0,
      rotSpeed: 1,
      size: 0.05,
      type: 0,
    }));
    const pRand = mulberry32(4421);

    function resetParticle(p, stageNum, viewCfg, initialSpawn, isBonus) {
      const totalWanted = viewCfg.petalDrop + viewCfg.leafDrop;
      const spreadR = 0.85 + (stageNum / 10) * 2.3;
      const topY = 0.7 + (stageNum / 10) * 3.1;
      const ang = pRand() * Math.PI * 2;
      const rad = (isBonus ? 0.35 + pRand() * 0.65 : Math.pow(pRand(), 0.6)) * spreadR;

      p.x = Math.cos(ang) * rad;
      p.z = Math.sin(ang) * rad;
      p.y = isBonus
        ? 0.45 + pRand() * (topY * 0.85)
        : initialSpawn
          ? 0.25 + pRand() * topY
          : topY + pRand() * 0.8;
      p.vy = -(0.22 + pRand() * 0.25);
      p.phase = pRand() * Math.PI * 2;
      p.rot = pRand() * Math.PI * 2;
      p.rotSpeed = (pRand() - 0.5) * 2.2;
      p.size = 0.048 + pRand() * 0.032;
      if (stageNum <= 3) {
        p.type = 1;
      } else {
        p.type = pRand() * (totalWanted + 0.01) < viewCfg.petalDrop ? 0 : 1;
      }
      p.bonus = Boolean(isBonus);
      p.active = true;
    }

    const waterDrops = [];
    let waterPulse = 0.0;
    let waterShimmer = 0.0;
    let celebrateGust = 0.0;

    engineActionsRef.current.triggerWater = () => {
      waterPulse = 1.0;
      waterShimmer = 1.0;
      const st = stateRef.current.stage;
      const topY = 1.1 + (st / 10) * 2.4;
      const spread = 0.6 + (st / 10) * 2.2;
      waterDrops.length = 0;
      for (let i = 0; i < 32; i++) {
        const ang = Math.random() * Math.PI * 2;
        const r = Math.random() * spread;
        waterDrops.push({
          x: Math.cos(ang) * r,
          y: topY + Math.random() * 1.3,
          z: Math.sin(ang) * r,
          vy: -(2.4 + Math.random() * 1.5),
          size: 0.032 + Math.random() * 0.022,
          alpha: 0.9,
        });
      }
    };

    engineActionsRef.current.triggerCelebrate = () => {
      celebrateGust = 1.0;
    };

    const particleVBO = gl.createBuffer();
    const localQuad = [
      [0.0, 0.9, 0.1],
      [-0.6, 0.0, -0.05],
      [0.6, 0.0, -0.05],
      [-0.6, 0.0, -0.05],
      [0.0, -0.9, 0.1],
      [0.6, 0.0, -0.05],
    ];
    const pFloatStride = 10;
    const pVertData = new Float32Array((MAX_PARTICLES + 40) * 6 * pFloatStride);

    const RIBBON_COUNT = 5;
    const RIBBON_SEGS = 12;
    const ribbonVBO = gl.createBuffer();
    const ribbonVertData = new Float32Array(RIBBON_COUNT * RIBBON_SEGS * 6 * 4);
    const windRibbons = Array.from({ length: RIBBON_COUNT }, (_, idx) => ({
      angle: (idx / RIBBON_COUNT) * Math.PI * 2 + 0.3,
      yFrac: 0.28 + (idx / RIBBON_COUNT) * 0.62,
      rMul: 0.72 + (idx % 3) * 0.22,
      speedMul: 0.85 + (idx % 2) * 0.35,
      tilt: (idx % 2 === 0 ? 1 : -1) * (0.18 + (idx % 3) * 0.07),
    }));

    // =========================================================================
    // POINTER / TOUCH ORBIT & ZOOM CONTROLS
    // =========================================================================
    let camAzimuth = 0.42;
    let camElevation = 0.42;
    let lastStageSeen = stateRef.current.stage;
    let camDist = STAGE_VIEW_CONFIG[lastStageSeen - 1].camDist;
    let camTargetY = STAGE_VIEW_CONFIG[lastStageSeen - 1].camTargetY;

    let targetAzimuth = camAzimuth;
    let targetElevation = camElevation;
    let targetDist = camDist;
    let targetCamY = camTargetY;

    let windBend = 0.0;
    let windBendVel = 0.0;
    let windGust = 0.0;

    const pointers = new Map();
    let lastPinchDist = 0;

    const onPointerDown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    };

    const onPointerMove = (e) => {
      if (!pointers.has(e.pointerId)) return;
      const prev = pointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 1) {
        targetAzimuth -= dx * 0.0085;
        targetElevation = clamp(targetElevation + dy * 0.0065, 0.06, 1.12);
      } else if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const delta = dist - lastPinchDist;
        lastPinchDist = dist;
        targetDist = clamp(targetDist - delta * 0.015, 2.4, 15.0);
      }
    };

    const onPointerUp = (e) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) lastPinchDist = 0;
    };

    const onWheel = (e) => {
      e.preventDefault();
      targetDist = clamp(targetDist + e.deltaY * 0.0045, 2.4, 15.0);
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("lostpointercapture", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    function drawChunks(chunks) {
      const stride = 40;
      for (let i = 0; i < chunks.length; i++) {
        const ch = chunks[i];
        gl.bindBuffer(gl.ARRAY_BUFFER, ch.vbo);
        gl.vertexAttribPointer(sLoc.aPos, 3, gl.FLOAT, false, stride, 0);
        gl.vertexAttribPointer(sLoc.aNormal, 3, gl.FLOAT, false, stride, 12);
        gl.vertexAttribPointer(sLoc.aColor, 3, gl.FLOAT, false, stride, 24);
        gl.vertexAttribPointer(sLoc.aWeight, 1, gl.FLOAT, false, stride, 36);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ch.ibo);
        gl.drawElements(gl.TRIANGLES, ch.count, gl.UNSIGNED_SHORT, 0);
      }
    }

    let rafId = null;
    let isDisposed = false;
    let lastTime = performance.now();

    function syncParticles(stageNum, viewCfg) {
      const needed = reduceMotion
        ? 0
        : Math.min(MAX_PARTICLES, viewCfg.petalDrop + viewCfg.leafDrop);
      for (let i = 0; i < MAX_PARTICLES; i++) {
        if (i < needed) {
          if (!particles[i].active) {
            resetParticle(particles[i], stageNum, viewCfg, true, false);
          } else {
            particles[i].bonus = false;
          }
        } else if (!particles[i].bonus) {
          particles[i].active = false;
        }
      }
    }

    const initialCfg = STAGE_VIEW_CONFIG[lastStageSeen - 1];
    syncParticles(lastStageSeen, initialCfg);

    function frame(now) {
      if (isDisposed || document.hidden) {
        rafId = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const tSec = now * 0.001;

      const dpr = Math.min(
        window.devicePixelRatio || 1,
        isLowPower ? 1.35 : 1.75
      );
      const cssW = canvas.clientWidth || window.innerWidth;
      const cssH = canvas.clientHeight || window.innerHeight;
      const cw = Math.floor(cssW * dpr);
      const ch = Math.floor(cssH * dpr);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      gl.viewport(0, 0, canvas.width, canvas.height);

      const curStage = stateRef.current.stage;
      const viewCfg = STAGE_VIEW_CONFIG[curStage - 1];
      if (curStage !== lastStageSeen) {
        lastStageSeen = curStage;
        targetDist = viewCfg.camDist;
        targetCamY = viewCfg.camTargetY;
        syncParticles(curStage, viewCfg);
      }

      if (stateRef.current.autoRotate && !reduceMotion && pointers.size === 0) {
        targetAzimuth += dt * 0.075;
      }

      const prevAz = camAzimuth;
      camAzimuth = lerp(camAzimuth, targetAzimuth, 0.12);
      camElevation = lerp(camElevation, targetElevation, 0.12);
      camDist = lerp(camDist, targetDist, 0.1);
      camTargetY = lerp(camTargetY, targetCamY, 0.1);

      const rawOmega = clamp((camAzimuth - prevAz) / Math.max(dt, 0.004), -8.5, 8.5);
      const isUserSpinning =
        pointers.size === 1 || Math.abs(targetAzimuth - camAzimuth) > 0.03;
      const spinInput = isUserSpinning ? rawOmega : rawOmega * 0.12;
      const targetBend = clamp(-spinInput * 0.18, -0.75, 0.75);
      const springAcc = (targetBend - windBend) * 28.0 - windBendVel * 5.6;
      windBendVel += springAcc * dt;
      windBend += windBendVel * dt;

      celebrateGust = Math.max(0, celebrateGust - dt * 0.45);
      const spinGust = Math.min(1.0, Math.abs(spinInput) * 0.26);
      windGust = clamp(
        Math.max(windGust - dt * 1.35, Math.max(spinGust, celebrateGust * 0.85)),
        0.0,
        1.0
      );

      waterPulse = Math.max(0, waterPulse - dt * 0.72);
      waterShimmer = Math.max(0, waterShimmer - dt * 0.55);

      const aspect = Math.max(0.4, canvas.width / Math.max(1, canvas.height));
      const portraitPullback =
        aspect < 1.0 ? clamp(0.88 / Math.max(0.45, aspect), 1.0, 1.45) : 1.0;
      const effectiveCamDist = camDist * portraitPullback;
      const cosE = Math.cos(camElevation);
      const eye = [
        Math.sin(camAzimuth) * cosE * effectiveCamDist,
        camTargetY + Math.sin(camElevation) * effectiveCamDist,
        Math.cos(camAzimuth) * cosE * effectiveCamDist,
      ];

      const baseFovy = Math.PI / 4.25;
      const fovy =
        aspect < 1.0
          ? 2.0 * Math.atan(Math.tan(baseFovy * 0.5) / Math.max(0.54, aspect * 0.92))
          : baseFovy;
      const proj = mat4Perspective(fovy, aspect, 0.1, 80.0);
      const view = mat4LookAt(eye, [0, camTargetY, 0], [0, 1, 0]);
      const mvp = mat4Multiply(proj, view);

      const treeMeshes = ensureStageMeshes(curStage);
      const timeInput = reduceMotion ? 0.0 : tSec;

      // 1) Draw Atmospheric Spring Sky Backdrop
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(skyProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, skyVBO);
      gl.enableVertexAttribArray(skyLoc.aPos);
      gl.vertexAttribPointer(skyLoc.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(skyLoc.uCamAzimuth, camAzimuth);
      gl.uniform1f(skyLoc.uCamElevation, camElevation);
      gl.uniform1f(skyLoc.uTime, timeInput);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disableVertexAttribArray(skyLoc.aPos);

      // 2) Draw 3D Spring Lake, Misty Mountains, Grass Islet, Peach Tree & Visitor Flowers
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.useProgram(sceneProg);

      gl.enableVertexAttribArray(sLoc.aPos);
      gl.enableVertexAttribArray(sLoc.aNormal);
      gl.enableVertexAttribArray(sLoc.aColor);
      gl.enableVertexAttribArray(sLoc.aWeight);

      gl.uniformMatrix4fv(sLoc.uMVP, false, mvp);
      gl.uniform1f(sLoc.uTime, timeInput);
      gl.uniform1f(sLoc.uFragTime, timeInput);
      gl.uniform3f(sLoc.uCamPos, eye[0], eye[1], eye[2]);
      gl.uniform1f(sLoc.uShadowRadius, viewCfg.shadowRadius);
      gl.uniform1f(sLoc.uShadowStrength, viewCfg.shadowStrength);

      // A. Lake water surface
      gl.disable(gl.CULL_FACE);
      gl.uniform1f(sLoc.uTreeScale, 1.0);
      gl.uniform1f(sLoc.uWaterPulse, 0.0);
      gl.uniform1f(sLoc.uSpinBend, 0.0);
      gl.uniform1f(sLoc.uWindGust, 0.0);
      gl.uniform1f(sLoc.uIsFoliage, 0.0);
      gl.uniform1f(sLoc.uIsIsland, 0.0);
      gl.uniform1f(sLoc.uIsWater, 1.0);
      gl.uniform1f(sLoc.uWaterShimmer, 0.0);
      drawChunks(waterChunks);

      // B. Distant horizon mountains & stone islets + central grass island
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.uniform1f(sLoc.uIsWater, 0.0);
      gl.uniform1f(sLoc.uIsIsland, 1.0);
      gl.uniform1f(sLoc.uWaterShimmer, waterShimmer);
      drawChunks(islandChunks);
      gl.disable(gl.CULL_FACE);
      gl.uniform1f(sLoc.uWaterShimmer, 0.0);
      drawChunks(horizonChunks);

      // C. Peach tree trunk & branches
      gl.enable(gl.CULL_FACE);
      gl.uniform1f(sLoc.uTreeScale, stateRef.current.microScale);
      gl.uniform1f(sLoc.uWaterPulse, waterPulse);
      gl.uniform1f(sLoc.uSpinBend, reduceMotion ? 0.0 : windBend);
      gl.uniform1f(sLoc.uWindGust, reduceMotion ? 0.0 : windGust);
      gl.uniform1f(sLoc.uIsIsland, 0.0);
      drawChunks(treeMeshes.barkChunks);

      // D. Deeper Pink Peach Blossoms & Emerald Leaves
      gl.disable(gl.CULL_FACE);
      gl.uniform1f(sLoc.uIsFoliage, 1.0);
      drawChunks(treeMeshes.foliageChunks);

      // E. Sculpted 3D Trà Lưu Ly Visitor Flowers on the 50 slots
      if (visitorFlowerData.chunks.length > 0) {
        gl.uniform1f(sLoc.uTreeScale, 1.0);
        gl.uniform1f(sLoc.uWaterPulse, waterPulse * 0.4);
        gl.uniform1f(sLoc.uSpinBend, reduceMotion ? 0.0 : windBend * 0.45);
        gl.uniform1f(sLoc.uWindGust, reduceMotion ? 0.0 : windGust * 0.5);
        drawChunks(visitorFlowerData.chunks);
      }

      gl.disableVertexAttribArray(sLoc.aPos);
      gl.disableVertexAttribArray(sLoc.aNormal);
      gl.disableVertexAttribArray(sLoc.aColor);
      gl.disableVertexAttribArray(sLoc.aWeight);

      // Project 3D Visitor Flower crowns to 2D DOM anchors (zero React re-renders!)
      if (flowerAnchorRefs && flowerAnchorRefs.current) {
        const anchors = visitorFlowerData.anchors;
        const treeScale = stateRef.current.microScale;
        for (let i = 0; i < anchors.length; i++) {
          const el = flowerAnchorRefs.current[i];
          if (!el) continue;
          const a = anchors[i];
          const projPt = projectToScreen(mvp, a.x, a.y, a.z, cssW, cssH);
          if (!projPt) {
            el.style.opacity = "0";
            el.style.pointerEvents = "none";
          } else {
            const occluded = isOccludedByTree(eye, a.x, a.y, a.z, curStage, treeScale);
            const mobileMul = cssW < 640 ? 0.88 : 1.0;
            const pScale = clamp((6.5 / projPt.cw) * mobileMul, 0.64, 1.04);
            el.style.opacity = occluded ? "0.14" : "1";
            el.style.pointerEvents = occluded ? "none" : "auto";
            el.style.transform = `translate3d(${projPt.sx.toFixed(1)}px, ${projPt.sy.toFixed(1)}px, 0) translate(-50%, -100%) scale(${pScale.toFixed(3)})`;
            el.style.zIndex = String(Math.round((1 - projPt.depth) * 10) + 15);
          }
        }
      }

      // 3) Falling 3D Petals, Leaves & Water Droplets
      if (!reduceMotion) {
        const baseWanted = Math.min(MAX_PARTICLES, viewCfg.petalDrop + viewCfg.leafDrop);
        if (windGust > 0.18) {
          const extraDesired = Math.floor(windGust * (6 + curStage * 3.5));
          const capIndex = Math.min(MAX_PARTICLES, baseWanted + extraDesired);
          let spawnedThisFrame = 0;
          for (let i = baseWanted; i < capIndex && spawnedThisFrame < 3; i++) {
            if (!particles[i].active) {
              resetParticle(particles[i], curStage, viewCfg, false, true);
              spawnedThisFrame++;
            }
          }
        }

        let activeCount = 0;
        let pIdx = 0;

        const pushParticleToBuffer = (px, py, pz, rot, size, type, alpha) => {
          for (let k = 0; k < 6; k++) {
            const lq = localQuad[k];
            pVertData[pIdx++] = lq[0];
            pVertData[pIdx++] = lq[1];
            pVertData[pIdx++] = lq[2];
            pVertData[pIdx++] = px;
            pVertData[pIdx++] = py;
            pVertData[pIdx++] = pz;
            pVertData[pIdx++] = rot;
            pVertData[pIdx++] = size;
            pVertData[pIdx++] = type;
            pVertData[pIdx++] = alpha;
          }
          activeCount++;
        };

        for (let i = 0; i < MAX_PARTICLES; i++) {
          const p = particles[i];
          if (!p.active) continue;
          p.phase += dt * (1.9 + windGust * 2.1);
          p.y += p.vy * dt + windGust * 0.2 * Math.sin(p.phase * 1.7) * dt;
          p.x += (Math.sin(p.phase) * 0.24 + 0.08) * dt;
          p.z += Math.cos(p.phase * 0.85) * 0.2 * dt;

          if (Math.abs(windBend) > 0.015 || windGust > 0.05) {
            const r = Math.max(0.35, Math.hypot(p.x, p.z));
            const tx = -p.z / r;
            const tz = p.x / r;
            const swirlSpeed = windBend * (2.6 + 1.1 / r);
            p.x += (tx * swirlSpeed + (p.x / r) * windGust * 0.24) * dt;
            p.z += (tz * swirlSpeed + (p.z / r) * windGust * 0.24) * dt;
          }

          p.rot += p.rotSpeed * (1.0 + windGust * 2.5) * dt;

          const floorY =
            islandSurfaceY(Math.hypot(p.x, p.z), Math.atan2(p.z, p.x)) + 0.04;
          if (p.y < floorY) {
            if (p.bonus && windGust <= 0.18) {
              p.active = false;
              continue;
            }
            resetParticle(p, curStage, viewCfg, false, p.bonus);
          }
          const alpha = smoothstep(floorY, floorY + 0.35, p.y) * 0.92;
          if (alpha > 0.02) {
            pushParticleToBuffer(p.x, p.y, p.z, p.rot, p.size, p.type, alpha);
          }
        }

        for (let i = waterDrops.length - 1; i >= 0; i--) {
          const wd = waterDrops[i];
          wd.y += wd.vy * dt;
          wd.alpha -= dt * 0.65;
          if (wd.y < 0.05 || wd.alpha <= 0.02) {
            waterDrops.splice(i, 1);
            continue;
          }
          pushParticleToBuffer(wd.x, wd.y, wd.z, 0.0, wd.size, 2, wd.alpha);
        }

        if (activeCount > 0) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
          gl.useProgram(particleProg);

          gl.bindBuffer(gl.ARRAY_BUFFER, particleVBO);
          gl.bufferData(
            gl.ARRAY_BUFFER,
            pVertData.subarray(0, activeCount * 6 * pFloatStride),
            gl.DYNAMIC_DRAW
          );

          const stride = pFloatStride * 4;
          gl.enableVertexAttribArray(pLoc.aLocalPos);
          gl.enableVertexAttribArray(pLoc.aOffset);
          gl.enableVertexAttribArray(pLoc.aMisc);
          gl.vertexAttribPointer(pLoc.aLocalPos, 3, gl.FLOAT, false, stride, 0);
          gl.vertexAttribPointer(pLoc.aOffset, 3, gl.FLOAT, false, stride, 12);
          gl.vertexAttribPointer(pLoc.aMisc, 4, gl.FLOAT, false, stride, 24);
          gl.uniformMatrix4fv(pLoc.uMVP, false, mvp);
          gl.drawArrays(gl.TRIANGLES, 0, activeCount * 6);

          gl.disableVertexAttribArray(pLoc.aLocalPos);
          gl.disableVertexAttribArray(pLoc.aOffset);
          gl.disableVertexAttribArray(pLoc.aMisc);
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }

        // 4) Delicate 3D Wind Ribbon Trails while spinning briskly
        if (windGust > 0.05) {
          const treeTop = 0.8 + (curStage / 10) * 3.1;
          const baseR = 0.68 + (curStage / 10) * 1.85;
          const spinDir = windBend >= 0 ? 1 : -1;
          let rIdx = 0;

          for (let ri = 0; ri < RIBBON_COUNT; ri++) {
            const rb = windRibbons[ri];
            rb.angle += (windBend * 2.3 + spinDir * windGust * 1.1) * rb.speedMul * dt;
            const rad = baseR * rb.rMul;
            const baseY = 0.35 + rb.yFrac * treeTop;
            const arcSpan = 0.55 + windGust * 0.72;

            for (let s = 0; s < RIBBON_SEGS; s++) {
              const t0 = s / RIBBON_SEGS;
              const t1 = (s + 1) / RIBBON_SEGS;
              const a0 = rb.angle + (t0 - 0.5) * arcSpan;
              const a1 = rb.angle + (t1 - 0.5) * arcSpan;

              const y0 = baseY + Math.sin(t0 * Math.PI * 1.5 + tSec * 2.0 + ri) * rb.tilt;
              const y1 = baseY + Math.sin(t1 * Math.PI * 1.5 + tSec * 2.0 + ri) * rb.tilt;

              const w0 = Math.sin(t0 * Math.PI) * 0.021 * (0.6 + windGust * 0.6);
              const w1 = Math.sin(t1 * Math.PI) * 0.021 * (0.6 + windGust * 0.6);

              const al0 = Math.sin(t0 * Math.PI) * windGust * 0.22;
              const al1 = Math.sin(t1 * Math.PI) * windGust * 0.22;

              const x0 = Math.cos(a0) * rad;
              const z0 = Math.sin(a0) * rad;
              const x1 = Math.cos(a1) * rad;
              const z1 = Math.sin(a1) * rad;

              ribbonVertData[rIdx++] = x0; ribbonVertData[rIdx++] = y0 - w0; ribbonVertData[rIdx++] = z0; ribbonVertData[rIdx++] = al0;
              ribbonVertData[rIdx++] = x0; ribbonVertData[rIdx++] = y0 + w0; ribbonVertData[rIdx++] = z0; ribbonVertData[rIdx++] = al0;
              ribbonVertData[rIdx++] = x1; ribbonVertData[rIdx++] = y1 + w1; ribbonVertData[rIdx++] = z1; ribbonVertData[rIdx++] = al1;

              ribbonVertData[rIdx++] = x0; ribbonVertData[rIdx++] = y0 - w0; ribbonVertData[rIdx++] = z0; ribbonVertData[rIdx++] = al0;
              ribbonVertData[rIdx++] = x1; ribbonVertData[rIdx++] = y1 + w1; ribbonVertData[rIdx++] = z1; ribbonVertData[rIdx++] = al1;
              ribbonVertData[rIdx++] = x1; ribbonVertData[rIdx++] = y1 - w1; ribbonVertData[rIdx++] = z1; ribbonVertData[rIdx++] = al1;
            }
          }

          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
          gl.disable(gl.CULL_FACE);
          gl.useProgram(ribbonProg);

          gl.bindBuffer(gl.ARRAY_BUFFER, ribbonVBO);
          gl.bufferData(gl.ARRAY_BUFFER, ribbonVertData.subarray(0, rIdx), gl.DYNAMIC_DRAW);

          gl.enableVertexAttribArray(rLoc.aPos);
          gl.enableVertexAttribArray(rLoc.aAlpha);
          gl.vertexAttribPointer(rLoc.aPos, 3, gl.FLOAT, false, 16, 0);
          gl.vertexAttribPointer(rLoc.aAlpha, 1, gl.FLOAT, false, 16, 12);
          gl.uniformMatrix4fv(rLoc.uMVP, false, mvp);
          gl.drawArrays(gl.TRIANGLES, 0, rIdx / 4);

          gl.disableVertexAttribArray(rLoc.aPos);
          gl.disableVertexAttribArray(rLoc.aAlpha);
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }
      }

      rafId = requestAnimationFrame(frame);
    }

    const onVisibilityChange = () => {
      if (!document.hidden && !rafId && !isDisposed) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(frame);
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    rafId = requestAnimationFrame(frame);

    return () => {
      isDisposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("lostpointercapture", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);

      disposeChunks(gl, islandChunks);
      disposeChunks(gl, horizonChunks);
      disposeChunks(gl, waterChunks);
      if (activeStageMeshes) {
        disposeChunks(gl, activeStageMeshes.barkChunks);
        disposeChunks(gl, activeStageMeshes.foliageChunks);
      }
      disposeChunks(gl, visitorFlowerData.chunks);
      gl.deleteBuffer(skyVBO);
      gl.deleteBuffer(particleVBO);
      gl.deleteBuffer(ribbonVBO);
      gl.deleteProgram(skyProg);
      gl.deleteProgram(sceneProg);
      gl.deleteProgram(particleProg);
      gl.deleteProgram(ribbonProg);
    };
  }, [flowerAnchorRefs]);

  if (webglUnsupported) {
    return (
      <div className="fixed inset-0 z-10 flex items-center justify-center bg-gradient-to-b from-sky-200 to-emerald-200">
        <img
          src={stageInfo.img}
          alt={stageInfo.title}
          className="h-[60dvh] object-contain"
        />
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-label="Mô hình 3D Cây Đào Hồng 10 giai đoạn có thể xoay 360 độ"
      className="fixed inset-0 z-10 h-full w-full cursor-grab touch-none active:cursor-grabbing"
    />
  );
}
