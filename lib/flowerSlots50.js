export const FLOWERS_PER_PAGE = 50;
export const ISLAND_RADIUS = 5.35;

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

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Độ cao bề mặt đảo cỏ xanh mượt mà dốc dần xuống mép nước hồ (r = 4.85)
 */
export function islandSurfaceY(r, theta = 0) {
  if (r >= ISLAND_RADIUS) return -0.24;
  const dome = 0.3 * Math.cos(clamp(r / ISLAND_RADIUS, 0, 1) * Math.PI * 0.5);
  const shoreDip = -0.24 * smoothstep(4.25, ISLAND_RADIUS, r);
  const undulation =
    (0.028 * Math.sin(theta * 3.0 + r * 1.1) +
      0.016 * Math.cos(theta * 5.0 - r * 1.7)) *
    smoothstep(0.45, 1.5, r) *
    (1.0 - smoothstep(4.0, ISLAND_RADIUS, r));
  return dome + shoreDip + undulation;
}

/**
 * 50 vị trí phân bố đều quanh gốc cây đào (tỉ lệ vàng Vogel)
 * sau đó xáo trộn cố định thành thứ tự ngẫu nhiên 1..50 (có sắp đặt, không bao giờ đè nhau).
 */
function buildEvenShuffled50Slots() {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const rMin = 1.78;
  const rMax = 4.58;
  const rawPoints = [];

  for (let k = 0; k < FLOWERS_PER_PAGE; k++) {
    const frac = (k + 0.5) / FLOWERS_PER_PAGE;
    const r = Math.sqrt(rMin * rMin + frac * (rMax * rMax - rMin * rMin));
    const angle = k * goldenAngle;
    const x = Number((Math.cos(angle) * r).toFixed(4));
    const z = Number((Math.sin(angle) * r).toFixed(4));
    const y = Number(islandSurfaceY(r, angle).toFixed(4));
    // Assign 4 cohesive flower species along the Vogel spiral (k % 4) so spatial distribution
    // is permanently fixed, maximally even (13/13/12/12), and never clumps the same flower together!
    rawPoints.push({
      x,
      y,
      z,
      r: Number(r.toFixed(4)),
      angle: Number(angle.toFixed(4)),
      flowerType: k % 4,
    });
  }

  // Fisher-Yates shuffle cố định để số 1..50 mọc rải đều ngẫu nhiên quanh sân
  const rand = mulberry32(20261128);
  for (let i = rawPoints.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = rawPoints[i];
    rawPoints[i] = rawPoints[j];
    rawPoints[j] = tmp;
  }

  return rawPoints.map((pt, idx) => ({
    slotNumber: idx + 1,
    ...pt,
  }));
}

export const FLOWER_SLOTS_50 = buildEvenShuffled50Slots();
