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
// 4. SEAMLESS 3D "HỒ SƯƠNG MÙA XUÂN" WORLD (PAINTERLY ISLAND, KARST & MIRROR LAKE)
// =========================================================================
function shoreRadiusMod(th) {
  return (
    ISLAND_RADIUS +
    0.26 * Math.sin(th * 2.0 + 0.6) +
    0.16 * Math.cos(th * 3.0 - 0.9) +
    0.09 * Math.sin(th * 5.0 + 1.8)
  );
}

const TIME_MOODS = [
  {
    // 0: Sương Mai (05:00 - 10:59)
    skyZenith: [0.36, 0.59, 0.72],
    skyMid: [0.68, 0.82, 0.84],
    skyHorizon: [0.95, 0.91, 0.82],
    fogColor: [0.84, 0.87, 0.82],
    sunColor: [1.0, 0.95, 0.82],
    sunDir: v3.norm([0.62, 0.34, -0.7]),
    cloudLight: [0.99, 0.97, 0.92],
    cloudShade: [0.73, 0.82, 0.85],
    waterShallow: [0.38, 0.63, 0.58],
    waterDeep: [0.24, 0.44, 0.53],
    ambientSky: [0.68, 0.79, 0.82],
    ambientGnd: [0.46, 0.49, 0.38],
    sunIntensity: 0.92,
    fogDensity: 0.024,
    mtnNear: [0.34, 0.49, 0.44],
    mtnMid: [0.47, 0.61, 0.6],
    mtnFar: [0.64, 0.75, 0.75],
    nightFactor: 0.0,
  },
  {
    // 1: Nắng Chiều (11:00 - 16:29)
    skyZenith: [0.29, 0.53, 0.74],
    skyMid: [0.64, 0.81, 0.86],
    skyHorizon: [0.98, 0.86, 0.68],
    fogColor: [0.91, 0.85, 0.73],
    sunColor: [1.0, 0.87, 0.62],
    sunDir: v3.norm([-0.74, 0.28, -0.6]),
    cloudLight: [1.0, 0.93, 0.8],
    cloudShade: [0.76, 0.74, 0.72],
    waterShallow: [0.34, 0.59, 0.52],
    waterDeep: [0.21, 0.4, 0.49],
    ambientSky: [0.72, 0.77, 0.78],
    ambientGnd: [0.5, 0.46, 0.32],
    sunIntensity: 1.05,
    fogDensity: 0.021,
    mtnNear: [0.33, 0.46, 0.36],
    mtnMid: [0.48, 0.58, 0.52],
    mtnFar: [0.69, 0.73, 0.67],
    nightFactor: 0.0,
  },
  {
    // 2: Hoàng Hôn (16:30 - 18:44)
    skyZenith: [0.24, 0.31, 0.5],
    skyMid: [0.68, 0.52, 0.56],
    skyHorizon: [0.96, 0.68, 0.49],
    fogColor: [0.86, 0.66, 0.56],
    sunColor: [1.0, 0.71, 0.44],
    sunDir: v3.norm([-0.82, 0.16, -0.54]),
    cloudLight: [1.0, 0.78, 0.58],
    cloudShade: [0.54, 0.43, 0.5],
    waterShallow: [0.4, 0.46, 0.46],
    waterDeep: [0.22, 0.28, 0.4],
    ambientSky: [0.68, 0.55, 0.58],
    ambientGnd: [0.42, 0.32, 0.28],
    sunIntensity: 0.95,
    fogDensity: 0.023,
    mtnNear: [0.32, 0.32, 0.34],
    mtnMid: [0.47, 0.4, 0.44],
    mtnFar: [0.66, 0.52, 0.52],
    nightFactor: 0.15,
  },
  {
    // 3: Đêm Đom Đóm (18:45 - 04:59)
    skyZenith: [0.05, 0.09, 0.18],
    skyMid: [0.1, 0.18, 0.3],
    skyHorizon: [0.19, 0.29, 0.4],
    fogColor: [0.15, 0.24, 0.34],
    sunColor: [0.86, 0.92, 1.0],
    sunDir: v3.norm([0.55, 0.32, -0.77]),
    cloudLight: [0.28, 0.38, 0.5],
    cloudShade: [0.09, 0.14, 0.22],
    waterShallow: [0.1, 0.22, 0.3],
    waterDeep: [0.05, 0.11, 0.2],
    ambientSky: [0.26, 0.36, 0.5],
    ambientGnd: [0.14, 0.18, 0.2],
    sunIntensity: 0.58,
    fogDensity: 0.025,
    mtnNear: [0.09, 0.16, 0.22],
    mtnMid: [0.12, 0.2, 0.28],
    mtnFar: [0.16, 0.24, 0.34],
    nightFactor: 1.0,
  },
];

function blendMoods(a, b, t) {
  const k = clamp(t, 0, 1);
  return {
    skyZenith: v3.lerp(a.skyZenith, b.skyZenith, k),
    skyMid: v3.lerp(a.skyMid, b.skyMid, k),
    skyHorizon: v3.lerp(a.skyHorizon, b.skyHorizon, k),
    fogColor: v3.lerp(a.fogColor, b.fogColor, k),
    sunColor: v3.lerp(a.sunColor, b.sunColor, k),
    sunDir: v3.norm(v3.lerp(a.sunDir, b.sunDir, k)),
    cloudLight: v3.lerp(a.cloudLight, b.cloudLight, k),
    cloudShade: v3.lerp(a.cloudShade, b.cloudShade, k),
    waterShallow: v3.lerp(a.waterShallow, b.waterShallow, k),
    waterDeep: v3.lerp(a.waterDeep, b.waterDeep, k),
    ambientSky: v3.lerp(a.ambientSky, b.ambientSky, k),
    ambientGnd: v3.lerp(a.ambientGnd, b.ambientGnd, k),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, k),
    fogDensity: lerp(a.fogDensity, b.fogDensity, k),
    mtnNear: v3.lerp(a.mtnNear, b.mtnNear, k),
    mtnMid: v3.lerp(a.mtnMid, b.mtnMid, k),
    mtnFar: v3.lerp(a.mtnFar, b.mtnFar, k),
    nightFactor: lerp(a.nightFactor, b.nightFactor, k),
  };
}

function getVietnamHourDecimal() {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 9);
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return (h % 24) + m / 60;
  } catch {
    const now = new Date();
    const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60;
    return (utcHours + 7) % 24;
  }
}

function getVietnamMood() {
  const hr = getVietnamHourDecimal();
  // Smooth transitions across the 4 Vietnam daily moods:
  // 04:45-05:30: Night -> Morning Mist
  // 05:30-10:45: Morning Mist
  // 10:45-11:30: Morning Mist -> Golden Afternoon
  // 11:30-16:15: Golden Afternoon
  // 16:15-17:00: Golden Afternoon -> Dusk
  // 17:00-18:15: Dusk
  // 18:15-19:00: Dusk -> Moonlit Fireflies
  // 19:00-04:45: Moonlit Fireflies
  if (hr >= 4.75 && hr < 5.5) return blendMoods(TIME_MOODS[3], TIME_MOODS[0], (hr - 4.75) / 0.75);
  if (hr >= 5.5 && hr < 10.75) return TIME_MOODS[0];
  if (hr >= 10.75 && hr < 11.5) return blendMoods(TIME_MOODS[0], TIME_MOODS[1], (hr - 10.75) / 0.75);
  if (hr >= 11.5 && hr < 16.25) return TIME_MOODS[1];
  if (hr >= 16.25 && hr < 17.0) return blendMoods(TIME_MOODS[1], TIME_MOODS[2], (hr - 16.25) / 0.75);
  if (hr >= 17.0 && hr < 18.25) return TIME_MOODS[2];
  if (hr >= 18.25 && hr < 19.0) return blendMoods(TIME_MOODS[2], TIME_MOODS[3], (hr - 18.25) / 0.75);
  return TIME_MOODS[3];
}

function buildGrassIslandMesh(gl, isLowPower) {
  const mb = new ChunkedMeshBuilder();
  const radialSteps = isLowPower ? 22 : 30;
  const angularSteps = isLowPower ? 56 : 72;
  const maxU = 1.12; // Slight submerged rim so waves never expose a gap at the shoreline

  const sampleIslandAndBedY = (uVal, th) => {
    if (uVal <= 1.0) {
      return islandSurfaceY(uVal * ISLAND_RADIUS, th);
    }
    const s = clamp((uVal - 1.0) / (maxU - 1.0), 0, 1);
    return -0.24 - 1.25 * Math.pow(s, 1.15);
  };

  const ringIndices = [];
  for (let ri = 0; ri <= radialSteps; ri++) {
    const u = (ri / radialSteps) * maxU;
    const row = [];
    for (let ai = 0; ai <= angularSteps; ai++) {
      const th = (ai / angularSteps) * Math.PI * 2;
      // Keep inner meadow (u <= 0.86, covering all 50 flower slots) exact to ISLAND_RADIUS,
      // organically sculpt the shoreline rim, and slope the submerged lakebed outward!
      const outerR = shoreRadiusMod(th);
      const rExact = u * ISLAND_RADIUS;
      const rOrganic = u * outerR;
      const r = lerp(rExact, rOrganic, smoothstep(0.76, 1.0, Math.min(u, 1.0)));

      const x = Math.cos(th) * r;
      const z = Math.sin(th) * r;
      const y = sampleIslandAndBedY(u, th);

      const eps = 0.05;
      const du = 0.015;
      const hR = sampleIslandAndBedY(u + du, th);
      const hL = sampleIslandAndBedY(Math.max(0, u - du), th);
      const hT1 = sampleIslandAndBedY(u, th + eps);
      const hT0 = sampleIslandAndBedY(u, th - eps);
      const dHdr = (hR - hL) / ((u < du ? du : 2 * du) * ISLAND_RADIUS);
      const dHdt = r > 0.05 ? (hT1 - hT0) / (2 * eps * r) : 0;

      const cosT = Math.cos(th);
      const sinT = Math.sin(th);
      const n = v3.norm([
        -(dHdr * cosT - dHdt * sinT),
        1.0,
        -(dHdr * sinT + dHdt * cosT),
      ]);

      const soilBlend = 1.0 - smoothstep(0.32, 1.28, r);
      const shoreBlend = smoothstep(0.8, 0.99, u);
      const deepBedBlend = smoothstep(1.02, maxU, u);
      const patch =
        0.5 +
        0.5 * Math.sin(x * 0.72 + z * 0.58) * Math.cos(z * 0.88 - x * 0.42);

      // Painterly sage-moss spring meadow (serene, natural, never plastic neon!)
      let colR = lerp(0.30, 0.42, patch);
      let colG = lerp(0.47, 0.58, patch);
      let colB = lerp(0.24, 0.30, patch);

      // Warm loam soil around the peach tree root collar
      colR = lerp(colR, 0.42, soilBlend * 0.65);
      colG = lerp(colG, 0.34, soilBlend * 0.65);
      colB = lerp(colB, 0.24, soilBlend * 0.65);

      // Warm river-sand & wet pebble bank sloping softly into the clear lake
      colR = lerp(colR, 0.66, shoreBlend * 0.8);
      colG = lerp(colG, 0.60, shoreBlend * 0.8);
      colB = lerp(colB, 0.47, shoreBlend * 0.8);

      // Submerged lakebed fading naturally from sandy silt into deep mossy lake floor
      colR = lerp(colR, 0.16, deepBedBlend * 0.82);
      colG = lerp(colG, 0.26, deepBedBlend * 0.82);
      colB = lerp(colB, 0.25, deepBedBlend * 0.82);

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

  return mb.upload(gl);
}

const SHORE_STONE_SPECS = [
  { a: 0.45, u: 0.92, s: 1.55 },
  { a: 0.53, u: 0.95, s: 0.95 },
  { a: 1.95, u: 0.91, s: 1.42 },
  { a: 2.04, u: 0.94, s: 0.86 },
  { a: 3.35, u: 0.93, s: 1.72 },
  { a: 3.46, u: 0.90, s: 1.05 },
  { a: 5.05, u: 0.92, s: 1.38 },
  { a: 1.15, u: 0.19, s: 0.85 },
  { a: 4.12, u: 0.18, s: 0.92 },
];

function buildMossyStonesMesh(gl) {
  const mb = new ChunkedMeshBuilder();
  const rand = mulberry32(9012);
  const stoneSpecs = SHORE_STONE_SPECS;

  for (let s = 0; s < stoneSpecs.length; s++) {
    const sp = stoneSpecs[s];
    const maxR = lerp(ISLAND_RADIUS, shoreRadiusMod(sp.a), smoothstep(0.76, 1.0, sp.u));
    const rr = sp.u * maxR;
    const cx = Math.cos(sp.a) * rr;
    const cz = Math.sin(sp.a) * rr;
    const cy = islandSurfaceY(sp.u * ISLAND_RADIUS, sp.a) - 0.045;
    const rx = (0.21 + rand() * 0.12) * sp.s;
    const ry = (0.09 + rand() * 0.06) * sp.s;
    const rz = (0.18 + rand() * 0.12) * sp.s;
    const rot = rand() * Math.PI * 2;
    const seedA = rand() * 6.28;
    const tone = 0.44 + rand() * 0.09;

    mb.ensureCapacity(120);
    const latS = 7;
    const lonS = 13;
    const stGrid = [];
    for (let i = 0; i <= latS; i++) {
      const v = (i / latS) * Math.PI;
      const row = [];
      for (let j = 0; j <= lonS; j++) {
        const u = (j / lonS) * Math.PI * 2;
        const crag =
          1.0 +
          0.18 * Math.sin(u * 3.0 + seedA) * Math.sin(v * 2.0) +
          0.1 * Math.cos(u * 5.0 - v * 3.0);
        const lx = Math.sin(v) * Math.cos(u) * rx * crag;
        const ly = Math.cos(v) * ry * (v < 1.5 ? 0.9 : 1.05);
        const lz = Math.sin(v) * Math.sin(u) * rz * crag;
        const px = cx + lx * Math.cos(rot) - lz * Math.sin(rot);
        const pz = cz + lx * Math.sin(rot) + lz * Math.cos(rot);
        const py = cy + ly;
        const n = v3.norm([
          (lx * Math.cos(rot) - lz * Math.sin(rot)) / rx,
          ly / ry,
          (lx * Math.sin(rot) + lz * Math.cos(rot)) / rz,
        ]);
        row.push(
          mb.addVertex(px, py, pz, n[0], n[1], n[2], tone, tone * 0.98, tone * 0.92, 0.0)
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

function buildGrassTuftsMesh(gl, isLowPower) {
  const mb = new ChunkedMeshBuilder();
  const rand = mulberry32(202612);
  const targetTufts = isLowPower ? 120 : 210;

  const addBlade = (bx, bz, by, h, w, yaw, lean, cr, cg, cb) => {
    mb.ensureCapacity(6);
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const dx = c * w;
    const dz = s * w;
    const lx = -s * lean;
    const lz = c * lean;
    const v0 = mb.addVertex(bx - dx, by, bz - dz, -s, 0.4, c, cr * 0.72, cg * 0.78, cb * 0.72, 0.0);
    const v1 = mb.addVertex(bx + dx, by, bz + dz, -s, 0.4, c, cr * 0.72, cg * 0.78, cb * 0.72, 0.0);
    const v2 = mb.addVertex(bx - dx * 0.45 + lx * 0.45, by + h * 0.52, bz - dz * 0.45 + lz * 0.45, -s, 0.7, c, cr * 0.95, cg * 0.96, cb * 0.92, 0.38);
    const v3i = mb.addVertex(bx + dx * 0.45 + lx * 0.45, by + h * 0.52, bz + dz * 0.45 + lz * 0.45, -s, 0.7, c, cr * 0.95, cg * 0.96, cb * 0.92, 0.38);
    const v4 = mb.addVertex(bx + lx, by + h, bz + lz, -s, 0.9, c, cr * 1.12, cg * 1.12, cb * 1.02, 1.0);
    mb.addTri(v0, v1, v3i);
    mb.addTri(v0, v3i, v2);
    mb.addTri(v2, v3i, v4);
  };

  // Helper: check safe clearance from tree trunk, shoreline edge, and ALL 50 visitor flower slots
  const isClearOfFlowers = (x, z) => {
    const r = Math.hypot(x, z);
    if (r < 0.52) return false;
    const th = Math.atan2(z, x);
    const edgeR = lerp(ISLAND_RADIUS, shoreRadiusMod(th), smoothstep(0.76, 1.0, clamp(r / ISLAND_RADIUS, 0, 1)));
    if (r > edgeR * 0.93) return false;

    const minFlowerClearanceSq = 0.48 * 0.48;
    for (let i = 0; i < FLOWER_SLOTS_50.length; i++) {
      const slot = FLOWER_SLOTS_50[i];
      const dx = x - slot.x;
      const dz = z - slot.z;
      if (dx * dx + dz * dz < minFlowerClearanceSq) return false;
    }
    for (let s = 0; s < SHORE_STONE_SPECS.length; s++) {
      const sp = SHORE_STONE_SPECS[s];
      const sMaxR = lerp(ISLAND_RADIUS, shoreRadiusMod(sp.a), smoothstep(0.76, 1.0, sp.u));
      const sx = Math.cos(sp.a) * sp.u * sMaxR;
      const sz = Math.sin(sp.a) * sp.u * sMaxR;
      const sClear = 0.28 * sp.s;
      const dx = x - sx;
      const dz = z - sz;
      if (dx * dx + dz * dz < sClear * sClear) return false;
    }
    return true;
  };

  // Build ~24 organic wild-grass drift centers across the entire meadow (no artificial concentric rings!)
  const patchCenters = [];
  for (let p = 0; p < 24; p++) {
    const th = rand() * Math.PI * 2;
    const r = 0.75 + Math.sqrt(rand()) * 4.15;
    patchCenters.push({
      x: Math.cos(th) * r,
      z: Math.sin(th) * r,
      spread: 0.45 + rand() * 0.75,
    });
  }

  let placed = 0;
  let attempts = 0;
  const maxAttempts = targetTufts * 10;

  while (placed < targetTufts && attempts < maxAttempts) {
    attempts++;
    let cx;
    let cz;

    // 72% grow in natural irregular patches across the meadow, 28% scatter freely across the lawn
    if (rand() < 0.72) {
      const pc = patchCenters[Math.floor(rand() * patchCenters.length)];
      const a = rand() * Math.PI * 2;
      const d = Math.pow(rand(), 0.7) * pc.spread;
      cx = pc.x + Math.cos(a) * d;
      cz = pc.z + Math.sin(a) * d;
    } else {
      const th = rand() * Math.PI * 2;
      const r = 0.58 + Math.sqrt(rand()) * 4.35;
      cx = Math.cos(th) * r;
      cz = Math.sin(th) * r;
    }

    if (!isClearOfFlowers(cx, cz)) continue;

    const r = Math.hypot(cx, cz);
    const th = Math.atan2(cz, cx);
    const shoreFactor = smoothstep(3.6, 4.9, r);
    const baseY = islandSurfaceY(Math.min(r, ISLAND_RADIUS * 0.96), th) - 0.02;

    const blades = 2 + Math.floor(rand() * (shoreFactor > 0.5 ? 5 : 4));
    const tint = rand();
    const cr = lerp(0.30, 0.45, tint);
    const cg = lerp(0.47, 0.61, tint);
    const cb = lerp(0.23, 0.31, tint);

    for (let b = 0; b < blades; b++) {
      const ox = (rand() - 0.5) * 0.22;
      const oz = (rand() - 0.5) * 0.22;
      const bx = cx + ox;
      const bz = cz + oz;
      // Shorter soft meadow grass across the middle lawn so visitor flowers stand clearly above it;
      // gently taller graceful grass near the shoreline and stones
      const minH = lerp(0.12, 0.22, shoreFactor);
      const maxAdd = lerp(0.12, 0.20, shoreFactor);
      const h = minH + rand() * maxAdd;
      addBlade(
        bx,
        bz,
        baseY,
        h,
        0.018 + rand() * 0.011,
        rand() * Math.PI * 2,
        0.045 + rand() * 0.085,
        cr,
        cg,
        cb
      );
    }

    placed++;
  }

  return mb.upload(gl);
}

function buildDistantHorizonAndIsletsMesh(gl, isLowPower) {
  const mb = new ChunkedMeshBuilder();

  // 3 Asymmetric Vietnamese Karst mountain ranges centered between both islands so they stay far on the horizon from both Island 1 and Namblee
  const zCenter = -9.9;
  const layers = [
    { radius: 56.0, baseH: 0.7, maxH: 7.2, phase: 0.7, layerId: 0.0 },
    { radius: 72.0, baseH: 1.2, maxH: 10.6, phase: 2.4, layerId: 0.5 },
    { radius: 90.0, baseH: 1.9, maxH: 14.5, phase: 4.1, layerId: 1.0 },
  ];
  const segs = isLowPower ? 64 : 96;

  for (let ri = 0; ri < layers.length; ri++) {
    const ly = layers[ri];
    mb.ensureCapacity((segs + 1) * 3);
    const botRow = [];
    const midRow = [];
    const topRow = [];
    for (let i = 0; i <= segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      const vista = smoothstep(
        -0.25,
        0.65,
        Math.sin(th * 2.0 + ly.phase) * 0.6 + Math.cos(th * 3.0 - ly.phase) * 0.4
      );
      const k1 = Math.pow(1.0 - Math.abs(Math.sin(th * 5.0 + ly.phase * 1.3)), 1.45);
      const k2 = Math.pow(1.0 - Math.abs(Math.cos(th * 9.0 - ly.phase * 0.8)), 1.6) * 0.55;
      const k3 = 0.5 + 0.5 * Math.sin(th * 14.0 + ly.phase * 2.1);
      const h = Math.max(
        0.05,
        ly.baseH * vista + (k1 * 0.62 + k2 * 0.28 + k3 * 0.1) * ly.maxH * (0.18 + 0.82 * vista)
      );

      const x = Math.cos(th) * ly.radius;
      const z = zCenter + Math.sin(th) * ly.radius;
      const nx = -Math.cos(th);
      const nz = -Math.sin(th);

      // Encode layerId in r and normalized height in g for dynamic time-of-day shading
      botRow.push(mb.addVertex(x, -0.45, z, nx, 0.25, nz, ly.layerId, 0.0, 0.0, 0.0));
      midRow.push(mb.addVertex(x * 0.96, h * 0.52, zCenter + Math.sin(th) * ly.radius * 0.96, nx, 0.45, nz, ly.layerId, 0.5, 0.0, 0.0));
      topRow.push(mb.addVertex(x, h, z, nx, 0.68, nz, ly.layerId, 1.0, 0.0, 0.0));
    }
    for (let i = 0; i < segs; i++) {
      mb.addTri(botRow[i], botRow[i + 1], midRow[i + 1]);
      mb.addTri(botRow[i], midRow[i + 1], midRow[i]);
      mb.addTri(midRow[i], midRow[i + 1], topRow[i + 1]);
      mb.addTri(midRow[i], topRow[i + 1], topRow[i]);
    }
  }

  return mb.upload(gl);
}

function buildLakeWaterMesh(gl) {
  const mb = new ChunkedMeshBuilder();
  const rings = [4.35, 4.95, 5.35, 5.85, 6.6, 8.2, 11.5, 17.5, 27.0, 42.0, 66.0, 92.0];
  const segs = 76;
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
// 4B. TWO-ISLAND PORTFOLIO WORLD: ETHEREAL PEACH-PETAL BRIDGE + NAMBLEE ZONE
// - Flat horizontal bridge with pillars, sculpted entirely from blush-pink pearl
//   & woven 3D peach petals with ethereal rim glow + 10 floating water lanterns
// - Spacious Namblee Island (R = 7.6) left clean & airy for future portfolio items,
//   currently hosting the Ivory Grand Piano + Wagasa umbrella resting on post
// =========================================================================
const NAMBLEE_Z = -19.8;
const NAMBLEE_R = 7.6;

function nambleeSurfaceY(r, ang) {
  const u = r / NAMBLEE_R;
  if (u >= 1.14) return -0.45;
  const dome = Math.cos(clamp(u, 0, 1.14) * Math.PI * 0.5) * 0.50 - 0.12;
  const rip =
    (Math.sin(ang * 3.0 + r * 0.5) * 0.018 +
      Math.cos(ang * 5.0 - r * 0.4) * 0.012) *
    (1 - smoothstep(0.6, 1.05, u));
  return dome + rip;
}

function buildLakeGrandPianoMesh(gl) {
  const mb = new ChunkedMeshBuilder();
  const rand = mulberry32(3039);
  const waterY = -0.15;

  const sampleB2 = (p0, p1, p2, p3, steps) => {
    const pts = [];
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const u = 1 - t;
      pts.push([
        u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
        u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
      ]);
    }
    return pts;
  };

  // weight encoding in Mode 7:
  //   < 0          : drifting peach petals swaying gently in the breeze
  //   0 .. 1.0     : matte to lacquered Fresnel sky-reflection (piano ivory & brass)
  //   1.05 .. 1.45 : ethereal pink-pearl rim aura (peach-petal bridge)
  //   > 1.5        : warm emissive paper/water lanterns (glows softly at dusk & night)
  const addBox = (cx, cy0, cz, sx, sy0, sz, col, topCol = null, weight = 0.05, tiltX = 0, tiltZ = 0, lYaw = 0) => {
    mb.ensureCapacity(24);
    const hx = sx * 0.5;
    const hy = sy0 * 0.5;
    const hz = sz * 0.5;
    const ctx = Math.cos(tiltX);
    const stx = Math.sin(tiltX);
    const ctz = Math.cos(tiltZ);
    const stz = Math.sin(tiltZ);
    const cyw = Math.cos(lYaw);
    const syw = Math.sin(lYaw);

    const xf = (x, y, z) => {
      const y1 = y * ctx - z * stx;
      const z1 = y * stx + z * ctx;
      const x2 = x * ctz - y1 * stz;
      const y2 = x * stz + y1 * ctz;
      const x3 = x2 * cyw - z1 * syw;
      const z3 = x2 * syw + z1 * cyw;
      return [cx + x3, cy0 + y2, cz + z3];
    };
    const nf = (x, y, z) => {
      const y1 = y * ctx - z * stx;
      const z1 = y * stx + z * ctx;
      const x2 = x * ctz - y1 * stz;
      const y2 = x * stz + y1 * ctz;
      return v3.norm([x2 * cyw - z1 * syw, y2, x2 * syw + z1 * cyw]);
    };

    const faces = [
      { n: [0, 1, 0], c: topCol || col, pts: [[-hx, hy, -hz], [hx, hy, -hz], [hx, hy, hz], [-hx, hy, hz]] },
      { n: [0, -1, 0], c: col, pts: [[-hx, -hy, hz], [hx, -hy, hz], [hx, -hy, -hz], [-hx, -hy, -hz]] },
      { n: [0, 0, 1], c: col, pts: [[-hx, -hy, hz], [-hx, hy, hz], [hx, hy, hz], [hx, -hy, hz]] },
      { n: [0, 0, -1], c: col, pts: [[hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz], [-hx, -hy, -hz]] },
      { n: [1, 0, 0], c: col, pts: [[hx, -hy, hz], [hx, hy, hz], [hx, hy, -hz], [hx, -hy, -hz]] },
      { n: [-1, 0, 0], c: col, pts: [[-hx, -hy, -hz], [-hx, hy, -hz], [-hx, hy, hz], [-hx, -hy, hz]] },
    ];
    for (let fi = 0; fi < faces.length; fi++) {
      const f = faces[fi];
      const wn = nf(f.n[0], f.n[1], f.n[2]);
      const idx = [];
      for (let pi = 0; pi < 4; pi++) {
        const wp = xf(f.pts[pi][0], f.pts[pi][1], f.pts[pi][2]);
        idx.push(mb.addVertex(wp[0], wp[1], wp[2], wn[0], wn[1], wn[2], f.c[0], f.c[1], f.c[2], weight));
      }
      mb.addTri(idx[0], idx[1], idx[2]);
      mb.addTri(idx[0], idx[2], idx[3]);
    }
  };

  const addLathe = (cx, cz, profile, segs, col, weight = 0.2) => {
    mb.ensureCapacity(profile.length * (segs + 1));
    const rings = [];
    for (let i = 0; i < profile.length; i++) {
      const [y, r] = profile[i];
      const ring = [];
      const dy = i < profile.length - 1 ? profile[i + 1][0] - y : y - profile[i - 1][0];
      const dr = i < profile.length - 1 ? profile[i + 1][1] - r : r - profile[i - 1][1];
      for (let j = 0; j <= segs; j++) {
        const a = (j / segs) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const wn = v3.norm([ca * dy, -dr, sa * dy]);
        ring.push(mb.addVertex(cx + ca * r, y, cz + sa * r, wn[0], wn[1], wn[2], col[0], col[1], col[2], weight));
      }
      rings.push(ring);
    }
    for (let i = 0; i < profile.length - 1; i++) {
      for (let j = 0; j < segs; j++) {
        mb.addTri(rings[i][j], rings[i + 1][j], rings[i + 1][j + 1]);
        mb.addTri(rings[i][j], rings[i + 1][j + 1], rings[i][j + 1]);
      }
    }
  };

  const addSculptedPetal = (cx, cy0, cz, len, wid, yaw, tiltX, colBase, colTip, weight = 0.08) => {
    mb.ensureCapacity(6);
    const cyw = Math.cos(yaw);
    const syw = Math.sin(yaw);
    const ctx = Math.cos(tiltX);
    const stx = Math.sin(tiltX);
    const map = (lx, ly, lz) => {
      const y1 = ly * ctx - lz * stx;
      const z1 = ly * stx + lz * ctx;
      return [cx + lx * cyw - z1 * syw, cy0 + y1, cz + lx * syw + z1 * cyw];
    };
    const p0 = map(0, 0, -len * 0.45);
    const pL = map(-wid * 0.52, len * 0.04, 0.05 * len);
    const pR = map(wid * 0.52, len * 0.04, 0.05 * len);
    const pM = map(0, len * 0.06, 0.18 * len);
    const pT = map(0, len * 0.02, len * 0.55);
    const i0 = mb.addVertex(p0[0], p0[1], p0[2], 0, 1, 0, colBase[0], colBase[1], colBase[2], weight);
    const iL = mb.addVertex(pL[0], pL[1], pL[2], -0.15, 0.98, 0, colTip[0], colTip[1], colTip[2], weight);
    const iR = mb.addVertex(pR[0], pR[1], pR[2], 0.15, 0.98, 0, colTip[0], colTip[1], colTip[2], weight);
    const iM = mb.addVertex(pM[0], pM[1], pM[2], 0, 1, 0, colTip[0], colTip[1], colTip[2], weight);
    const iT = mb.addVertex(pT[0], pT[1], pT[2], 0, 0.98, 0.15, 1.0, lerp(colTip[1], 0.94, 0.45), lerp(colTip[2], 0.97, 0.45), weight);
    mb.addTri(i0, iL, iM);
    mb.addTri(i0, iM, iR);
    mb.addTri(iL, iT, iM);
    mb.addTri(iM, iT, iR);
  };

  const addMiniBlossom = (pos, dir, scale, seed, hMix = 0.72) => {
    mb.ensureCapacity(24);
    const { up, right, fwd } = makeBasis(dir);
    const nSoft = v3.norm(v3.lerp(up, [0, 1, 0], 0.68));
    const cT = [lerp(0.86, 0.96, hMix), lerp(0.36, 0.48, hMix), lerp(0.52, 0.62, hMix)];
    const cM = [lerp(0.95, 1.0, hMix), lerp(0.62, 0.78, hMix), lerp(0.74, 0.86, hMix)];
    const cP = [1.0, lerp(0.80, 0.92, hMix), lerp(0.86, 0.96, hMix)];
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 + seed * 3.1;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rad = [right[0] * ca + fwd[0] * sa, right[1] * ca + fwd[1] * sa, right[2] * ca + fwd[2] * sa];
      const side = [-right[0] * sa + fwd[0] * ca, -right[1] * sa + fwd[1] * ca, -right[2] * sa + fwd[2] * ca];
      const pB = v3.add(pos, v3.scale(rad, 0.12 * scale));
      const pL = v3.add(pos, v3.add(v3.scale(rad, 0.62 * scale), v3.add(v3.scale(side, -0.44 * scale), v3.scale(up, 0.22 * scale))));
      const pR = v3.add(pos, v3.add(v3.scale(rad, 0.62 * scale), v3.add(v3.scale(side, 0.44 * scale), v3.scale(up, 0.22 * scale))));
      const pT = v3.add(pos, v3.add(v3.scale(rad, 1.02 * scale), v3.scale(up, 0.34 * scale)));
      const iB = mb.addVertex(pB[0], pB[1], pB[2], nSoft[0], nSoft[1], nSoft[2], cT[0], cT[1], cT[2], 0.04);
      const iL = mb.addVertex(pL[0], pL[1], pL[2], nSoft[0], nSoft[1], nSoft[2], cM[0], cM[1], cM[2], 0.04);
      const iR = mb.addVertex(pR[0], pR[1], pR[2], nSoft[0], nSoft[1], nSoft[2], cM[0], cM[1], cM[2], 0.04);
      const iT = mb.addVertex(pT[0], pT[1], pT[2], nSoft[0], nSoft[1], nSoft[2], cP[0], cP[1], cP[2], 0.04);
      mb.addTri(iB, iL, iR);
      mb.addTri(iL, iT, iR);
    }
  };

  // =========================================================================
  // 1. SPACIOUS NAMBLEE ISLAND (z = -19.8, R = 7.6 — clean & wide for future portfolio!)
  // =========================================================================
  const rings = 20;
  const segs = 44;
  const islGrid = [];
  mb.ensureCapacity((rings + 1) * (segs + 1));
  for (let i = 0; i <= rings; i++) {
    const u = (i / rings) * 1.12;
    const r = u * NAMBLEE_R;
    const row = [];
    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      const wx = Math.cos(a) * r;
      const wz = NAMBLEE_Z + Math.sin(a) * r;
      const y = nambleeSurfaceY(r, a);
      const sh = smoothstep(0.80, 1.02, u);
      const patch = 0.5 + 0.5 * Math.sin(wx * 0.55 + wz * 0.48);
      let cr = lerp(0.30, 0.40, patch);
      let cg = lerp(0.47, 0.57, patch);
      let cb = lerp(0.24, 0.30, patch);
      // Soft peach-blossom spring meadow tint unique to Namblee zone
      const blush = smoothstep(0.24, 0.80, patch) * (1 - sh) * 0.20;
      cr = lerp(cr, 0.68, blush);
      cg = lerp(cg, 0.56, blush);
      cb = lerp(cb, 0.54, blush);
      cr = lerp(cr, 0.64, sh * 0.8);
      cg = lerp(cg, 0.58, sh * 0.8);
      cb = lerp(cb, 0.46, sh * 0.8);
      row.push(mb.addVertex(wx, y, wz, 0, 1, 0, cr, cg, cb, 0.02));
    }
    islGrid.push(row);
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      mb.addTri(islGrid[i][j], islGrid[i + 1][j + 1], islGrid[i + 1][j]);
      mb.addTri(islGrid[i][j], islGrid[i][j + 1], islGrid[i + 1][j + 1]);
    }
  }

  // =========================================================================
  // 2. ETHEREAL PEACH-PETAL FLAT BRIDGE (z = -4.95 -> -12.65)
  // =========================================================================
  const zStart = -4.95;
  const zEnd = -12.65;
  const deckY = 0.24;
  const petalDeckTop = [0.99, 0.85, 0.90];
  const petalDeckSide = [0.93, 0.60, 0.72];
  const petalPillar = [0.90, 0.56, 0.69];
  const petalRail = [0.98, 0.78, 0.85];
  const bridgeGlowW = 1.15;

  const bridgeSteps = 24;
  for (let i = 0; i < bridgeSteps; i++) {
    const t = (i + 0.5) / bridgeSteps;
    const z = lerp(zStart, zEnd, t);
    const w = 1.56 + Math.pow(Math.abs(t - 0.5) * 2.0, 3.0) * 0.28;
    const shade = 0.96 + 0.04 * Math.sin(i * 1.9);
    const topC = [petalDeckTop[0] * shade, petalDeckTop[1] * shade, petalDeckTop[2] * shade];
    addBox(0, deckY, z, w, 0.075, 0.28, petalDeckSide, topC, bridgeGlowW);
  }

  const bLen = Math.abs(zEnd - zStart);
  const bMidZ = (zStart + zEnd) * 0.5;
  for (let si = -1; si <= 1; si += 2) {
    const rx = si * 0.80;
    addBox(rx, deckY - 0.02, bMidZ, 0.09, 0.13, bLen + 0.2, petalDeckSide, petalRail, bridgeGlowW);
    addBox(rx, deckY + 0.52, bMidZ, 0.055, 0.045, bLen + 0.1, petalRail, petalDeckTop, bridgeGlowW);
    addBox(rx, deckY + 0.28, bMidZ, 0.032, 0.028, bLen + 0.1, petalDeckSide, petalRail, bridgeGlowW);
  }

  const pillarFracs = [0.04, 0.27, 0.50, 0.73, 0.96];
  for (let pi = 0; pi < pillarFracs.length; pi++) {
    const pz = lerp(zStart, zEnd, pillarFracs[pi]);
    const isEnd = pi === 0 || pi === pillarFracs.length - 1;
    for (let si = -1; si <= 1; si += 2) {
      const px = si * 0.80;
      addLathe(px, pz, [[waterY - 0.12, 0.115], [waterY + 0.04, 0.098], [deckY - 0.04, 0.088], [deckY + 0.02, 0.105]], 10, petalPillar, bridgeGlowW);
      const postH = isEnd ? deckY + 0.74 : deckY + 0.62;
      addLathe(px, pz, [[deckY + 0.02, 0.055], [postH - 0.04, 0.048], [postH, 0.062], [postH + 0.04, 0.022]], 8, petalRail, bridgeGlowW);
      addMiniBlossom([px, postH + 0.05, pz], [si * 0.15, 1.0, 0], isEnd ? 0.16 : 0.12, pi + si, 0.82);
      for (let rp = 0; rp < 5; rp++) {
        const ra = (rp / 5) * 6.28318 + pi;
        addSculptedPetal(px + Math.cos(ra) * 0.18, waterY + 0.018, pz + Math.sin(ra) * 0.18, 0.14, 0.10, ra, 0.05, [0.92, 0.48, 0.62], [1.0, 0.82, 0.89], 0.1);
      }
    }
    addBox(0, deckY - 0.09, pz, 1.62, 0.08, 0.09, petalPillar, petalDeckSide, bridgeGlowW);
  }

  for (let i = 0; i < 180; i++) {
    const t = rand();
    const z = lerp(zStart + 0.15, zEnd - 0.15, t);
    const onRail = i > 130;
    const px = onRail ? (rand() < 0.5 ? -1 : 1) * (0.76 + (rand() - 0.5) * 0.18) : (rand() - 0.5) * 1.48;
    const py = onRail ? deckY + 0.25 + rand() * 0.34 : deckY + 0.042 + rand() * 0.015;
    const len = onRail ? 0.15 + rand() * 0.10 : 0.19 + rand() * 0.14;
    const isDeep = rand() > 0.58;
    const cB = isDeep ? [0.89, 0.38, 0.54] : [0.96, 0.60, 0.73];
    const cT = isDeep ? [0.98, 0.68, 0.79] : [1.0, 0.85, 0.91];
    addSculptedPetal(px, py, z, len, len * 0.72, rand() * 6.28, onRail ? (rand() - 0.5) * 0.7 : (rand() - 0.5) * 0.12, cB, cT, bridgeGlowW);
  }
  for (let i = 0; i < 22; i++) {
    const t = (i + 0.5) / 22;
    const z = lerp(zStart - 0.1, zEnd + 0.1, t);
    const side = i % 2 === 0 ? -1 : 1;
    addMiniBlossom([side * (0.78 + (rand() - 0.5) * 0.12), deckY + 0.44 + (rand() - 0.5) * 0.18, z], [side * 0.45, 0.85, 0], 0.12 + rand() * 0.05, rand(), 0.65 + rand() * 0.3);
  }

  // 10 Warm Glowing Water-Blossom Lanterns floating below BOTH sides of the bridge
  for (let i = 0; i < 10; i++) {
    const t = (i + 0.5) / 10;
    const z = lerp(zStart - 0.25, zEnd + 0.25, t);
    const side = i % 2 === 0 ? -1 : 1;
    const gx = side * (1.38 + (i % 3) * 0.28);
    addMiniBlossom([gx, waterY + 0.025, z], [0, 1, 0], 0.26, i * 0.85, 0.88);
    addLathe(gx, z, [[waterY + 0.045, 0.04], [waterY + 0.095, 0.075], [waterY + 0.155, 0.062], [waterY + 0.185, 0.015]], 10, [1.0, 0.84, 0.58], 2.0);
  }

  // =========================================================================
  // 3. HIGH-CRAFT IVORY GRAND PIANO (Maki-e Peach Blossom Lid) + PLANKED DECK + ANDON LANTERNS
  // =========================================================================
  const px0 = -2.35;
  const pz0 = NAMBLEE_Z + 0.35;
  const py0 = nambleeSurfaceY(Math.hypot(px0, pz0 - NAMBLEE_Z), Math.atan2(pz0 - NAMBLEE_Z, px0));
  // Ensure even the lower marble step clears the highest point of the gently domed Namblee meadow
  const baseY = py0 + 0.21;

  const bodySide = [0.91, 0.87, 0.81];
  const bodyTop = [0.96, 0.93, 0.88];
  const bodyShade = [0.83, 0.78, 0.71];
  const brass = [0.82, 0.67, 0.36];
  const brassBright = [0.90, 0.77, 0.48];
  const ivory = [0.98, 0.96, 0.92];
  const keyGap = [0.76, 0.71, 0.64];
  const feltRed = [0.64, 0.18, 0.28];
  const ebony = [0.13, 0.11, 0.12];
  const benchPad = [0.72, 0.42, 0.49];
  const benchPadHi = [0.78, 0.49, 0.56];
  const woodDark = [0.28, 0.20, 0.16];
  const woodMid = [0.40, 0.30, 0.22];
  const woodHi = [0.48, 0.37, 0.28];
  const lacquer = 0.82;

  // A. Modern Poetic Architectural Dais: 2-Tier Honed Ivory Travertine + Mist-Slate Reveal + Antique Brass Inlay
  // Clean museum-grade curves inspired by Kengo Kuma / Naoshima — elevates the ivory piano without visual clutter
  const deckR = 2.08;
  const stoneLowerSide = [0.76, 0.73, 0.69];
  const stoneUpperSide = [0.82, 0.79, 0.75];
  const stoneUpperTop = [0.92, 0.89, 0.85];
  const slateReveal = [0.36, 0.39, 0.43]; // subtle dark mist-slate shadow reveal between tiers

  // Lower architectural plinth (buried cleanly into sloped island grass so zero clipping)
  addLathe(
    px0,
    pz0,
    [
      [py0 - 0.16, deckR + 0.26],
      [baseY - 0.085, deckR + 0.26],
      [baseY - 0.075, deckR + 0.22],
      [baseY - 0.075, 0.02],
    ],
    44,
    stoneLowerSide,
    0.22
  );
  // Subtle recessed dark mist-slate shadow reveal ring (gives crisp modern floating-step look!)
  addLathe(
    px0,
    pz0,
    [
      [baseY - 0.075, deckR - 0.01],
      [baseY - 0.032, deckR - 0.01],
      [baseY - 0.032, 0.02],
    ],
    44,
    slateReveal,
    0.18
  );
  // Upper honed ivory-travertine main stage (beveled edge + soft satin stone sheen)
  addLathe(
    px0,
    pz0,
    [
      [baseY - 0.035, deckR + 0.02],
      [baseY - 0.008, deckR + 0.02],
      [baseY, deckR - 0.02],
      [baseY, 0.02],
    ],
    44,
    stoneUpperSide,
    0.24
  );
  // Crisp top honed travertine surface cap with delicate warm-cream tone
  addLathe(
    px0,
    pz0,
    [
      [baseY + 0.001, deckR - 0.03],
      [baseY + 0.004, deckR - 0.03],
      [baseY + 0.004, 0.01],
    ],
    44,
    stoneUpperTop,
    0.26
  );
  // Ultra-slim double antique-brass architectural inlay rings flush on the stone terrace
  addLathe(
    px0,
    pz0,
    [
      [baseY + 0.004, deckR - 0.09],
      [baseY + 0.008, deckR - 0.09],
      [baseY + 0.008, deckR - 0.125],
      [baseY + 0.004, deckR - 0.125],
    ],
    44,
    brass,
    0.84
  );
  addLathe(
    px0,
    pz0,
    [
      [baseY + 0.004, deckR - 0.18],
      [baseY + 0.007, deckR - 0.18],
      [baseY + 0.007, deckR - 0.198],
      [baseY + 0.004, deckR - 0.198],
    ],
    44,
    brassBright,
    0.84
  );

  const outline = [
    [-0.74, 0.56],
    [-0.74, -0.52],
    ...sampleB2([-0.74, -0.52], [-0.74, -1.28], [-0.08, -1.42], [0.22, -1.16], 10),
    ...sampleB2([0.22, -1.16], [0.46, -0.94], [0.34, -0.46], [0.54, -0.14], 10),
    ...sampleB2([0.54, -0.14], [0.68, 0.08], [0.74, 0.28], [0.74, 0.56], 6),
    [0.74, 0.56],
  ];

  const lidTilt = 0.52;
  const lidHingeY = baseY + 1.055;

  const addPianoExtruded = (pts, yBot, yTop, sCol, tCol, gloss, tilt = 0) => {
    const n = pts.length;
    mb.ensureCapacity(n * 8 + 4);
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    const hx = -0.74;
    const hy = yBot;
    const mapP = (x, y, z) =>
      tilt === 0
        ? [px0 + x, y, pz0 + z]
        : [px0 + hx + (x - hx) * ct - (y - hy) * st, hy + (x - hx) * st + (y - hy) * ct, pz0 + z];
    const mapN = (nx, ny, nz) =>
      tilt === 0 ? [nx, ny, nz] : v3.norm([nx * ct - ny * st, nx * st + ny * ct, nz]);

    let cx = 0;
    let cz = 0;
    for (let i = 0; i < n; i++) {
      cx += pts[i][0];
      cz += pts[i][1];
    }
    cx /= n;
    cz /= n;

    const nT = mapN(0, 1, 0);
    const nB = mapN(0, -1, 0);
    const pTC = mapP(cx, yTop, cz);
    const pBC = mapP(cx, yBot, cz);
    const iTC = mb.addVertex(pTC[0], pTC[1], pTC[2], nT[0], nT[1], nT[2], tCol[0], tCol[1], tCol[2], gloss);
    const iBC = mb.addVertex(pBC[0], pBC[1], pBC[2], nB[0], nB[1], nB[2], sCol[0], sCol[1], sCol[2], gloss * 0.6);

    const tR = [];
    const bR = [];
    for (let i = 0; i < n; i++) {
      const ptT = mapP(pts[i][0], yTop, pts[i][1]);
      const ptB = mapP(pts[i][0], yBot, pts[i][1]);
      tR.push(mb.addVertex(ptT[0], ptT[1], ptT[2], nT[0], nT[1], nT[2], tCol[0], tCol[1], tCol[2], gloss));
      bR.push(mb.addVertex(ptB[0], ptB[1], ptB[2], nB[0], nB[1], nB[2], sCol[0], sCol[1], sCol[2], gloss * 0.6));
    }
    for (let i = 0; i < n; i++) {
      const nx = (i + 1) % n;
      mb.addTri(iTC, tR[nx], tR[i]);
      mb.addTri(iBC, bR[i], bR[nx]);

      const ex = pts[nx][0] - pts[i][0];
      const ez = pts[nx][1] - pts[i][1];
      const sn = mapN(ez, 0, -ex);
      const a = mapP(pts[i][0], yBot, pts[i][1]);
      const b = mapP(pts[nx][0], yBot, pts[nx][1]);
      const c = mapP(pts[nx][0], yTop, pts[nx][1]);
      const d = mapP(pts[i][0], yTop, pts[i][1]);
      const ia = mb.addVertex(a[0], a[1], a[2], sn[0], sn[1], sn[2], sCol[0], sCol[1], sCol[2], gloss);
      const ib = mb.addVertex(b[0], b[1], b[2], sn[0], sn[1], sn[2], sCol[0], sCol[1], sCol[2], gloss);
      const ic = mb.addVertex(c[0], c[1], c[2], sn[0], sn[1], sn[2], sCol[0], sCol[1], sCol[2], gloss);
      const id = mb.addVertex(d[0], d[1], d[2], sn[0], sn[1], sn[2], sCol[0], sCol[1], sCol[2], gloss);
      mb.addTri(ia, ib, ic);
      mb.addTri(ia, ic, id);
    }
  };

  // B. Sculpted 3-tier Grand Piano Rim (beveled moldings + golden harp + criss-cross strings)
  addPianoExtruded(outline.map(([x, z]) => [x * 1.015, z * 1.015]), baseY + 0.71, baseY + 0.745, brass, brassBright, 0.88, 0);
  addPianoExtruded(outline, baseY + 0.745, baseY + 1.02, bodySide, bodyShade, lacquer, 0);
  addPianoExtruded(outline.map(([x, z]) => [x * 1.012, z * 1.012]), baseY + 1.02, baseY + 1.048, bodyTop, brass, 0.85, 0);
  addPianoExtruded(outline.map(([x, z]) => [x * 0.88, z * 0.88 - 0.02]), baseY + 1.03, baseY + 1.055, [0.56, 0.38, 0.24], [0.64, 0.44, 0.28], 0.32, 0);
  addPianoExtruded(outline.map(([x, z]) => [x * 0.78, z * 0.78 - 0.05]), baseY + 1.055, baseY + 1.075, brass, brassBright, 0.82, 0);
  for (let s = 0; s < 12; s++) {
    const t = s / 11;
    const sx = lerp(-0.48, 0.44, t);
    const sLen = lerp(1.32, 0.56, t);
    addBox(px0 + sx, baseY + 1.082, pz0 + 0.32 - sLen * 0.5, 0.007, 0.005, sLen, [0.92, 0.84, 0.62], null, 0.85);
  }
  for (let s = 0; s < 4; s++) {
    addBox(px0 - 0.18 + s * 0.06, baseY + 1.090, pz0 - 0.32, 0.009, 0.005, 1.18, [0.76, 0.46, 0.28], null, 0.8, 0, 0, -0.34);
  }

  // C. Open Grand Lid with Beveled Rim (weight = 0.96 triggers soft painterly sakura-silk veining in fragment shader!)
  addPianoExtruded(outline, lidHingeY, lidHingeY + 0.042, bodyShade, bodyTop, 0.96, lidTilt);
  // Slender brass prop stick + hinge accents
  addBox(px0 + 0.38, baseY + 1.36, pz0 + 0.10, 0.020, 0.66, 0.020, brass, brassBright, 0.90, 0, -0.22);
  addBox(px0 - 0.74, baseY + 1.055, pz0 + 0.18, 0.032, 0.024, 0.08, brass, brassBright, 0.88);
  addBox(px0 - 0.74, baseY + 1.055, pz0 - 0.48, 0.032, 0.024, 0.08, brass, brassBright, 0.88);

  // D. Detailed Keybed, Sculpted Cheeks, Crisp White Key Dividers & 20 Ebony Black Keys
  addBox(px0, baseY + 0.715, pz0 + 0.70, 1.48, 0.085, 0.36, bodySide, brass, lacquer);
  addBox(px0 - 0.695, baseY + 0.805, pz0 + 0.70, 0.088, 0.13, 0.36, bodySide, bodyTop, lacquer);
  addBox(px0 + 0.695, baseY + 0.805, pz0 + 0.70, 0.088, 0.13, 0.36, bodySide, bodyTop, lacquer);
  addBox(px0, baseY + 0.915, pz0 + 0.54, 1.30, 0.145, 0.028, bodySide, bodyTop, lacquer, -0.18);
  addBox(px0, baseY + 0.785, pz0 + 0.71, 1.30, 0.044, 0.30, ivory, [0.99, 0.98, 0.95], 0.45);
  // Crisp thin key-gap dividers across the white keys so it reads as a real piano, not a flat bar!
  for (let k = 1; k < 28; k++) {
    const kx = -0.64 + (k / 28) * 1.28;
    addBox(px0 + kx, baseY + 0.808, pz0 + 0.71, 0.004, 0.004, 0.295, keyGap, keyGap, 0.1);
  }
  addBox(px0, baseY + 0.812, pz0 + 0.562, 1.30, 0.018, 0.024, feltRed, feltRed, 0.05);
  const blackSlots = [0, 1, 3, 4, 5, 7, 8, 10, 11, 12, 14, 15, 17, 18, 19, 21, 22, 24, 25, 26];
  for (let i = 0; i < blackSlots.length; i++) {
    const bx = -0.60 + (blackSlots[i] / 27) * 1.20;
    addBox(px0 + bx, baseY + 0.822, pz0 + 0.645, 0.024, 0.036, 0.165, ebony, [0.20, 0.18, 0.19], 0.55);
  }
  // Sculpted Music Desk + Open Sheet Music with delicate ink staff lines
  addBox(px0, baseY + 1.12, pz0 + 0.44, 0.76, 0.22, 0.016, brass, brassBright, 0.75, -0.26);
  addBox(px0 - 0.13, baseY + 1.14, pz0 + 0.46, 0.23, 0.27, 0.008, ivory, ivory, 0.08, -0.26, 0.05, 0.08);
  addBox(px0 + 0.13, baseY + 1.14, pz0 + 0.46, 0.23, 0.27, 0.008, ivory, ivory, 0.08, -0.26, -0.05, -0.08);
  for (let ln = 0; ln < 4; ln++) {
    const ly = baseY + 1.07 + ln * 0.045;
    addBox(px0 - 0.13, ly, pz0 + 0.478 - ln * 0.012, 0.17, 0.005, 0.004, [0.48, 0.42, 0.38], null, 0.05, -0.26, 0.05, 0.08);
    addBox(px0 + 0.13, ly, pz0 + 0.478 - ln * 0.012, 0.17, 0.005, 0.004, [0.48, 0.42, 0.38], null, 0.05, -0.26, -0.05, -0.08);
  }

  // E. Classical Steinway-Style Turned Legs with Brass Collar & Casters
  const legProf = [
    [baseY, 0.024],
    [baseY + 0.04, 0.034],
    [baseY + 0.09, 0.040],
    [baseY + 0.15, 0.036],
    [baseY + 0.46, 0.056],
    [baseY + 0.62, 0.064],
    [baseY + 0.66, 0.084],
    [baseY + 0.72, 0.080],
  ];
  const legPos = [[-0.56, 0.48], [0.56, 0.48], [-0.24, -1.08]];
  for (let i = 0; i < legPos.length; i++) {
    addLathe(px0 + legPos[i][0], pz0 + legPos[i][1], legProf, 12, bodySide, lacquer * 0.85);
    addLathe(px0 + legPos[i][0], pz0 + legPos[i][1], [[baseY, 0.030], [baseY + 0.075, 0.042]], 10, brass, 0.92);
  }
  addLathe(px0 - 0.085, pz0 + 0.26, [[baseY + 0.10, 0.017], [baseY + 0.72, 0.021]], 7, bodySide, lacquer);
  addLathe(px0 + 0.085, pz0 + 0.26, [[baseY + 0.10, 0.017], [baseY + 0.72, 0.021]], 7, bodySide, lacquer);
  addBox(px0, baseY + 0.11, pz0 + 0.26, 0.26, 0.062, 0.078, bodySide, brass, lacquer);
  for (let i = -1; i <= 1; i++) {
    addBox(px0 + i * 0.065, baseY + 0.10, pz0 + 0.34, 0.022, 0.016, 0.10, brass, brassBright, 0.92);
  }

  // F. Sculpted Piano Bench with Beveled Tufted Cushion + Brass Trim + Turned Tapered Legs
  const bz = pz0 + 1.32;
  const byaw = 0.12;
  addBox(px0 + 0.05, baseY + 0.495, bz, 0.74, 0.052, 0.33, benchPad, benchPadHi, 0.15, 0, 0, byaw);
  addBox(px0 + 0.05, baseY + 0.455, bz, 0.79, 0.036, 0.37, benchPad, benchPad, 0.12, 0, 0, byaw);
  addBox(px0 + 0.05, baseY + 0.415, bz, 0.80, 0.052, 0.38, bodySide, brass, lacquer, 0, 0, byaw);
  const bLegProf = [[baseY, 0.018], [baseY + 0.05, 0.022], [baseY + 0.24, 0.028], [baseY + 0.41, 0.036]];
  const bOffs = [[-0.32, -0.14], [0.32, -0.14], [-0.32, 0.14], [0.32, 0.14]];
  for (let i = 0; i < bOffs.length; i++) {
    const [ox, oz] = bOffs[i];
    const lx = px0 + 0.05 + ox * Math.cos(byaw) - oz * Math.sin(byaw);
    const lz = bz + ox * Math.sin(byaw) + oz * Math.cos(byaw);
    addLathe(lx, lz, bLegProf, 8, bodySide, lacquer * 0.8);
    addLathe(lx, lz, [[baseY, 0.021], [baseY + 0.045, 0.024]], 8, brass, 0.9);
  }

  // G. Traditional Peach-Silk Paper Umbrella (Wagasa) leaning cleanly against a wooden post by the bench
  const postX = px0 + 1.12;
  const postZ = bz + 0.12;
  addLathe(postX, postZ, [[baseY - 0.02, 0.064], [baseY + 0.56, 0.054], [baseY + 0.59, 0.036]], 9, woodDark, 0.06);
  const uFoot = [px0 + 0.68, baseY + 0.008, bz - 0.16];
  const uLean = [postX - 0.05, baseY + 0.52, postZ - 0.05];
  const uDir = v3.norm(v3.sub(uLean, uFoot));
  const uTop = v3.add(uFoot, v3.scale(uDir, 1.04));
  const uMid = v3.add(uFoot, v3.scale(uDir, 0.52));
  const uBasis = makeBasis(uDir);
  const addCylAlong = (a, b, r0, r1, col, wgt) => {
    const cSegs = 7;
    mb.ensureCapacity((cSegs + 1) * 2);
    const d = v3.norm(v3.sub(b, a));
    const bs = makeBasis(d);
    const rA = [];
    const rB = [];
    for (let i = 0; i <= cSegs; i++) {
      const ang = (i / cSegs) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const n = [bs.right[0] * ca + bs.fwd[0] * sa, bs.right[1] * ca + bs.fwd[1] * sa, bs.right[2] * ca + bs.fwd[2] * sa];
      rA.push(mb.addVertex(a[0] + n[0] * r0, a[1] + n[1] * r0, a[2] + n[2] * r0, n[0], n[1], n[2], col[0], col[1], col[2], wgt));
      rB.push(mb.addVertex(b[0] + n[0] * r1, b[1] + n[1] * r1, b[2] + n[2] * r1, n[0], n[1], n[2], col[0], col[1], col[2], wgt));
    }
    for (let i = 0; i < cSegs; i++) {
      mb.addTri(rA[i], rB[i], rB[i + 1]);
      mb.addTri(rA[i], rB[i + 1], rA[i + 1]);
    }
  };
  addCylAlong(uFoot, v3.add(uTop, v3.scale(uDir, 0.09)), 0.015, 0.012, [0.58, 0.44, 0.24], 0.14);
  addCylAlong(uFoot, v3.add(uFoot, v3.scale(uDir, 0.15)), 0.022, 0.020, woodDark, 0.12);
  const domeApex = v3.add(uTop, v3.scale(uDir, 0.045));
  const domeRimCenter = v3.add(uTop, v3.scale(uDir, -0.18));
  const ribs = 16;
  mb.ensureCapacity(ribs * 4 + 4);
  const iApex = mb.addVertex(domeApex[0], domeApex[1], domeApex[2], uDir[0], uDir[1], uDir[2], 0.97, 0.91, 0.86, 0.14);
  const rimIdx = [];
  for (let i = 0; i <= ribs; i++) {
    const a = (i / ribs) * Math.PI * 2;
    const radV = [uBasis.right[0] * Math.cos(a) + uBasis.fwd[0] * Math.sin(a), uBasis.right[1] * Math.cos(a) + uBasis.fwd[1] * Math.sin(a), uBasis.right[2] * Math.cos(a) + uBasis.fwd[2] * Math.sin(a)];
    const pt = v3.add(domeRimCenter, v3.scale(radV, 0.62));
    const col = i % 2 === 0 ? [0.91, 0.52, 0.62] : [0.95, 0.66, 0.74];
    rimIdx.push(mb.addVertex(pt[0], pt[1], pt[2], uDir[0], uDir[1], uDir[2], col[0], col[1], col[2], 0.14));
  }
  for (let i = 0; i < ribs; i++) {
    mb.addTri(iApex, rimIdx[i + 1], rimIdx[i]);
  }
  const strutHub = v3.add(uMid, v3.scale(uDir, 0.22));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const radV = [uBasis.right[0] * Math.cos(a) + uBasis.fwd[0] * Math.sin(a), uBasis.right[1] * Math.cos(a) + uBasis.fwd[1] * Math.sin(a), uBasis.right[2] * Math.cos(a) + uBasis.fwd[2] * Math.sin(a)];
    addCylAlong(strutHub, v3.add(domeRimCenter, v3.scale(radV, 0.51)), 0.005, 0.004, [0.56, 0.42, 0.24], 0.1);
  }

  // H. Sculpted Japanese Andon Wooden Garden Lanterns (4-post frame + sloped roof + warm paper core)
  // Positioned cleanly ON the deck surface or OUTSIDE the deck on the lawn — zero clipping into terrain!
  const addAndonLantern = (lx, lyBase, lz, sc = 1.0) => {
    const bw = 0.22 * sc;
    const h = 0.42 * sc;
    // Wooden plinth base buried slightly (-0.05) so it sits solidly on sloped grass or flat deck
    addBox(lx, lyBase + 0.02 * sc, lz, bw * 1.18, 0.10 * sc, bw * 1.18, woodDark, woodMid, 0.06);
    // Warm glowing paper core inside the wooden frame (weight = 2.0!)
    addBox(lx, lyBase + 0.07 * sc + h * 0.46, lz, bw * 0.76, h * 0.86, bw * 0.76, [1.0, 0.86, 0.58], [1.0, 0.90, 0.66], 2.0);
    // 4 slender dark wooden corner posts + mid lattice bars
    const pOff = bw * 0.45;
    for (let sx = -1; sx <= 1; sx += 2) {
      for (let sz = -1; sz <= 1; sz += 2) {
        addBox(lx + sx * pOff, lyBase + 0.07 * sc + h * 0.48, lz + sz * pOff, 0.026 * sc, h * 0.96, 0.026 * sc, woodDark, woodDark, 0.06);
      }
    }
    addBox(lx, lyBase + 0.07 * sc + h * 0.48, lz, bw * 0.96, 0.022 * sc, bw * 0.96, woodDark, woodDark, 0.06);
    // Layered pitched pagoda-style wooden cap roof + brass finial
    const roofY = lyBase + 0.07 * sc + h;
    addBox(lx, roofY + 0.015 * sc, lz, bw * 1.38, 0.036 * sc, bw * 1.38, woodDark, woodMid, 0.08);
    addBox(lx, roofY + 0.052 * sc, lz, bw * 0.88, 0.042 * sc, bw * 0.88, woodMid, woodHi, 0.08);
    addLathe(lx, lz, [[roofY + 0.07 * sc, 0.032 * sc], [roofY + 0.115 * sc, 0.012 * sc]], 8, brass, 0.85);
  };

  // 2 Andon lanterns standing cleanly right on the circular wooden terrace (at baseY, never clipped!)
  addAndonLantern(px0 - 1.44, baseY, pz0 + 1.02, 0.86);
  addAndonLantern(px0 + 1.44, baseY, pz0 - 0.96, 0.82);

  // 4 Garden Andon lanterns placed cleanly around the spacious Namblee meadow perimeter
  const meadowLanterns = [
    [3.8, NAMBLEE_Z + 3.2, 0.98],
    [4.6, NAMBLEE_Z - 1.8, 0.94],
    [0.2, NAMBLEE_Z - 5.2, 0.96],
    [-4.8, NAMBLEE_Z - 2.4, 0.94],
  ];
  for (let i = 0; i < meadowLanterns.length; i++) {
    const [lx, lz, sc] = meadowLanterns[i];
    const ly = nambleeSurfaceY(Math.hypot(lx, lz - NAMBLEE_Z), Math.atan2(lz - NAMBLEE_Z, lx));
    addAndonLantern(lx, ly, lz, sc);
  }

  // Subtle fallen peach petals across Namblee meadow + drifting ethereal petals above bridge & Namblee
  for (let i = 0; i < 55; i++) {
    const a = rand() * 6.28318;
    const r = Math.pow(rand(), 0.72) * (NAMBLEE_R - 0.9);
    const fx = Math.cos(a) * r;
    const fz = NAMBLEE_Z + Math.sin(a) * r;
    const fy = nambleeSurfaceY(r, a) + 0.015;
    addSculptedPetal(fx, fy, fz, 0.11, 0.075, rand() * 6.28, 0.05, [0.95, 0.56, 0.70], [1.0, 0.84, 0.90], 0.05);
  }
  for (let i = 0; i < 48; i++) {
    const onBridge = i < 30;
    const pz = onBridge ? lerp(zStart, zEnd, rand()) : NAMBLEE_Z + (rand() - 0.5) * 11.5;
    const px = onBridge ? (rand() - 0.5) * 3.4 : (rand() - 0.5) * 11.5;
    const py = onBridge ? 0.12 + rand() * 1.55 : 0.55 + rand() * 2.2;
    const len = 0.085 + rand() * 0.055;
    addSculptedPetal(px, py, pz, len, len * 0.68, rand() * 6.28, (rand() - 0.5) * 1.3, [0.96, 0.60, 0.73], [1.0, 0.88, 0.93], -(0.45 + rand() * 0.55));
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

// Painterly 5-petal Peach Blossom with Zelda/Ghibli canopy normal transfer & height gradient
function addPeachBlossom(mb, pos, dir, clusterCenter, scale, shadeSeed, swayW, heightMix = 0.55) {
  mb.ensureCapacity(24);
  const { up, right, fwd } = makeBasis(dir);
  const padDir = v3.norm(v3.add(v3.sub(pos, clusterCenter), [0, 0.35, 0]));
  const blendNorm = (geoN) => v3.norm(v3.lerp(geoN, padDir, 0.72));

  // Color gradient by canopy height: deeper plum-rose underneath -> luminous pastel peach-cream on top
  const throatCol = [
    lerp(0.84, 0.94, heightMix),
    lerp(0.32, 0.44, heightMix),
    lerp(0.48, 0.58, heightMix),
  ];
  const midCol = [
    lerp(0.92, 1.0, heightMix) * lerp(0.95, 1.02, shadeSeed),
    lerp(0.56, 0.76, heightMix) * lerp(0.94, 1.03, shadeSeed),
    lerp(0.68, 0.84, heightMix) * lerp(0.96, 1.02, shadeSeed),
  ];
  const tipCol = [
    lerp(0.98, 1.0, heightMix),
    lerp(0.76, 0.92, heightMix),
    lerp(0.84, 0.95, heightMix),
  ];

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

    const geoN = v3.norm(v3.lerp(up, rad, 0.32));
    const n0 = blendNorm(up);
    const nOuter = blendNorm(geoN);

    const pBase = v3.add(pos, v3.scale(rad, 0.12 * scale));
    const pLeft = v3.add(
      pos,
      v3.add(
        v3.scale(rad, 0.62 * scale),
        v3.add(v3.scale(side, -0.44 * scale), v3.scale(up, 0.22 * scale))
      )
    );
    const pRight = v3.add(
      pos,
      v3.add(
        v3.scale(rad, 0.62 * scale),
        v3.add(v3.scale(side, 0.44 * scale), v3.scale(up, 0.22 * scale))
      )
    );
    const pTip = v3.add(
      pos,
      v3.add(v3.scale(rad, 1.02 * scale), v3.scale(up, 0.34 * scale))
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
  const s0 = v3.add(pos, v3.add(v3.scale(right, 0.13 * scale), v3.scale(up, 0.08 * scale)));
  const s1 = v3.add(pos, v3.add(v3.scale(fwd, 0.13 * scale), v3.scale(up, 0.08 * scale)));
  const s2 = v3.add(pos, v3.add(v3.scale(right, -0.13 * scale), v3.scale(up, 0.08 * scale)));

  const iTop = mb.addVertex(sTop[0], sTop[1], sTop[2], nC[0], nC[1], nC[2], 0.99, 0.82, 0.28, swayW);
  const i0 = mb.addVertex(s0[0], s0[1], s0[2], nC[0], nC[1], nC[2], 0.95, 0.58, 0.16, swayW);
  const i1 = mb.addVertex(s1[0], s1[1], s1[2], nC[0], nC[1], nC[2], 0.95, 0.58, 0.16, swayW);
  const i2 = mb.addVertex(s2[0], s2[1], s2[2], nC[0], nC[1], nC[2], 0.95, 0.58, 0.16, swayW);
  mb.addTri(i0, i1, iTop);
  mb.addTri(i1, i2, iTop);
  mb.addTri(i2, i0, iTop);
}

// Graceful Arched Spring-Jade Peach Leaf with soft upward-blended normal
function addPeachLeaf(mb, pos, dir, length, width, shadeSeed, swayW) {
  mb.ensureCapacity(6);
  const { up, right, fwd } = makeBasis(dir);

  const pMid = v3.add(pos, v3.add(v3.scale(up, length * 0.48), v3.scale(fwd, length * 0.08)));
  const pL = v3.add(pMid, v3.scale(right, -width * 0.55));
  const pR = v3.add(pMid, v3.scale(right, width * 0.55));
  const pTip = v3.add(pos, v3.add(v3.scale(up, length), v3.scale(fwd, -length * 0.08)));

  const nSoft = v3.norm(v3.lerp(fwd, [0, 1, 0], 0.68));
  const baseC = [lerp(0.22, 0.28, shadeSeed), lerp(0.46, 0.54, shadeSeed), lerp(0.20, 0.24, shadeSeed)];
  const midC = [lerp(0.32, 0.42, shadeSeed), lerp(0.62, 0.72, shadeSeed), lerp(0.26, 0.32, shadeSeed)];
  const tipC = [lerp(0.46, 0.58, shadeSeed), lerp(0.74, 0.84, shadeSeed), lerp(0.32, 0.38, shadeSeed)];

  const v0 = mb.addVertex(pos[0], pos[1], pos[2], nSoft[0], nSoft[1], nSoft[2], baseC[0], baseC[1], baseC[2], swayW);
  const vL = mb.addVertex(pL[0], pL[1], pL[2], nSoft[0], nSoft[1], nSoft[2], midC[0], midC[1], midC[2], swayW);
  const vR = mb.addVertex(pR[0], pR[1], pR[2], nSoft[0], nSoft[1], nSoft[2], midC[0], midC[1], midC[2], swayW);
  const vT = mb.addVertex(pTip[0], pTip[1], pTip[2], nSoft[0], nSoft[1], nSoft[2], tipC[0], tipC[1], tipC[2], swayW);

  mb.addTri(v0, vL, vR);
  mb.addTri(vL, vT, vR);
}

// Rosette of 2-4 leaves sprouting directly from a branch node (natural & zero floating)
function addLeafRosette(mb, nodePos, branchTan, count, scale, rand, swayW) {
  const { right, fwd } = makeBasis(branchTan);
  const baseAng = rand() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    const a = baseAng + (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.45;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const out = [
      right[0] * ca + fwd[0] * sa,
      right[1] * ca + fwd[1] * sa,
      right[2] * ca + fwd[2] * sa,
    ];
    const lDir = v3.norm([
      branchTan[0] * 0.42 + out[0] * 0.82,
      branchTan[1] * 0.32 + out[1] * 0.35 + 0.28 + rand() * 0.25,
      branchTan[2] * 0.42 + out[2] * 0.82,
    ]);
    const lLen = (0.14 + rand() * 0.07) * scale;
    const lWid = (0.052 + rand() * 0.022) * scale;
    addPeachLeaf(mb, nodePos, lDir, lLen, lWid, rand(), swayW);
  }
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

// 4 Cohesive Botanical Visitor Flowers (harmonized with "Hồ Sương Mùa Xuân", luminous in all 4 moods):
// 0: Trà Sứ Kem (Ivory-Cream Camellia — 3-tier cupped petals, honey core)
// 1: Cúc Nắng Mật (Honey-Butter Daisy — 9 slender gently-arched petals, warm amber center)
// 2: Lưu Ly Sương (Misty Periwinkle — 5 broad soft-pastel sky-blue petals, luminous ivory eye)
// 3: Mai Anh Thảo Phấn (Blush-Apricot Cup — 6 cupped 2-tier tulip-like blossoms echoing the peach tree)
function addBotanicalVisitorFlower(mb, x, y, z, scale, rotSeed, flowerType, isMine, isLowPower) {
  const swayW = 0.30;
  const tiltMag = flowerType === 2 ? 0.18 : 0.13;
  const tiltVec = [Math.cos(rotSeed) * tiltMag, 1.0, Math.sin(rotSeed) * tiltMag];
  const stemH = (flowerType === 3 ? 0.42 : flowerType === 1 ? 0.40 : 0.37) * scale;

  const p0 = [x, y - 0.02, z];
  const p1 = [x + Math.cos(rotSeed) * 0.024 * scale, y + stemH * 0.35, z + Math.sin(rotSeed) * 0.024 * scale];
  const p2 = [x - Math.cos(rotSeed) * 0.01 * scale, y + stemH * 0.70, z - Math.sin(rotSeed) * 0.01 * scale];
  const p3 = [x + Math.cos(rotSeed) * 0.028 * scale, y + stemH, z + Math.sin(rotSeed) * 0.028 * scale];

  addSplineTube(mb, p0, p1, p2, p3, 0.020 * scale, 0.012 * scale, 4, 5, {
    colStart: [0.16, 0.34, 0.18],
    colEnd: [0.26, 0.48, 0.24],
    swayBase: 0.0,
    swayTip: swayW,
  });

  // Two soft sage-emerald botanical leaves
  addPeachLeaf(mb, [x, y + stemH * 0.28, z], [Math.cos(rotSeed), 0.38, Math.sin(rotSeed)], 0.24 * scale, 0.105 * scale, 0.22, swayW * 0.45);
  addPeachLeaf(mb, [x, y + stemH * 0.44, z], [-Math.cos(rotSeed + 0.5), 0.42, -Math.sin(rotSeed + 0.5)], 0.21 * scale, 0.095 * scale, 0.26, swayW * 0.50);

  const { up, right, fwd } = makeBasis(tiltVec);
  const headOrigin = p3;
  const cols = isLowPower ? 3 : 4;
  const rows = isLowPower ? 4 : 5;
  const mineLift = isMine ? 0.04 : 0.0;

  // Delicate 5-sepal calyx under blossom
  for (let s = 0; s < 5; s++) {
    const ang = (s / 5) * Math.PI * 2 + 0.3;
    const rad = v3.add(v3.scale(right, Math.cos(ang)), v3.scale(fwd, Math.sin(ang)));
    const side = v3.add(v3.scale(right, -Math.sin(ang)), v3.scale(fwd, Math.cos(ang)));
    addCurvedSurface(mb, 2, 2, swayW, (u, v) => {
      const w = 0.20 * scale * 0.22 * (1 - v * 0.85);
      const reach = 0.20 * scale * 0.58 * v;
      const lift = -0.02 * scale * Math.sin(v * Math.PI * 0.7);
      const pos = v3.add(headOrigin, v3.add(v3.scale(rad, reach), v3.add(v3.scale(side, u * w), v3.scale(up, lift))));
      return { pos, col: v3.lerp([0.16, 0.34, 0.18], [0.28, 0.48, 0.24], v) };
    });
  }

  if (flowerType === 0) {
    // 0: Trà Sứ Kem (Ivory-Cream Camellia — luminous pearl-ivory blossoms)
    const tiers = [
      { count: 4, len: 0.16 * scale, maxW: 0.13 * scale, cupH: 0.13 * scale, cupIn: 0.42, rot: rotSeed },
      { count: 5, len: 0.22 * scale, maxW: 0.16 * scale, cupH: 0.10 * scale, cupIn: 0.22, rot: rotSeed + 0.52 },
      { count: 6, len: 0.265 * scale, maxW: 0.18 * scale, cupH: 0.06 * scale, cupIn: 0.08, rot: rotSeed + 0.26 },
    ];
    const cBase = [0.89, 0.78, 0.67];
    const cMid = [0.97, 0.93, 0.86];
    const cRim = [1.0, 0.99, 0.95];

    for (let t = 0; t < tiers.length; t++) {
      const tr = tiers[t];
      for (let i = 0; i < tr.count; i++) {
        const ang = tr.rot + (i / tr.count) * Math.PI * 2;
        const rad = v3.add(v3.scale(right, Math.cos(ang)), v3.scale(fwd, Math.sin(ang)));
        const side = v3.add(v3.scale(right, -Math.sin(ang)), v3.scale(fwd, Math.cos(ang)));
        addCurvedSurface(mb, cols, rows, swayW, (u, v) => {
          const shape = Math.sin(Math.pow(v, 0.54) * Math.PI);
          const w = tr.maxW * 0.5 * shape * u;
          const archOut = tr.len * (v - tr.cupIn * 0.22 * v * v);
          const spoonCup = u * u * 0.028 * scale + Math.sin(v * Math.PI) * 0.018 * scale;
          const h = tr.cupH * Math.pow(v, 0.72) + spoonCup + (t === 2 ? -0.018 * scale * v * v : 0);
          const pos = v3.add(headOrigin, v3.add(v3.scale(rad, archOut), v3.add(v3.scale(side, w), v3.scale(up, h))));
          let col = v3.lerp(cBase, cMid, smoothstep(0.0, 0.52, v));
          col = v3.lerp(col, cRim, smoothstep(0.55, 1.0, v) * 0.85 + mineLift);
          return { pos, col };
        });
      }
    }
    addEllipsoid(mb, v3.add(headOrigin, v3.scale(up, 0.032 * scale)), 0.044 * scale, 0.032 * scale, 0.044 * scale, 3, 6, [0.88, 0.56, 0.14], [1.0, 0.85, 0.36], swayW);
    return;
  }

  if (flowerType === 1) {
    // 1: Cúc Nắng Mật (Honey-Butter Daisy — 9 slender petals radiating around a golden dome)
    const petalCount = isLowPower ? 8 : 9;
    const cBase = [0.95, 0.78, 0.34];
    const cMid = [0.99, 0.90, 0.58];
    const cTip = [1.0, 0.97, 0.84];
    const len = 0.28 * scale;
    const maxW = 0.11 * scale;

    for (let i = 0; i < petalCount; i++) {
      const ang = rotSeed + (i / petalCount) * Math.PI * 2;
      const rad = v3.add(v3.scale(right, Math.cos(ang)), v3.scale(fwd, Math.sin(ang)));
      const side = v3.add(v3.scale(right, -Math.sin(ang)), v3.scale(fwd, Math.cos(ang)));
      addCurvedSurface(mb, cols, rows, swayW, (u, v) => {
        const shape = Math.sin(Math.pow(v, 0.62) * Math.PI);
        const w = maxW * 0.5 * shape * u;
        const archOut = len * v;
        const h = (0.042 * Math.sin(v * Math.PI * 0.85) - 0.025 * v * v + u * u * 0.012) * scale;
        const pos = v3.add(headOrigin, v3.add(v3.scale(rad, archOut), v3.add(v3.scale(side, w), v3.scale(up, h))));
        let col = v3.lerp(cBase, cMid, smoothstep(0.0, 0.5, v));
        col = v3.lerp(col, cTip, smoothstep(0.55, 1.0, v) * 0.9 + mineLift);
        return { pos, col };
      });
    }
    addEllipsoid(mb, v3.add(headOrigin, v3.scale(up, 0.036 * scale)), 0.068 * scale, 0.044 * scale, 0.068 * scale, 4, 7, [0.84, 0.48, 0.08], [0.99, 0.76, 0.20], swayW);
    return;
  }

  if (flowerType === 2) {
    // 2: Lưu Ly Sương (Misty Periwinkle — 5 broad rounded pastel-blue petals, luminous ivory heart)
    const petalCount = 5;
    const cHeart = [0.88, 0.94, 0.99];
    const cMid = [0.56, 0.76, 0.95];
    const cRim = [0.76, 0.89, 0.99];
    const len = 0.26 * scale;
    const maxW = 0.21 * scale;

    for (let i = 0; i < petalCount; i++) {
      const ang = rotSeed + (i / petalCount) * Math.PI * 2;
      const rad = v3.add(v3.scale(right, Math.cos(ang)), v3.scale(fwd, Math.sin(ang)));
      const side = v3.add(v3.scale(right, -Math.sin(ang)), v3.scale(fwd, Math.cos(ang)));
      addCurvedSurface(mb, cols, rows, swayW, (u, v) => {
        const shape = Math.sin(Math.pow(v, 0.46) * Math.PI);
        const w = maxW * 0.5 * shape * u;
        const archOut = len * (v - 0.05 * v * v);
        const h = (0.055 * Math.pow(v, 0.7) + u * u * 0.018 - 0.015 * v * v) * scale;
        const pos = v3.add(headOrigin, v3.add(v3.scale(rad, archOut), v3.add(v3.scale(side, w), v3.scale(up, h))));
        let col = v3.lerp(cHeart, cMid, smoothstep(0.08, 0.46, v));
        col = v3.lerp(col, cRim, smoothstep(0.62, 1.0, v) * 0.75 + mineLift);
        return { pos, col };
      });
    }
    addEllipsoid(mb, v3.add(headOrigin, v3.scale(up, 0.028 * scale)), 0.042 * scale, 0.028 * scale, 0.042 * scale, 3, 6, [0.92, 0.72, 0.16], [1.0, 0.91, 0.48], swayW);
    return;
  }

  // 3: Mai Anh Thảo Phấn (Blush-Apricot Tulip-Cup — 6 tall soft-cupped petals echoing the peach tree)
  const tiers = [
    { count: 3, len: 0.21 * scale, maxW: 0.165 * scale, cupH: 0.19 * scale, cupIn: 0.52, rot: rotSeed },
    { count: 3, len: 0.24 * scale, maxW: 0.18 * scale, cupH: 0.155 * scale, cupIn: 0.34, rot: rotSeed + Math.PI / 3 },
  ];
  const cBase = [0.87, 0.45, 0.58];
  const cMid = [0.96, 0.69, 0.78];
  const cRim = [1.0, 0.89, 0.92];

  for (let t = 0; t < tiers.length; t++) {
    const tr = tiers[t];
    for (let i = 0; i < tr.count; i++) {
      const ang = tr.rot + (i / tr.count) * Math.PI * 2;
      const rad = v3.add(v3.scale(right, Math.cos(ang)), v3.scale(fwd, Math.sin(ang)));
      const side = v3.add(v3.scale(right, -Math.sin(ang)), v3.scale(fwd, Math.cos(ang)));
      addCurvedSurface(mb, cols, rows, swayW, (u, v) => {
        const shape = Math.sin(Math.pow(v, 0.50) * Math.PI);
        const w = tr.maxW * 0.5 * shape * u;
        const archOut = tr.len * (v - tr.cupIn * 0.28 * v * v);
        const spoonCup = u * u * 0.032 * scale + Math.sin(v * Math.PI) * 0.022 * scale;
        const h = tr.cupH * Math.pow(v, 0.78) + spoonCup;
        const pos = v3.add(headOrigin, v3.add(v3.scale(rad, archOut), v3.add(v3.scale(side, w), v3.scale(up, h))));
        let col = v3.lerp(cBase, cMid, smoothstep(0.0, 0.52, v));
        col = v3.lerp(col, cRim, smoothstep(0.58, 1.0, v) * 0.88 + mineLift);
        return { pos, col };
      });
    }
  }
  addEllipsoid(mb, v3.add(headOrigin, v3.scale(up, 0.04 * scale)), 0.040 * scale, 0.034 * scale, 0.040 * scale, 3, 6, [0.92, 0.64, 0.20], [1.0, 0.88, 0.46], swayW);
}

function buildVisitorFlowersMesh(gl, currentFlowers, isLowPower) {
  const mb = new ChunkedMeshBuilder();
  const anchors = [];

  for (let i = 0; i < currentFlowers.length; i++) {
    const branch = currentFlowers[i];
    const slot = FLOWER_SLOTS_50[i % FLOWER_SLOTS_50.length];
    const scale = branch.isMineToday ? 1.15 : 1.0;
    const flowerType = typeof slot.flowerType === "number" ? slot.flowerType : i % 4;
    addBotanicalVisitorFlower(
      mb,
      slot.x,
      slot.y,
      slot.z,
      scale,
      slot.angle + i * 0.85,
      flowerType,
      Boolean(branch.isMineToday),
      isLowPower
    );
    anchors.push({ x: slot.x, y: slot.y + 0.34 * scale, z: slot.z });
  }

  return {
    chunks: mb.upload(gl),
    anchors,
  };
}

// =========================================================================
// 6. 10-STAGE PEACH TREE GENERATOR (Bonsai Sakura Architecture v2)
// =========================================================================
function buildStageGeometry(gl, stageNum, isLowPower) {
  const barkMB = new ChunkedMeshBuilder();
  const foliageMB = new ChunkedMeshBuilder();
  const rand = mulberry32(88420 + stageNum * 131);

  const sNorm = (stageNum - 1) / 9;
  const baseY = islandSurfaceY(0, 0) - 0.01;

  // Stage 1: Tender curved spring sprout with cotyledons + young leaf rosette + tiny pink bud
  if (stageNum === 1) {
    const p0 = [0, baseY - 0.08, 0];
    const p1 = [0.05, baseY + 0.22, 0.02];
    const p2 = [-0.04, baseY + 0.48, -0.02];
    const p3 = [0.02, baseY + 0.72, 0.01];
    addSplineTube(barkMB, p0, p1, p2, p3, 0.032, 0.013, 10, 7, {
      swayBase: 0.0,
      swayTip: 0.26,
      colStart: [0.34, 0.28, 0.18],
      colEnd: [0.32, 0.44, 0.20],
    });
    const midNode = bezierPoint(p0, p1, p2, p3, 0.78);
    addPeachLeaf(foliageMB, midNode, [0.88, 0.52, 0.22], 0.30, 0.12, 0.72, 0.24);
    addPeachLeaf(foliageMB, midNode, [-0.88, 0.48, -0.18], 0.28, 0.11, 0.64, 0.24);
    addPeachLeaf(foliageMB, p3, [0.22, 0.85, 0.38], 0.20, 0.08, 0.88, 0.28);
    addPeachLeaf(foliageMB, p3, [-0.30, 0.78, -0.32], 0.18, 0.07, 0.80, 0.28);
    addPeachBud(foliageMB, p3, [0.08, 1.0, 0.04], 0.055, 0.28);

    return {
      barkChunks: barkMB.upload(gl),
      foliageChunks: foliageMB.upload(gl),
    };
  }

  const trunkSegs = isLowPower ? 14 : 18;
  const trunkRadSegs = isLowPower ? 9 : 12;
  const boughRadSegs = isLowPower ? 5 : 7;
  const secRadSegs = isLowPower ? 4 : 5;
  const blossomScaleMul = isLowPower ? 1.12 : 1.0;
  const densityMul = isLowPower ? 0.68 : 1.0;

  // 1. TRUNK: Graceful Moyogi (Informal Upright Bonsai S-curve) with strong grounded nebari
  const trunkHeight = 1.18 + Math.pow(sNorm, 0.82) * 2.38;
  const baseRadius = 0.045 + Math.pow(sNorm, 1.18) * 0.245;
  const topRadius = Math.max(0.015, baseRadius * 0.30);

  const curveAmp = 0.18 + sNorm * 0.46;
  const tP0 = [0, baseY - 0.16, 0];
  const tP1 = [curveAmp * 0.22, baseY + trunkHeight * 0.30, curveAmp * 0.12];
  const tP2 = [curveAmp * 0.88, baseY + trunkHeight * 0.62, -curveAmp * 0.28];
  const tP3 = [curveAmp * 0.34, baseY + trunkHeight, curveAmp * 0.10];

  addSplineTube(barkMB, tP0, tP1, tP2, tP3, baseRadius, topRadius, trunkSegs, trunkRadSegs, {
    flare: stageNum >= 3 ? baseRadius * 0.52 : baseRadius * 0.18,
    barkRidge: stageNum >= 5 ? 0.05 * smoothstep(4, 10, stageNum) : 0,
    swayBase: 0.0,
    swayTip: 0.10,
    colStart: [0.25, 0.17, 0.14],
    colEnd: [0.33, 0.23, 0.19],
  });

  // 2. NEBARI (Surface Roots): Anchored inside trunk core, hugging island contour smoothly
  if (stageNum >= 3) {
    const rootCount = Math.min(7, 3 + Math.floor((stageNum - 2) * 0.55));
    for (let rIdx = 0; rIdx < rootCount; rIdx++) {
      const rAng = (rIdx / rootCount) * Math.PI * 2 + 0.42 + (rand() - 0.5) * 0.36;
      const rLen = baseRadius * (2.5 + sNorm * 1.9) + 0.14;
      const dirX = Math.cos(rAng);
      const dirZ = Math.sin(rAng);

      const rp0 = [0, baseY + 0.02 + sNorm * 0.06, 0];
      const rp1 = [dirX * rLen * 0.38, islandSurfaceY(rLen * 0.38, rAng) + 0.016 + sNorm * 0.032, dirZ * rLen * 0.38];
      const rp2 = [dirX * rLen * 0.74, islandSurfaceY(rLen * 0.74, rAng) - 0.008, dirZ * rLen * 0.74];
      const rp3 = [dirX * rLen, islandSurfaceY(rLen, rAng) - 0.085, dirZ * rLen];

      addSplineTube(barkMB, rp0, rp1, rp2, rp3, baseRadius * (0.46 + sNorm * 0.12), 0.013, 7, 6, {
        barkRidge: 0.035,
        swayBase: 0,
        swayTip: 0,
        colStart: [0.23, 0.15, 0.13],
        colEnd: [0.28, 0.19, 0.16],
      });
    }
  }

  // 3. RECURSIVE BONSAI-SAKURA BRANCHING ARCHITECTURE
  // Golden-angle alternation (137.5 deg) + scalene silhouette + gravity arch + negative space (Ma)
  const primaryCount = [0, 3, 5, 6, 6, 7, 7, 8, 8, 9][stageNum - 1];
  const padNodes = [];
  const leafNodes = [];
  const GOLDEN_ANGLE = 2.3999632;
  const startAzim = 0.55;

  for (let bi = 0; bi < primaryCount; bi++) {
    const isApex = bi === primaryCount - 1;
    const tierFrac = isApex ? 1.0 : bi / Math.max(1, primaryCount - 1.35);
    const trunkT = isApex ? 0.97 : lerp(0.40, 0.91, tierFrac);
    const bStart = bezierPoint(tP0, tP1, tP2, tP3, trunkT);
    const parentR = lerp(baseRadius, topRadius, Math.pow(trunkT, 0.82));

    const azim = isApex ? 0.85 : startAzim + bi * GOLDEN_ANGLE + (rand() - 0.5) * 0.28;
    const dx = Math.cos(azim);
    const dz = Math.sin(azim);

    const baseReach = 0.58 + Math.pow(sNorm, 0.85) * 1.65;
    const reach = baseReach * (isApex ? 0.56 : lerp(1.18, 0.64, tierFrac)) * (0.90 + rand() * 0.20);
    const rise = reach * (isApex ? 0.88 : lerp(0.26, 0.58, tierFrac));
    const sideSign = bi % 2 === 0 ? 1 : -1;

    const bP0 = bStart;
    const bP1 = [
      bStart[0] + dx * reach * 0.35 - dz * sideSign * reach * 0.08,
      bStart[1] + rise * 0.56 + 0.04,
      bStart[2] + dz * reach * 0.35 + dx * sideSign * reach * 0.08,
    ];
    const bP2 = [
      bStart[0] + dx * reach * 0.72 + dz * sideSign * reach * 0.10,
      bStart[1] + rise * 0.88 + 0.05,
      bStart[2] + dz * reach * 0.72 - dx * sideSign * reach * 0.10,
    ];
    const bP3 = [
      bStart[0] + dx * reach,
      bStart[1] + rise,
      bStart[2] + dz * reach,
    ];

    const bR0 = parentR * (isApex ? 0.64 : lerp(0.60, 0.50, tierFrac));
    const bR1 = Math.max(0.009, bR0 * 0.28);

    addSplineTube(barkMB, bP0, bP1, bP2, bP3, bR0, bR1, 9, boughRadSegs, {
      barkRidge: stageNum >= 6 ? 0.025 : 0,
      swayBase: 0.08,
      swayTip: 0.30,
      colStart: [0.28, 0.19, 0.16],
      colEnd: [0.36, 0.25, 0.21],
    });

    const secCount = stageNum <= 2 ? 2 : stageNum <= 4 ? 3 : stageNum <= 7 ? 3 : 4;
    for (let si = 0; si < secCount; si++) {
      const st = lerp(0.38, 0.90, si / Math.max(1, secCount - 1));
      const sStart = bezierPoint(bP0, bP1, bP2, bP3, st);
      const sR0 = lerp(bR0, bR1, st) * 0.66;
      const sR1 = Math.max(0.006, sR0 * 0.28);

      const sSide = (si + bi) % 2 === 0 ? 1 : -1;
      const sAz = azim + sSide * (0.48 + rand() * 0.34);
      const sdx = Math.cos(sAz);
      const sdz = Math.sin(sAz);
      const sReach = reach * lerp(0.58, 0.38, st) * (0.88 + rand() * 0.24);
      const sRise = sReach * (0.18 + rand() * 0.28);

      const sP0 = sStart;
      const sP1 = [sStart[0] + sdx * sReach * 0.38, sStart[1] + sRise * 0.78 + 0.03, sStart[2] + sdz * sReach * 0.38];
      const sP2 = [sStart[0] + sdx * sReach * 0.74, sStart[1] + sRise * 1.05, sStart[2] + sdz * sReach * 0.74];
      const sP3 = [sStart[0] + sdx * sReach, sStart[1] + sRise * 0.92, sStart[2] + sdz * sReach];

      addSplineTube(barkMB, sP0, sP1, sP2, sP3, sR0, sR1, 6, secRadSegs, {
        swayBase: 0.22,
        swayTip: 0.48,
        colStart: [0.31, 0.21, 0.17],
        colEnd: [0.39, 0.27, 0.22],
      });

      for (let ln = 0; ln < 2; ln++) {
        const lt = 0.56 + ln * 0.36;
        leafNodes.push({
          pos: bezierPoint(sP0, sP1, sP2, sP3, lt),
          tan: bezierTangent(sP0, sP1, sP2, sP3, lt),
          sway: 0.44,
        });
      }

      if (stageNum >= 3) {
        const twigCount = stageNum <= 4 ? 2 : stageNum <= 7 ? 2 : 3;
        for (let ti = 0; ti < twigCount; ti++) {
          const tt = lerp(0.46, 0.94, ti / Math.max(1, twigCount - 1));
          const tStart = bezierPoint(sP0, sP1, sP2, sP3, tt);
          const tSide = (ti + si) % 2 === 0 ? -1 : 1;
          const tAz = sAz + tSide * (0.45 + rand() * 0.40);
          const tReach = sReach * (0.42 + rand() * 0.22);
          const tRise = tReach * (0.14 + rand() * 0.26);

          const tp1 = [
            tStart[0] + Math.cos(tAz) * tReach * 0.5,
            tStart[1] + tRise * 0.85,
            tStart[2] + Math.sin(tAz) * tReach * 0.5,
          ];
          const tp3 = [
            tStart[0] + Math.cos(tAz) * tReach,
            tStart[1] + tRise * 0.78,
            tStart[2] + Math.sin(tAz) * tReach,
          ];
          addSplineTube(barkMB, tStart, tp1, tp1, tp3, Math.max(0.006, sR0 * 0.42), 0.004, 4, 4, {
            swayBase: 0.42,
            swayTip: 0.64,
            colStart: [0.35, 0.24, 0.19],
            colEnd: [0.42, 0.30, 0.24],
          });

          leafNodes.push({ pos: tp3, tan: v3.norm(v3.sub(tp3, tStart)), sway: 0.62 });
          if (stageNum >= 5) {
            padNodes.push({
              pos: tp3,
              rx: 0.22 + sNorm * 0.22,
              ry: 0.12 + sNorm * 0.12,
              sway: 0.64,
            });
          }
        }
      }

      padNodes.push({
        pos: sP3,
        rx: 0.24 + sNorm * 0.25,
        ry: 0.13 + sNorm * 0.13,
        sway: 0.54,
      });
    }

    leafNodes.push({ pos: bP3, tan: bezierTangent(bP0, bP1, bP2, bP3, 1.0), sway: 0.42 });
    padNodes.push({
      pos: bP3,
      rx: 0.28 + sNorm * 0.28,
      ry: 0.15 + sNorm * 0.14,
      sway: 0.46,
    });
  }

  // 4. FOLIAGE: Rosette leaves anchored directly on branch nodes (zero floating)
  const rosetteLeaves = [0, 3, 4, 4, 3, 2, 2, 2, 2, 2][stageNum - 1];
  const leafScale = stageNum <= 4 ? 1.10 : 0.92;
  for (let i = 0; i < leafNodes.length; i++) {
    const ln = leafNodes[i];
    if (stageNum >= 7 && i % 2 === 1) continue;
    addLeafRosette(foliageMB, ln.pos, ln.tan, rosetteLeaves, leafScale, rand, ln.sway);
    if (stageNum === 4 || stageNum === 5) {
      const budCnt = stageNum === 4 ? 2 : 3;
      for (let b = 0; b < budCnt; b++) {
        const ba = rand() * Math.PI * 2;
        const bPos = [ln.pos[0] + Math.cos(ba) * 0.018, ln.pos[1] + 0.01, ln.pos[2] + Math.sin(ba) * 0.018];
        addPeachBud(foliageMB, bPos, v3.norm([Math.cos(ba), 0.7 + rand() * 0.4, Math.sin(ba)]), 0.044 + rand() * 0.02, ln.sway);
      }
    }
  }

  // 5. BLOSSOM CLOUD PADS (Stage 5-10): Flattened bonsai tiers with vertical color gradient
  const blossomsPerPad = Math.round(
    [0, 0, 0, 0, 4, 11, 16, 20, 24, 30][stageNum - 1] * densityMul
  );
  if (blossomsPerPad > 0) {
    let minY = 99;
    let maxY = -99;
    for (let i = 0; i < padNodes.length; i++) {
      if (padNodes[i].pos[1] < minY) minY = padNodes[i].pos[1];
      if (padNodes[i].pos[1] > maxY) maxY = padNodes[i].pos[1];
    }
    const spanY = Math.max(0.5, maxY - minY);

    for (let pi = 0; pi < padNodes.length; pi++) {
      const pad = padNodes[pi];
      const c = pad.pos;
      const padCenter = [c[0], c[1] - 0.12, c[2]];

      for (let f = 0; f < blossomsPerPad; f++) {
        const th = rand() * Math.PI * 2;
        const rRad = Math.pow(rand(), 0.55);
        const domeY = (Math.cos(rRad * Math.PI * 0.5) * 0.85 + (rand() - 0.35) * 0.65) * pad.ry;
        const fx = c[0] + Math.cos(th) * rRad * pad.rx;
        const fy = c[1] + domeY;
        const fz = c[2] + Math.sin(th) * rRad * pad.rx;

        const heightMix = clamp((fy - minY) / spanY, 0, 1);
        const fDir = v3.norm([Math.cos(th) * rRad * 0.75, 0.55 + rand() * 0.55, Math.sin(th) * rRad * 0.75]);
        const blossomSize = (0.088 + rand() * 0.048) * lerp(0.92, 1.06, heightMix) * blossomScaleMul;
        addPeachBlossom(foliageMB, [fx, fy, fz], fDir, padCenter, blossomSize, rand(), pad.sway, heightMix);
      }

      const padBuds = stageNum <= 6 ? 2 : 1;
      for (let bd = 0; bd < padBuds; bd++) {
        const th = rand() * Math.PI * 2;
        const fx = c[0] + Math.cos(th) * pad.rx * (0.55 + rand() * 0.35);
        const fy = c[1] + (rand() - 0.2) * pad.ry;
        const fz = c[2] + Math.sin(th) * pad.rx * (0.55 + rand() * 0.35);
        addPeachBud(foliageMB, [fx, fy, fz], v3.norm([Math.cos(th), 0.7, Math.sin(th)]), 0.045 + rand() * 0.02, pad.sway);
      }
    }
  }

  // 6. FALLEN PINK PETALS resting on the grassy lawn at Stage >= 7
  if (stageNum >= 7) {
    const fallenCount = Math.floor((stageNum - 6) * 28);
    for (let fp = 0; fp < fallenCount; fp++) {
      const ang = rand() * Math.PI * 2;
      const dist = 0.45 + Math.pow(rand(), 0.75) * 3.2;
      const fx = Math.cos(ang) * dist;
      const fz = Math.sin(ang) * dist;
      const fy = islandSurfaceY(dist, ang) + 0.012;
      const fRot = rand() * Math.PI * 2;
      const sz = 0.045 + rand() * 0.025;

      foliageMB.ensureCapacity(3);
      const c = Math.cos(fRot);
      const s = Math.sin(fRot);
      const v0 = foliageMB.addVertex(fx - c * sz, fy, fz - s * sz, 0, 1, 0, 0.94, 0.48, 0.64, 0);
      const v1 = foliageMB.addVertex(fx + s * sz * 0.7, fy + 0.004, fz - c * sz * 0.7, 0, 1, 0, 0.99, 0.74, 0.84, 0);
      const v2 = foliageMB.addVertex(fx + c * sz, fy, fz + s * sz, 0, 1, 0, 0.90, 0.38, 0.56, 0);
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
  waterTapSeq = 0,
  celebrateBurst = 0,
  autoRotate = true,
  activeZone = "tree",
  pianoFocused = false,
  pianoAnchorRef = null,
  flowerAnchorRefs,
}) {
  const canvasRef = useRef(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  const stateRef = useRef({
    stage: 1,
    microScale: 1.0,
    autoRotate: true,
    activeZone: "tree",
    pianoFocused: false,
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
    stateRef.current.activeZone = activeZone;
    stateRef.current.pianoFocused = pianoFocused;
  }, [stageInfo.stage, stageInfo.microScale, autoRotate, activeZone, pianoFocused]);

  useEffect(() => {
    stateRef.current.flowers = currentFlowers;
    if (engineActionsRef.current.rebuildFlowers) {
      engineActionsRef.current.rebuildFlowers(currentFlowers);
    }
  }, [currentFlowers]);

  const prevWateringRef = useRef(false);
  useEffect(() => {
    if (isWatering && !prevWateringRef.current && waterTapSeq === 0) {
      if (engineActionsRef.current.triggerWater) {
        engineActionsRef.current.triggerWater();
      }
    }
    prevWateringRef.current = isWatering;
  }, [isWatering, waterTapSeq]);

  useEffect(() => {
    if (waterTapSeq > 0 && engineActionsRef.current.triggerWater) {
      engineActionsRef.current.triggerWater();
    }
  }, [waterTapSeq]);

  useEffect(() => {
    if (celebrateBurst > 0 && engineActionsRef.current.triggerCelebrate) {
      engineActionsRef.current.triggerCelebrate();
    }
  }, [celebrateBurst]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctxOpts = {
      antialias: true,
      alpha: false,
      depth: true,
      powerPreference: "high-performance",
    };
    // Prefer WebGL2 first (guarantees 24-bit depth buffer on Android/Facebook WebView, 100% compatible with GLSL ES 1.00)
    const gl =
      canvas.getContext("webgl2", ctxOpts) ||
      canvas.getContext("webgl", ctxOpts) ||
      canvas.getContext("experimental-webgl", {
        antialias: true,
        alpha: false,
        depth: true,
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

    const fbmOctaves = isLowPower ? 2 : 3;
    const GLSL_NOISE = `
      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }
      // 2D Simplex Noise (Ian McEwan / Ashima) — triangular lattice, zero square-grid artifacts!
      vec3 permute(vec3 x) {
        return mod(((x * 34.0) + 1.0) * x, 289.0);
      }
      float snoise(vec2 v) {
        const vec4 C = vec4(
          0.211324865405187,
          0.366025403784439,
          -0.577350269189622,
          0.024390243902439
        );
        vec2 i = floor(v + dot(v, C.yy));
        vec2 x0 = v - i + dot(i, C.xx);
        vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec4 x12 = x0.xyxy + C.xxzz;
        x12.xy -= i1;
        i = mod(i, 289.0);
        vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
        vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
        m = m * m;
        m = m * m;
        vec3 x = 2.0 * fract(p * C.www) - 1.0;
        vec3 h = abs(x) - 0.5;
        vec3 ox = floor(x + 0.5);
        vec3 a0 = x - ox;
        m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
        vec3 g;
        g.x = a0.x * x0.x + h.x * x0.y;
        g.yz = a0.yz * x12.xz + h.yz * x12.yw;
        return 130.0 * dot(m, g);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        float norm = 0.0;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < ${fbmOctaves}; i++) {
          v += amp * (snoise(p) * 0.5 + 0.5);
          norm += amp;
          p = rot * p * 2.02 + vec2(17.1, 31.7);
          amp *= 0.5;
        }
        return v / norm;
      }
      vec3 filmic(vec3 x) {
        x = max(vec3(0.0), x);
        return (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
      }
    `;

    // 1. True-3D Atmospheric Sky Shader (4 Vietnam Time-of-Day Moods + Painterly FBM Clouds)
    const skyProg = createProgram(
      `
      precision mediump float;
      attribute vec2 aPos;
      varying vec2 vNdc;
      void main() {
        vNdc = aPos;
        gl_Position = vec4(aPos, 0.999, 1.0);
      }
      `,
      `
      precision mediump float;
      varying vec2 vNdc;
      uniform vec3 uCamRight;
      uniform vec3 uCamUp;
      uniform vec3 uCamFwd;
      uniform float uTanFov;
      uniform float uAspect;
      uniform float uTime;

      uniform vec3 uSkyZenith;
      uniform vec3 uSkyMid;
      uniform vec3 uSkyHorizon;
      uniform vec3 uFogColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uCloudLight;
      uniform vec3 uCloudShade;
      uniform float uNightFactor;

      ${GLSL_NOISE}

      // Jittered circular pinpoint starfield on spherical sky coords (zero squares/grid!)
      vec3 starLayer(vec2 sphUv, float scale, float densityCut, float starRad, float t) {
        vec2 g = sphUv * scale;
        vec2 id = floor(g);
        vec2 f = fract(g) - 0.5;
        float n = hash21(id);
        if (n < densityCut) return vec3(0.0);
        vec2 jitter = (vec2(hash21(id + 13.7), hash21(id + 29.3)) - 0.5) * 0.72;
        float d = length(f - jitter);
        float core = smoothstep(starRad, 0.0, d);
        float twinkle = 0.72 + 0.28 * sin(t * (1.4 + n * 2.6) + n * 62.8);
        vec3 tint = mix(vec3(1.0, 0.94, 0.84), vec3(0.82, 0.90, 1.0), hash21(id + 7.1));
        return tint * core * core * twinkle;
      }

      void main() {
        vec3 rd = normalize(
          uCamFwd +
          uCamRight * (vNdc.x * uAspect * uTanFov) +
          uCamUp * (vNdc.y * uTanFov)
        );
        float h = clamp(rd.y, -0.2, 1.0);

        vec3 col = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.28, max(0.0, h)));
        col = mix(col, uSkyZenith, smoothstep(0.24, 0.85, max(0.0, h)));

        // Horizon mist veil matching 3D lake & karst mountains
        float horBand = exp(-abs(h) * 9.5);
        col = mix(col, uFogColor, horBand * 0.52);

        // Sun / Moon disk & soft Mie scattering halo
        float sunDot = max(dot(rd, normalize(uSunDir)), 0.0001);
        float halo = pow(sunDot, 5.0) * 0.24 + pow(sunDot, 28.0) * 0.28;
        float disk = smoothstep(0.9986, 0.9994, sunDot);
        col += uSunColor * (halo * (1.0 - uNightFactor * 0.45) + disk * (0.85 + uNightFactor * 0.35));

        // Soft painterly Simplex FBM clouds drifting slowly
        float cloudMask = 0.0;
        if (h > 0.02) {
          vec2 cloudUv = rd.xz / (h + 0.28) * 0.85 + vec2(uTime * 0.006, -uTime * 0.003);
          float c = fbm(cloudUv * 1.15);
          float cDetail = fbm(cloudUv * 2.4 + vec2(3.2, -1.7));
          float cloudDensity = smoothstep(0.49, 0.78, c * 0.72 + cDetail * 0.28);
          float fadeHor = smoothstep(0.03, 0.24, h) * (1.0 - smoothstep(0.65, 0.96, h));
          float litCloud = smoothstep(0.35, 0.75, cDetail) * 0.5 + pow(sunDot, 3.0) * 0.5;
          vec3 cCol = mix(uCloudShade, uCloudLight, clamp(litCloud, 0.0, 1.0));
          cloudMask = cloudDensity * fadeHor;
          col = mix(col, cCol, cloudMask * (0.64 - uNightFactor * 0.34));
        }

        // Delicate circular night stars (occluded naturally behind clouds, zero squares!)
        if (uNightFactor > 0.08 && h > 0.06) {
          vec2 sph = vec2(atan(rd.z, rd.x) * 0.31831, asin(clamp(rd.y, -1.0, 1.0)) * 0.63662);
          float horFade = smoothstep(0.06, 0.30, h) * (1.0 - smoothstep(0.86, 0.99, h));
          vec3 st = starLayer(sph, 46.0, 0.86, 0.085, uTime) * 0.90
                  + starLayer(sph + vec2(0.37, 0.19), 84.0, 0.89, 0.075, uTime) * 0.55;
          col += st * horFade * uNightFactor * (1.0 - cloudMask * 0.82);
        }

        float vig = 1.0 - dot(vNdc, vNdc) * 0.07;
        col *= clamp(vig, 0.90, 1.0);

        gl_FragColor = vec4(filmic(col * 1.08), 1.0);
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
      uCamRight: gl.getUniformLocation(skyProg, "uCamRight"),
      uCamUp: gl.getUniformLocation(skyProg, "uCamUp"),
      uCamFwd: gl.getUniformLocation(skyProg, "uCamFwd"),
      uTanFov: gl.getUniformLocation(skyProg, "uTanFov"),
      uAspect: gl.getUniformLocation(skyProg, "uAspect"),
      uTime: gl.getUniformLocation(skyProg, "uTime"),
      uSkyZenith: gl.getUniformLocation(skyProg, "uSkyZenith"),
      uSkyMid: gl.getUniformLocation(skyProg, "uSkyMid"),
      uSkyHorizon: gl.getUniformLocation(skyProg, "uSkyHorizon"),
      uFogColor: gl.getUniformLocation(skyProg, "uFogColor"),
      uSunDir: gl.getUniformLocation(skyProg, "uSunDir"),
      uSunColor: gl.getUniformLocation(skyProg, "uSunColor"),
      uCloudLight: gl.getUniformLocation(skyProg, "uCloudLight"),
      uCloudShade: gl.getUniformLocation(skyProg, "uCloudShade"),
      uNightFactor: gl.getUniformLocation(skyProg, "uNightFactor"),
    };

    // 2. Unified World Shader (Mirror Lake, Karst Mist, Painterly Island, Grass, Stones, Tree & Flowers)
    const sceneProg = createProgram(
      `
      precision mediump float;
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
      uniform float uMaterialMode;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vColor;
      varying float vWeight;

      void main() {
        vec3 p = aPos;
        vec3 n = normalize(aNormal);

        // Mode 3: Directional wind-driven lake swell (3 asymmetric waves, zero concentric rings!)
        if (uMaterialMode > 2.5 && uMaterialMode < 3.5) {
          float rW = length(p.xz);
          float w1 = sin(dot(p.xz, vec2(0.52, 0.28)) - uTime * 1.45) * 0.028;
          float w2 = sin(dot(p.xz, vec2(-0.34, 0.66)) - uTime * 1.08 + 1.4) * 0.018;
          float w3 = cos(dot(p.xz, vec2(0.84, -0.46)) + uTime * 1.75) * 0.011;
          float fadeFar = 1.0 - smoothstep(26.0, 58.0, rW);
          p.y += (w1 + w2 + w3) * fadeFar;
        } else if (uMaterialMode > 4.5 && uMaterialMode < 5.5) {
          // Mode 5: Traveling directional wind wave sweeping naturally across 3D grass blades
          float bend = aWeight * aWeight;
          float windWave = sin(dot(p.xz, vec2(0.58, 0.36)) - uTime * 2.15);
          float gustEnv = 0.65 + 0.45 * sin(uTime * 0.68 + dot(p.xz, vec2(0.22, -0.26)));
          float flutter = sin(uTime * 4.2 + p.x * 5.1 + p.z * 4.6) * 0.024;
          float push = (windWave * 0.145 * gustEnv + 0.045 + flutter) * (1.0 + uWindGust * 0.85);
          p.x += push * 0.86 * bend;
          p.z += push * 0.52 * bend;
          p.y -= abs(push) * 0.28 * bend;
        } else if (uMaterialMode > 6.5) {
          // Mode 7: Ivory Grand Piano on Misty Pier — keep piano rigid, drift negative-weight petals softly in the breeze!
          if (aWeight < -0.01) {
            float drift = -aWeight;
            float ph = p.x * 2.3 + p.z * 1.9 + p.y * 3.1;
            p.x += sin(uTime * 1.15 + ph) * 0.16 * drift;
            p.z += cos(uTime * 0.95 + ph * 0.8) * 0.14 * drift;
            p.y += sin(uTime * 1.45 + ph * 1.3) * 0.09 * drift;
          }
        } else {
          float breeze = sin(uTime * 1.45 + p.x * 1.7 + p.z * 1.3 + p.y * 0.8) * 0.042;
          float gust   = cos(uTime * 0.85 + p.x * 0.7 - p.z * 0.9) * 0.022;
          p.x += (breeze + gust) * aWeight;
          p.z += (breeze * 0.65 - gust * 0.5) * aWeight;
        }

        if (aWeight > 0.001 && (uMaterialMode < 4.5 || (uMaterialMode > 5.5 && uMaterialMode < 6.5))) {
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

        const float treeBaseY = ${islandSurfaceY(0, 0).toFixed(4)};
        if (uTreeScale != 1.0) {
          p.y = treeBaseY + (p.y - treeBaseY) * uTreeScale;
          p.xz *= uTreeScale;
        }
        if (uWaterPulse > 0.001) {
          float squash = sin(uWaterPulse * 3.14159 * 2.0) * 0.035;
          float pulseMask = smoothstep(treeBaseY, treeBaseY + 0.55, p.y);
          p.y = treeBaseY + (p.y - treeBaseY) * (1.0 + squash * pulseMask);
          p.xz *= 1.0 - squash * 0.35 * pulseMask;
        }

        vWorldPos = p;
        vNormal = normalize(n);
        vColor = aColor;
        vWeight = aWeight;
        gl_Position = uMVP * vec4(p, 1.0);
      }
      `,
      `
      precision mediump float;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vColor;
      varying float vWeight;

      uniform vec3 uCamPos;
      uniform float uFragTime;
      uniform float uMaterialMode;
      uniform float uShadowRadius;
      uniform float uShadowStrength;
      uniform float uWaterShimmer;

      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyMid;
      uniform vec3 uSkyHorizon;
      uniform vec3 uFogColor;
      uniform vec3 uAmbientSky;
      uniform vec3 uAmbientGnd;
      uniform vec3 uWaterShallow;
      uniform vec3 uWaterDeep;
      uniform vec3 uMtnNear;
      uniform vec3 uMtnMid;
      uniform vec3 uMtnFar;
      uniform float uSunIntensity;
      uniform float uFogDensity;
      uniform float uNightFactor;

      ${GLSL_NOISE}

      float shoreR(float th) {
        return 5.35
          + 0.26 * sin(th * 2.0 + 0.6)
          + 0.16 * cos(th * 3.0 - 0.9)
          + 0.09 * sin(th * 5.0 + 1.8);
      }

      vec3 sampleSky(vec3 rd, vec3 L) {
        float h = max(0.0, rd.y);
        vec3 col = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.30, h));
        col = mix(col, uSkyZenith, smoothstep(0.26, 0.85, h));
        float sd = max(dot(rd, L), 0.0001);
        col += uSunColor * (pow(sd, 6.0) * 0.22 + pow(sd, 36.0) * 0.45);
        return col;
      }

      void main() {
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(uCamPos - vWorldPos);
        vec3 N = normalize(vNormal);
        float camDist = length(uCamPos - vWorldPos);
        float fogDist = max(0.0001, camDist - 6.0) * uFogDensity;
        float expFog = 1.0 - exp(-pow(fogDist, 1.45));

        // Mode 3: Natural Wind-Rippled Lake with True Depth-Intersection Shoreline (Zero Sine Rings!)
        if (uMaterialMode > 2.5 && uMaterialMode < 3.5) {
          float r = length(vWorldPos.xz);
          float th = atan(vWorldPos.z, vWorldPos.x);
          float maxR = shoreR(th);
          float sDist = r - maxR;

          // Approximate island + extended submerged lakebed height for deep Beer-Lambert water clarity
          float uNorm = clamp(r / maxR, 0.0, 1.65);
          float approxGroundY = uNorm <= 1.0
            ? (0.30 * cos(uNorm * 1.5708) - 0.24 * smoothstep(0.79, 1.0, uNorm))
            : (-0.24 - 1.25 * pow(clamp((uNorm - 1.0) / 0.55, 0.0001, 1.0), 1.15));
          float waterDepth = max(0.0, vWorldPos.y - approxGroundY);

          // Organic Simplex FBM wave normals drifting with the wind (zero concentric patterns)
          vec2 wp1 = vWorldPos.xz * 0.42 + vec2(uFragTime * 0.19, -uFragTime * 0.11);
          vec2 wp2 = vWorldPos.xz * 0.95 + vec2(-uFragTime * 0.14, uFragTime * 0.21);
          float n1 = snoise(wp1) * 0.5 + 0.5;
          float n2 = snoise(wp2) * 0.5 + 0.5;
          float n3 = snoise(wp1 + vec2(5.3, 2.1)) * 0.5 + 0.5;
          float dx = (n1 - 0.5) * 0.062 + (n2 - 0.5) * 0.036;
          float dz = (n3 - 0.5) * 0.062 + (n2 - 0.5) * 0.032;
          vec3 Nw = normalize(vec3(dx, 1.0, dz));

          float depthT = smoothstep(0.0, 9.5, max(0.0, sDist));
          vec3 waterCol = mix(uWaterShallow, uWaterDeep, depthT);

          // Soft sunlit shallow glow right over submerged sand
          float shallowMask = 1.0 - smoothstep(0.0, 0.28, waterDepth);
          float caustic = smoothstep(0.45, 0.82, n2) * shallowMask * (1.0 - uNightFactor * 0.75);
          waterCol += uSunColor * caustic * 0.14;

          vec3 R = reflect(-V, Nw);
          R.y = max(0.015, R.y);
          vec3 refl = sampleSky(R, L);

          float mtnRefl = smoothstep(12.0, 36.0, r) * (1.0 - smoothstep(0.02, 0.22, R.y));
          refl = mix(refl, uMtnMid * 0.9, mtnRefl * 0.35);

          float fresnel = 0.08 + 0.88 * pow(max(0.0001, 1.0 - max(dot(Nw, V), 0.0)), 3.4);
          waterCol = mix(waterCol, refl, clamp(fresnel * 0.82, 0.12, 0.85));

          vec3 H = normalize(L + V);
          float ndh = max(dot(Nw, H), 0.0001);
          float spec = pow(ndh, 96.0) * 0.65 + pow(ndh, 24.0) * 0.13;
          waterCol += uSunColor * spec * (0.85 + uNightFactor * 0.35);

          // Delicate organic contact foam ONLY right where waves touch the bank (no repeating rings!)
          float foamPatch = snoise(vWorldPos.xz * 1.9 + vec2(uFragTime * 0.22, -uFragTime * 0.16)) * 0.5 + 0.5;
          float contactEdge = (1.0 - smoothstep(0.0, 0.085, waterDepth)) * smoothstep(-0.6, 0.0, sDist);
          float foamMask = contactEdge * smoothstep(0.32, 0.72, foamPatch) * 0.52;
          vec3 foamCol = mix(uFogColor, vec3(0.98, 0.97, 0.94), 0.60 - uNightFactor * 0.30);
          waterCol = mix(waterCol, foamCol, foamMask);

          float horFog = clamp(expFog + smoothstep(34.0, 64.0, r) * 0.85, 0.0, 1.0);
          waterCol = mix(waterCol, uFogColor, horFog);

          gl_FragColor = vec4(filmic(waterCol * 1.05), 1.0);
          return;
        }

        // Mode 4: Layered Vietnamese Karst Mountains
        if (uMaterialMode > 3.5 && uMaterialMode < 4.5) {
          float layerId = vColor.r;
          float hNorm = vColor.g;
          vec3 baseCol = layerId < 0.25 ? uMtnNear : (layerId < 0.75 ? uMtnMid : uMtnFar);

          float ridgeLight = smoothstep(0.25, 0.95, hNorm) * max(dot(N, L) * 0.5 + 0.5, 0.2);
          vec3 mCol = baseCol * (0.84 + 0.26 * ridgeLight) + uSunColor * ridgeLight * 0.08 * (1.0 - uNightFactor);

          float baseMist = 1.0 - smoothstep(0.0, 0.58, hNorm);
          mCol = mix(mCol, uFogColor, baseMist * 0.58);

          float distMist = clamp(0.22 + layerId * 0.42 + expFog * 0.35, 0.0, 0.92);
          mCol = mix(mCol, uFogColor, distMist);

          gl_FragColor = vec4(filmic(mCol * 1.05), 1.0);
          return;
        }

        // Mode 1: Peach Blossoms, Leaves & 50 Visitor Flowers (luminous 360°, zero dark backfaces!)
        if (uMaterialMode > 0.5 && uMaterialMode < 1.5) {
          float viewFace = abs(dot(N, V));
          float skyLift = clamp(abs(N.y) * 0.5 + 0.5, 0.0, 1.0);
          float shade = 0.90 + 0.08 * skyLift + 0.07 * viewFace;
          vec3 petalLit = vColor * shade + vColor * (1.0 - viewFace) * 0.05;
          // Gentle warm sunset or soft moonlit harmony without ever darkening petals
          vec3 moodTint = mix(vec3(1.0), mix(uSunColor, vec3(0.92, 0.94, 1.0), uNightFactor), 0.14);
          petalLit *= moodTint * mix(1.0, 0.86, uNightFactor);
          petalLit = mix(petalLit, uFogColor, expFog * 0.22);
          gl_FragColor = vec4(clamp(petalLit, 0.0, 1.0), 1.0);
          return;
        }

        // Mode 0 (Bark), Mode 2 (Island), Mode 5 (3D Grass), Mode 6 (Mossy Stones)
        vec3 base = vColor;
        if (uMaterialMode > 1.5 && uMaterialMode < 6.5 && camDist < 19.0) {
          float grain = fbm(vWorldPos.xz * 2.2 + vWorldPos.y * 1.2);
          float micro = snoise(vWorldPos.xz * 11.0) * 0.5 + 0.5;
          base *= 0.88 + grain * 0.20 + (micro - 0.5) * 0.05;

          // Moss ONLY on top of sculpted river stones (Mode 6 — never leak onto Mode 7 piano/Namblee!)
          if (uMaterialMode > 5.5 && uMaterialMode < 6.5) {
            float moss = smoothstep(0.48, 0.82, N.y) * smoothstep(0.35, 0.72, grain);
            base = mix(base, vec3(0.30, 0.45, 0.25), moss * 0.65);
          }
        } else if (uMaterialMode > 6.5 && vWeight < 0.03 && vWeight >= 0.0 && camDist < 22.0) {
          // Subtle painterly meadow grain ONLY on Namblee island grass (not on piano, umbrella, bridge, or lanterns)
          float nGrain = fbm(vWorldPos.xz * 1.8);
          base *= 0.91 + nGrain * 0.16;
        }

        float NdotL = dot(N, L);
        float wrapDiff = smoothstep(-0.35, 0.85, NdotL);
        vec3 hemi = mix(uAmbientGnd, uAmbientSky, N.y * 0.5 + 0.5);
        vec3 lit = base * (hemi * 0.76 + uSunColor * wrapDiff * 0.50 * uSunIntensity);

        // Mode 2: Island tree shadow, moving wind-sheen across meadow & dynamic wet-shore tide
        if (uMaterialMode > 1.5 && uMaterialMode < 2.5) {
          float r = length(vWorldPos.xz);
          if (r < 5.8 && vWorldPos.y > -0.10) {
            float d = length(vWorldPos.xz - vec2(-L.x * 0.45, -L.z * 0.45));
            float sh = 1.0 - (uShadowStrength * 0.68) * (1.0 - smoothstep(0.2, uShadowRadius, d)) * (1.0 - uNightFactor * 0.5);
            lit *= sh;

            // Subtle traveling breeze wave gliding across the grass field
            float grassZone = smoothstep(1.0, 2.2, r) * (1.0 - smoothstep(4.2, 4.9, r));
            float breezeWave = 0.5 + 0.5 * sin(dot(vWorldPos.xz, vec2(0.58, 0.36)) - uFragTime * 2.15);
            lit *= 1.0 + (breezeWave - 0.5) * 0.075 * grassZone * (1.0 - uNightFactor * 0.6);

            if (uWaterShimmer > 0.001) {
              // Organic damp-soil enrichment + single feathery dew-mist halo (zero bullseye rings!)
              float dewNoise = fbm(vWorldPos.xz * 2.5 + vec2(uFragTime * 0.14, -uFragTime * 0.11));
              float soilMoist = exp(-r * r * 0.45) * uWaterShimmer;
              lit *= mix(1.0, 0.84, soilMoist * (0.65 + 0.35 * dewNoise));
              float waveR = (1.0 - uWaterShimmer) * 2.75 + 0.30;
              float softWave = exp(-pow((r - waveR) * 1.95, 2.0)) * smoothstep(3.4, 0.35, r) * uWaterShimmer;
              vec3 dewGlow = mix(vec3(0.72, 0.90, 0.98), vec3(1.0, 0.84, 0.91), dewNoise);
              lit += dewGlow * softWave * (0.13 + 0.07 * dewNoise);
            }
          }

          // Dynamic wet-sand shoreline darkening synced with the 3 directional lake waves
          float waveH = sin(dot(vWorldPos.xz, vec2(0.52, 0.28)) - uFragTime * 1.45) * 0.028
                      + sin(dot(vWorldPos.xz, vec2(-0.34, 0.66)) - uFragTime * 1.08 + 1.4) * 0.018;
          float wetMask = 1.0 - smoothstep(-0.15 + waveH, -0.02 + waveH, vWorldPos.y);
          lit *= mix(1.0, 0.68, wetMask * 0.85);
          vec3 Hw = normalize(L + V);
          float wetSpec = pow(max(dot(N, Hw), 0.0001), 36.0) * wetMask;
          lit += uSunColor * wetSpec * 0.26;
        }

        // Mode 6: Wet darkening at the base of shoreline river stones
        if (uMaterialMode > 5.5 && uMaterialMode < 6.5) {
          float wetStone = 1.0 - smoothstep(-0.15, -0.02, vWorldPos.y);
          lit *= mix(1.0, 0.66, wetStone * 0.85);
          vec3 Hs = normalize(L + V);
          lit += uSunColor * pow(max(dot(N, Hs), 0.0001), 28.0) * wetStone * 0.22;
        }

        // Mode 7: Ethereal Peach-Petal Bridge, Namblee Island, Ivory Piano & Glowing Lanterns
        if (uMaterialMode > 6.5) {
          float duskNight = clamp(uNightFactor + smoothstep(0.85, 0.35, uSunIntensity) * 0.65, 0.0, 1.0);
          float lanternStrength = mix(0.0, 1.45, duskNight);
          float dBridge = length(vWorldPos.xz - vec2(0.0, -8.8));
          float dNamblee = length(vWorldPos.xz - vec2(0.0, ${NAMBLEE_Z.toFixed(1)}));
          float warmPool = (exp(-dBridge * 0.24) * 0.85 + exp(-dNamblee * 0.16) * 0.65) * lanternStrength;

          if (vWeight > 1.5) {
            float flicker = 0.94 + 0.06 * sin(uFragTime * 7.2 + vWorldPos.z * 3.0);
            lit = vColor * (1.08 + lanternStrength * 0.85) * flicker;
          } else {
            lit += vColor * vec3(1.0, 0.76, 0.44) * warmPool * 0.38;
            if (vWeight > 1.05 && vWeight < 1.5) {
              // Ethereal pink-pearl bridge illusion aura
              float rim = pow(max(0.0001, 1.0 - max(0.0, dot(N, V))), 2.2);
              float pulse = 0.88 + 0.12 * sin(uFragTime * 1.8 + vWorldPos.z * 0.9);
              lit += vec3(1.0, 0.78, 0.88) * (rim * 0.38 + 0.08) * pulse * (0.55 + lanternStrength * 0.45);
            } else if (vWeight > 0.12) {
              // Subtle honed travertine stone grain on the architectural dais (vWeight ~ 0.22..0.28)
              if (vWeight > 0.20 && vWeight < 0.30) {
                float stGrain = fbm(vWorldPos.xz * 2.8);
                float stMicro = snoise(vWorldPos.xz * 14.0) * 0.5 + 0.5;
                lit *= 0.94 + stGrain * 0.09 + (stMicro - 0.5) * 0.025;
              }
              // Soft, organic sakura-silk & blush-gold marbling dissolved smoothly into the ivory piano lid!
              if (vWeight > 0.93 && vWeight < 1.02) {
                vec2 lp = (vWorldPos.xz - vec2(-2.35, ${(NAMBLEE_Z + 0.35).toFixed(2)})) * 2.2;
                float warp = fbm(lp * 1.45 + vec2(1.3, 2.7));
                float vein = sin(lp.x * 2.8 + lp.y * 1.9 + warp * 4.8);
                float softRibbon = smoothstep(0.32, 0.96, vein * 0.5 + 0.5) * smoothstep(0.28, 0.78, warp);
                float blushCloud = smoothstep(0.42, 0.82, fbm(lp * 0.95 - vec2(warp * 0.6)));
                lit = mix(lit, lit * vec3(1.00, 0.85, 0.90), blushCloud * 0.34);
                lit = mix(lit, lit * vec3(0.98, 0.76, 0.84) + vec3(0.05, 0.02, 0.03), softRibbon * 0.32);
              }
              vec3 R = reflect(-V, N);
              vec3 skyRefl = sampleSky(R, L);
              float fres = pow(max(0.0001, 1.0 - max(0.0, dot(N, V))), 3.2);
              lit = mix(lit, skyRefl, fres * vWeight * 0.42);
              vec3 Hp = normalize(L + V);
              lit += uSunColor * pow(max(dot(N, Hp), 0.0001), 28.0 + vWeight * 44.0) * vWeight * 0.32;
            }
          }
        }

        // Mode 5: Translucent warm rim on 3D grass blades
        if (uMaterialMode > 4.5 && uMaterialMode < 5.5) {
          float backLight = pow(max(dot(-V, L), 0.0001), 3.0) * vWeight;
          lit += uSunColor * backLight * 0.22 * (1.0 - uNightFactor);
        }

        // Mode 0: Soft root AO on peach tree bark
        if (uMaterialMode < 0.5) {
          float rootAO = smoothstep(-0.08, 0.35, vWorldPos.y);
          lit *= mix(0.84, 1.0, rootAO);
        }

        lit = mix(lit, uFogColor, expFog * 0.55);
        gl_FragColor = vec4(filmic(lit * 1.06), 1.0);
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
      uMaterialMode: gl.getUniformLocation(sceneProg, "uMaterialMode"),
      uCamPos: gl.getUniformLocation(sceneProg, "uCamPos"),
      uShadowRadius: gl.getUniformLocation(sceneProg, "uShadowRadius"),
      uShadowStrength: gl.getUniformLocation(sceneProg, "uShadowStrength"),
      uWaterShimmer: gl.getUniformLocation(sceneProg, "uWaterShimmer"),
      uSunDir: gl.getUniformLocation(sceneProg, "uSunDir"),
      uSunColor: gl.getUniformLocation(sceneProg, "uSunColor"),
      uSkyZenith: gl.getUniformLocation(sceneProg, "uSkyZenith"),
      uSkyMid: gl.getUniformLocation(sceneProg, "uSkyMid"),
      uSkyHorizon: gl.getUniformLocation(sceneProg, "uSkyHorizon"),
      uFogColor: gl.getUniformLocation(sceneProg, "uFogColor"),
      uAmbientSky: gl.getUniformLocation(sceneProg, "uAmbientSky"),
      uAmbientGnd: gl.getUniformLocation(sceneProg, "uAmbientGnd"),
      uWaterShallow: gl.getUniformLocation(sceneProg, "uWaterShallow"),
      uWaterDeep: gl.getUniformLocation(sceneProg, "uWaterDeep"),
      uMtnNear: gl.getUniformLocation(sceneProg, "uMtnNear"),
      uMtnMid: gl.getUniformLocation(sceneProg, "uMtnMid"),
      uMtnFar: gl.getUniformLocation(sceneProg, "uMtnFar"),
      uSunIntensity: gl.getUniformLocation(sceneProg, "uSunIntensity"),
      uFogDensity: gl.getUniformLocation(sceneProg, "uFogDensity"),
      uNightFactor: gl.getUniformLocation(sceneProg, "uNightFactor"),
    };

    // 2B. Ambient Sun Motes / Night Fireflies & Floating Mirror-Lake Petals Shader
    const ambientProg = createProgram(
      `
      precision mediump float;
      attribute vec3 aPos;
      attribute vec4 aInfo;
      uniform mat4 uMVP;
      uniform float uPixelRatio;
      varying float vType;
      varying float vAlpha;
      varying float vPhase;
      void main() {
        vType = aInfo.z;
        vAlpha = aInfo.w;
        vPhase = aInfo.y;
        gl_Position = uMVP * vec4(aPos, 1.0);
        float dist = max(1.5, gl_Position.w);
        gl_PointSize = clamp((aInfo.x * uPixelRatio * 220.0) / dist, 2.0, 22.0);
      }
      `,
      `
      precision mediump float;
      varying float vType;
      varying float vAlpha;
      varying float vPhase;
      uniform float uNightFactor;
      uniform float uTime;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        if (vType < 0.5) {
          float glow = exp(-d * d * 14.0);
          float pulse = 0.55 + 0.45 * sin(uTime * (1.4 + uNightFactor * 1.8) + vPhase);
          vec3 col = mix(vec3(1.0, 0.96, 0.84), vec3(1.0, 0.86, 0.46), uNightFactor);
          float strength = mix(0.42, 1.0, uNightFactor) * pulse;
          gl_FragColor = vec4(col, glow * vAlpha * strength);
        } else {
          float oval = length(vec2(uv.x * 1.45, uv.y * 0.95));
          if (oval > 0.48) discard;
          float soft = smoothstep(0.48, 0.18, oval);
          vec3 pCol = mix(vec3(0.98, 0.72, 0.81), vec3(0.70, 0.62, 0.78), uNightFactor * 0.55);
          gl_FragColor = vec4(pCol, soft * vAlpha);
        }
      }
      `
    );

    const ambLoc = {
      aPos: gl.getAttribLocation(ambientProg, "aPos"),
      aInfo: gl.getAttribLocation(ambientProg, "aInfo"),
      uMVP: gl.getUniformLocation(ambientProg, "uMVP"),
      uTime: gl.getUniformLocation(ambientProg, "uTime"),
      uPixelRatio: gl.getUniformLocation(ambientProg, "uPixelRatio"),
      uNightFactor: gl.getUniformLocation(ambientProg, "uNightFactor"),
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
    const stoneChunks = buildMossyStonesMesh(gl);
    const grassChunks = buildGrassTuftsMesh(gl, isLowPower);
    const horizonChunks = buildDistantHorizonAndIsletsMesh(gl, isLowPower);
    const waterChunks = buildLakeWaterMesh(gl);
    const pianoChunks = buildLakeGrandPianoMesh(gl);

    const ambRand = mulberry32(7788);
    const AMB_COUNT = isLowPower ? 26 : 44;
    const ambParticles = [];
    for (let i = 0; i < AMB_COUNT; i++) {
      const isWaterPetal = i >= Math.floor(AMB_COUNT * 0.65);
      const a = ambRand() * Math.PI * 2;
      const r = isWaterPetal ? 6.2 + ambRand() * 6.5 : 0.6 + ambRand() * 4.2;
      ambParticles.push({
        type: isWaterPetal ? 1 : 0,
        x: Math.cos(a) * r,
        y: isWaterPetal ? -0.11 : 0.4 + ambRand() * 3.2,
        z: Math.sin(a) * r,
        size: isWaterPetal ? 0.08 + ambRand() * 0.05 : 0.13 + ambRand() * 0.13,
        phase: ambRand() * 6.28,
        alpha: isWaterPetal ? 0.72 : 0.85,
      });
    }
    const ambData = new Float32Array(AMB_COUNT * 7);
    const ambVBO = gl.createBuffer();

    let currentMood = getVietnamMood();
    let lastMoodCheck = performance.now();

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
      const topY = 1.15 + (st / 10) * 2.35;
      const spread = 0.55 + (st / 10) * 1.95;
      for (let i = 0; i < 20; i++) {
        const ang = Math.random() * Math.PI * 2;
        const r = Math.pow(Math.random(), 0.7) * spread;
        waterDrops.push({
          x: Math.cos(ang) * r,
          y: topY + Math.random() * 1.15,
          z: Math.sin(ang) * r,
          vy: -(2.0 + Math.random() * 1.25),
          size: 0.026 + Math.random() * 0.018,
          alpha: 0.88,
        });
      }
      if (waterDrops.length > 38) {
        waterDrops.splice(0, waterDrops.length - 38);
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
    let lastZoneSeen = stateRef.current.activeZone;
    let lastPianoFocusSeen = stateRef.current.pianoFocused;
    let camDist = STAGE_VIEW_CONFIG[lastStageSeen - 1].camDist;
    let camTargetX = 0.0;
    let camTargetY = STAGE_VIEW_CONFIG[lastStageSeen - 1].camTargetY;
    let camTargetZ = 0.0;

    let targetAzimuth = camAzimuth;
    let targetElevation = camElevation;
    let targetDist = camDist;
    let targetCamX = 0.0;
    let targetCamY = camTargetY;
    let targetCamZ = 0.0;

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
        targetDist = clamp(targetDist - delta * 0.015, 2.4, 22.0);
      }
    };

    const onPointerUp = (e) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) lastPinchDist = 0;
    };

    const onWheel = (e) => {
      e.preventDefault();
      targetDist = clamp(targetDist + e.deltaY * 0.0045, 2.4, 22.0);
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
        isLowPower ? 1.2 : 1.65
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
      const curZone = stateRef.current.activeZone;
      const curPianoFocus = stateRef.current.pianoFocused;
      const viewCfg = STAGE_VIEW_CONFIG[curStage - 1];
      if (curStage !== lastStageSeen) {
        lastStageSeen = curStage;
        if (curZone === "tree") {
          targetDist = viewCfg.camDist;
          targetCamY = viewCfg.camTargetY;
        }
        syncParticles(curStage, viewCfg);
      }
      if (curZone !== lastZoneSeen || curPianoFocus !== lastPianoFocusSeen) {
        lastZoneSeen = curZone;
        lastPianoFocusSeen = curPianoFocus;
        if (curZone === "namblee" && curPianoFocus) {
          // Cinematic close-up glide right onto the Ivory Grand Piano using shortest angular path (never whip-spins!)
          targetCamX = -2.35;
          targetCamY = 1.25;
          targetCamZ = NAMBLEE_Z + 0.45;
          targetDist = 4.65;
          targetElevation = 0.26;
          const twoPi = Math.PI * 2;
          const delta = (((0.42 - camAzimuth + Math.PI) % twoPi) + twoPi) % twoPi - Math.PI;
          targetAzimuth = camAzimuth + delta;
        } else if (curZone === "namblee") {
          // Keep current viewing azimuth smoothly — no jarring snap-spin when closing piano or arriving
          targetCamX = 0.0;
          targetCamY = 1.0;
          targetCamZ = NAMBLEE_Z;
          targetDist = 11.8;
          targetElevation = 0.28;
        } else {
          // Keep current viewing azimuth smoothly when returning to Vườn
          targetCamX = 0.0;
          targetCamY = viewCfg.camTargetY;
          targetCamZ = 0.0;
          targetDist = viewCfg.camDist;
          targetElevation = 0.42;
        }
      }

      if (
        stateRef.current.autoRotate &&
        !curPianoFocus &&
        !reduceMotion &&
        pointers.size === 0
      ) {
        targetAzimuth += dt * 0.075;
      }

      const prevAz = camAzimuth;
      const glideK = 1.0 - Math.exp(-4.5 * dt);
      camAzimuth = lerp(camAzimuth, targetAzimuth, 0.12);
      camElevation = lerp(camElevation, targetElevation, 0.12);
      camDist = lerp(camDist, targetDist, 0.09);
      camTargetX = lerp(camTargetX, targetCamX, glideK);
      camTargetY = lerp(camTargetY, targetCamY, glideK);
      camTargetZ = lerp(camTargetZ, targetCamZ, glideK);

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
        camTargetX + Math.sin(camAzimuth) * cosE * effectiveCamDist,
        camTargetY + Math.sin(camElevation) * effectiveCamDist,
        camTargetZ + Math.cos(camAzimuth) * cosE * effectiveCamDist,
      ];

      const baseFovy = Math.PI / 4.25;
      const fovy =
        aspect < 1.0
          ? 2.0 * Math.atan(Math.tan(baseFovy * 0.5) / Math.max(0.54, aspect * 0.92))
          : baseFovy;
      // Tightened near/far (0.85..135) boosts depth precision >11x on 16-bit Android WebView GPUs (zero Z-fighting!)
      const proj = mat4Perspective(fovy, aspect, 0.85, 135.0);
      const view = mat4LookAt(eye, [camTargetX, camTargetY, camTargetZ], [0, 1, 0]);
      const mvp = mat4Multiply(proj, view);

      // Refresh Vietnam time-of-day mood every 15s (smoothly follows Asia/Ho_Chi_Minh)
      if (now - lastMoodCheck > 15000) {
        currentMood = getVietnamMood();
        lastMoodCheck = now;
      }
      const mood = currentMood;

      const camFwd = v3.norm(v3.sub([camTargetX, camTargetY, camTargetZ], eye));
      const camRight = v3.norm(v3.cross(camFwd, [0, 1, 0]));
      const camUp = v3.cross(camRight, camFwd);

      const treeMeshes = ensureStageMeshes(curStage);
      const timeInput = reduceMotion ? 0.0 : tSec;

      // 1) Draw True-3D Atmospheric Sky Backdrop (Vietnam Time-of-Day)
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(skyProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, skyVBO);
      gl.enableVertexAttribArray(skyLoc.aPos);
      gl.vertexAttribPointer(skyLoc.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform3fv(skyLoc.uCamRight, camRight);
      gl.uniform3fv(skyLoc.uCamUp, camUp);
      gl.uniform3fv(skyLoc.uCamFwd, camFwd);
      gl.uniform1f(skyLoc.uTanFov, Math.tan(fovy * 0.5));
      gl.uniform1f(skyLoc.uAspect, aspect);
      gl.uniform1f(skyLoc.uTime, timeInput);
      gl.uniform3fv(skyLoc.uSkyZenith, mood.skyZenith);
      gl.uniform3fv(skyLoc.uSkyMid, mood.skyMid);
      gl.uniform3fv(skyLoc.uSkyHorizon, mood.skyHorizon);
      gl.uniform3fv(skyLoc.uFogColor, mood.fogColor);
      gl.uniform3fv(skyLoc.uSunDir, mood.sunDir);
      gl.uniform3fv(skyLoc.uSunColor, mood.sunColor);
      gl.uniform3fv(skyLoc.uCloudLight, mood.cloudLight);
      gl.uniform3fv(skyLoc.uCloudShade, mood.cloudShade);
      gl.uniform1f(skyLoc.uNightFactor, mood.nightFactor);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disableVertexAttribArray(skyLoc.aPos);

      // 2) Draw 3D Mirror Lake, Karst Mountains, Painterly Island, Stones, Grass, Peach Tree & Visitor Flowers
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
      gl.uniform3fv(sLoc.uSunDir, mood.sunDir);
      gl.uniform3fv(sLoc.uSunColor, mood.sunColor);
      gl.uniform3fv(sLoc.uSkyZenith, mood.skyZenith);
      gl.uniform3fv(sLoc.uSkyMid, mood.skyMid);
      gl.uniform3fv(sLoc.uSkyHorizon, mood.skyHorizon);
      gl.uniform3fv(sLoc.uFogColor, mood.fogColor);
      gl.uniform3fv(sLoc.uAmbientSky, mood.ambientSky);
      gl.uniform3fv(sLoc.uAmbientGnd, mood.ambientGnd);
      gl.uniform3fv(sLoc.uWaterShallow, mood.waterShallow);
      gl.uniform3fv(sLoc.uWaterDeep, mood.waterDeep);
      gl.uniform3fv(sLoc.uMtnNear, mood.mtnNear);
      gl.uniform3fv(sLoc.uMtnMid, mood.mtnMid);
      gl.uniform3fv(sLoc.uMtnFar, mood.mtnFar);
      gl.uniform1f(sLoc.uSunIntensity, mood.sunIntensity);
      gl.uniform1f(sLoc.uFogDensity, mood.fogDensity);
      gl.uniform1f(sLoc.uNightFactor, mood.nightFactor);

      // A. Painterly central grass island (mode 2), mossy river stones (mode 6), swaying 3D grass (mode 5) & karst mountains (mode 4)
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.uniform1f(sLoc.uTreeScale, 1.0);
      gl.uniform1f(sLoc.uWaterPulse, 0.0);
      gl.uniform1f(sLoc.uSpinBend, 0.0);
      gl.uniform1f(sLoc.uWindGust, 0.0);
      gl.uniform1f(sLoc.uMaterialMode, 2.0);
      gl.uniform1f(sLoc.uWaterShimmer, waterShimmer);
      drawChunks(islandChunks);

      gl.uniform1f(sLoc.uWaterShimmer, 0.0);
      gl.uniform1f(sLoc.uMaterialMode, 6.0);
      drawChunks(stoneChunks);

      gl.disable(gl.CULL_FACE);
      gl.uniform1f(sLoc.uMaterialMode, 5.0);
      drawChunks(grassChunks);

      gl.uniform1f(sLoc.uMaterialMode, 4.0);
      drawChunks(horizonChunks);

      // A2. Poetic 3D Ivory Grand Piano on Misty Wooden Pier + Wagasa Umbrella + Lanterns (mode 7)
      gl.uniform1f(sLoc.uMaterialMode, 7.0);
      drawChunks(pianoChunks);

      // B. Peach tree trunk & branches (mode 0) — 100% preserved 10 stages!
      gl.enable(gl.CULL_FACE);
      gl.uniform1f(sLoc.uTreeScale, stateRef.current.microScale);
      gl.uniform1f(sLoc.uWaterPulse, waterPulse);
      gl.uniform1f(sLoc.uSpinBend, reduceMotion ? 0.0 : windBend);
      gl.uniform1f(sLoc.uWindGust, reduceMotion ? 0.0 : windGust);
      gl.uniform1f(sLoc.uMaterialMode, 0.0);
      drawChunks(treeMeshes.barkChunks);

      // C. Peach blossoms & spring leaves (mode 1) — 100% preserved!
      gl.disable(gl.CULL_FACE);
      gl.uniform1f(sLoc.uMaterialMode, 1.0);
      drawChunks(treeMeshes.foliageChunks);

      // D. Sculpted 3D Visitor Flowers on the 50 slots (mode 1) — 100% preserved!
      if (visitorFlowerData.chunks.length > 0) {
        gl.uniform1f(sLoc.uTreeScale, 1.0);
        gl.uniform1f(sLoc.uWaterPulse, waterPulse * 0.4);
        gl.uniform1f(sLoc.uSpinBend, reduceMotion ? 0.0 : windBend * 0.45);
        gl.uniform1f(sLoc.uWindGust, reduceMotion ? 0.0 : windGust * 0.5);
        drawChunks(visitorFlowerData.chunks);
      }

      // E. Opaque Mirror Lake water surface (mode 3) — polygonOffset guarantees zero Z-fighting against islands on 16-bit GPUs
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(2.5, 4.0);
      gl.uniform1f(sLoc.uTreeScale, 1.0);
      gl.uniform1f(sLoc.uWaterPulse, 0.0);
      gl.uniform1f(sLoc.uSpinBend, 0.0);
      gl.uniform1f(sLoc.uWindGust, 0.0);
      gl.uniform1f(sLoc.uMaterialMode, 3.0);
      gl.uniform1f(sLoc.uWaterShimmer, 0.0);
      drawChunks(waterChunks);
      gl.disable(gl.POLYGON_OFFSET_FILL);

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
            el.style.transform = `translate3d(${projPt.sx.toFixed(1)}px, ${projPt.sy.toFixed(1)}px, 0) translate(-50%, 4px) scale(${pScale.toFixed(3)})`;
            el.style.zIndex = String(Math.round((1 - projPt.depth) * 10) + 15);
          }
        }
      }

      // Project 3D Grand Piano body center for direct-tap hitbox & floating 3D musical notes
      if (pianoAnchorRef && pianoAnchorRef.current) {
        const pEl = pianoAnchorRef.current;
        if (curZone === "namblee") {
          const pPt = projectToScreen(mvp, -2.35, 1.35, NAMBLEE_Z + 0.35, cssW, cssH);
          if (!pPt) {
            pEl.style.opacity = "0";
            pEl.style.pointerEvents = "none";
          } else {
            const pScale = clamp(10.5 / Math.max(2.5, pPt.cw), 0.55, 2.2);
            pEl.style.opacity = "1";
            pEl.style.pointerEvents = curPianoFocus ? "none" : "auto";
            pEl.style.transform = `translate3d(${pPt.sx.toFixed(1)}px, ${pPt.sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${pScale.toFixed(3)})`;
          }
        } else {
          pEl.style.opacity = "0";
          pEl.style.pointerEvents = "none";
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

        // 3B) Ambient Sun Motes / Night Fireflies & Floating Mirror-Lake Petals
        for (let i = 0; i < AMB_COUNT; i++) {
          const ap = ambParticles[i];
          if (ap.type === 0) {
            ap.x += Math.sin(tSec * 0.55 + ap.phase) * 0.14 * dt;
            ap.y += Math.cos(tSec * 0.48 + ap.phase * 1.3) * 0.08 * dt;
            ap.z += Math.cos(tSec * 0.50 + ap.phase * 0.7) * 0.14 * dt;
            ap.y = clamp(ap.y, 0.35, 3.6);
          } else {
            const a = Math.atan2(ap.z, ap.x) + dt * 0.025;
            const r = Math.hypot(ap.x, ap.z);
            ap.x = Math.cos(a) * r;
            ap.z = Math.sin(a) * r;
            ap.y = -0.11 + Math.sin(tSec * 1.4 + ap.phase) * 0.008;
          }
          const o = i * 7;
          ambData[o] = ap.x;
          ambData[o + 1] = ap.y;
          ambData[o + 2] = ap.z;
          ambData[o + 3] = ap.size;
          ambData[o + 4] = ap.phase;
          ambData[o + 5] = ap.type;
          ambData[o + 6] = ap.alpha;
        }

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.useProgram(ambientProg);
        gl.bindBuffer(gl.ARRAY_BUFFER, ambVBO);
        gl.bufferData(gl.ARRAY_BUFFER, ambData, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(ambLoc.aPos);
        gl.enableVertexAttribArray(ambLoc.aInfo);
        gl.vertexAttribPointer(ambLoc.aPos, 3, gl.FLOAT, false, 7 * 4, 0);
        gl.vertexAttribPointer(ambLoc.aInfo, 4, gl.FLOAT, false, 7 * 4, 12);
        gl.uniformMatrix4fv(ambLoc.uMVP, false, mvp);
        gl.uniform1f(ambLoc.uTime, timeInput);
        gl.uniform1f(ambLoc.uPixelRatio, dpr);
        gl.uniform1f(ambLoc.uNightFactor, mood.nightFactor);
        gl.drawArrays(gl.POINTS, 0, AMB_COUNT);
        gl.disableVertexAttribArray(ambLoc.aPos);
        gl.disableVertexAttribArray(ambLoc.aInfo);
        gl.depthMask(true);
        gl.disable(gl.BLEND);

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
      disposeChunks(gl, stoneChunks);
      disposeChunks(gl, grassChunks);
      disposeChunks(gl, horizonChunks);
      disposeChunks(gl, waterChunks);
      disposeChunks(gl, pianoChunks);
      if (activeStageMeshes) {
        disposeChunks(gl, activeStageMeshes.barkChunks);
        disposeChunks(gl, activeStageMeshes.foliageChunks);
      }
      disposeChunks(gl, visitorFlowerData.chunks);
      gl.deleteBuffer(skyVBO);
      gl.deleteBuffer(ambVBO);
      gl.deleteBuffer(particleVBO);
      gl.deleteBuffer(ribbonVBO);
      gl.deleteProgram(skyProg);
      gl.deleteProgram(sceneProg);
      gl.deleteProgram(ambientProg);
      gl.deleteProgram(particleProg);
      gl.deleteProgram(ribbonProg);
    };
  }, [flowerAnchorRefs, pianoAnchorRef]);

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
