export interface CircleCollider {
  x: number;
  z: number;
  r: number;
  minY?: number;
  maxY?: number;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
}

export const WORLD_BOUNDS = {
  minX: -50.5,
  maxX: 50.5,
  minZ: -52.5,
  maxZ: 46.5,
};

// Solid architectural footprints that block horizontal player movement when at matching elevation
const CIRCLE_COLLIDERS: CircleCollider[] = [
  // 4 Corner Minarets on the marble plinth
  { x: 15.2, z: -12.8, r: 2.1, minY: 0, maxY: 25 },
  { x: -15.2, z: -12.8, r: 2.1, minY: 0, maxY: 25 },
  { x: 15.2, z: -43.2, r: 2.1, minY: 0, maxY: 25 },
  { x: -15.2, z: -43.2, r: 2.1, minY: 0, maxY: 25 },
  // Central onion dome drum on the roof terrace
  { x: 0, z: -28, r: 6.4, minY: 14.5, maxY: 34 },
  // 4 Roof Chhatri pavilions (columns base) on roof terrace
  { x: 6.2, z: -21.8, r: 1.5, minY: 14.5, maxY: 22 },
  { x: -6.2, z: -21.8, r: 1.5, minY: 14.5, maxY: 22 },
  { x: 6.2, z: -34.2, r: 1.5, minY: 14.5, maxY: 22 },
  { x: -6.2, z: -34.2, r: 1.5, minY: 14.5, maxY: 22 },
];

const BOX_COLLIDERS: BoxCollider[] = [
  // Main Mausoleum core walls (from plinth y=2.4 up to roof y=14.8)
  { minX: -10.5, maxX: 10.5, minZ: -38.5, maxZ: -17.5, minY: 2.0, maxY: 13.7 },
  // Mosque (West)
  { minX: -43.5, maxX: -32.5, minZ: -39.5, maxZ: -16.5, minY: 0, maxY: 16 },
  // Jawab (East)
  { minX: 32.5, maxX: 43.5, minZ: -39.5, maxZ: -16.5, minY: 0, maxY: 16 },
  // Great Southern Gate flanking walls (open central arch x in [-3.5, 3.5])
  { minX: -13.5, maxX: -3.5, minZ: 39.2, maxZ: 45.2, minY: 0, maxY: 16 },
  { minX: 3.5, maxX: 13.5, minZ: 39.2, maxZ: 45.2, minY: 0, maxY: 16 },
];

/**
 * Analytical walkable surface height at world (x, z) given the player's current elevation Y.
 * Supports:
 * - Garden ground (y = 0) & paved paths (y = 0.05)
 * - Central Lotus Tank marble deck (y = 0.35)
 * - Red Sandstone Forecourt & front steps (y = 0.6)
 * - Grand Front Plinth Staircase (z: -5.5 -> -10.0, y: 0.6 -> 2.4)
 * - White Marble Plinth (y = 2.4)
 * - East Restoration Scaffolding Ramp & Switchback up to Mausoleum Roof Terrace (y = 2.4 -> 14.8)
 * - Mausoleum Roof Terrace (y = 14.8)
 */
export function getGroundHeight(x: number, z: number, currentY = 0): number {
  let height = 0;

  // Paved sandstone paths & forecourt
  if (Math.abs(x) <= 6.8 && z >= -10 && z <= 39) {
    height = Math.max(height, 0.05);
  }
  if (z >= 7.2 && z <= 11.8 && x >= -48 && x <= 48) {
    height = Math.max(height, 0.05);
  }

  // Central Hauz-i-Kawsar Lotus Tank deck
  if (x >= -5.6 && x <= 5.6 && z >= 4.0 && z <= 15.0) {
    // Inner pool rim is slightly lower but walkable rim around edge
    const inInnerPool = Math.abs(x) < 2.8 && z > 6.6 && z < 12.4;
    height = Math.max(height, inInnerPool ? 0.12 : 0.35);
  }

  // Red Sandstone Forecourt terrace
  if (x >= -46 && x <= 46 && z >= -48 && z <= -10.5) {
    height = Math.max(height, 0.6);
  } else if (x >= -46 && x <= 46 && z > -10.5 && z <= -9.0) {
    // Front transition step onto forecourt
    const t = (-9.0 - z) / 1.5;
    height = Math.max(height, 0.05 + t * 0.55);
  }

  // Grand Front Staircase to White Marble Plinth
  if (x >= -4.4 && x <= 4.4 && z >= -10.2 && z <= -5.2) {
    const t = Math.min(1, Math.max(0, (-5.2 - z) / 4.8));
    height = Math.max(height, 0.6 + t * 1.8);
  }

  // White Marble Plinth deck
  if (x >= -18.0 && x <= 18.0 && z >= -46.0 && z <= -10.0) {
    height = Math.max(height, 2.4);
  }

  // East Restoration Scaffolding Stairway (connects Plinth y=2.4 to Roof Terrace y=14.8)
  // Lower flight: x in [11.2, 14.4], z from -16.5 (y=2.4) to -28.5 (y=8.6)
  if (x >= 11.0 && x <= 14.6 && z >= -29.0 && z <= -16.0) {
    if (currentY >= 1.5 && currentY <= 10.5) {
      const t = Math.min(1, Math.max(0, (-16.5 - z) / 12.0));
      height = Math.max(height, 2.4 + t * 6.2);
    }
  }
  // Mid-landing platform at z in [-32.0, -28.5], x in [10.8, 14.6], y = 8.6
  if (x >= 10.6 && x <= 14.6 && z >= -32.2 && z <= -28.5 && currentY >= 6.8) {
    height = Math.max(height, 8.6);
  }
  // Upper flight: x in [10.7, 13.0], z from -28.5 (y=8.6) to -19.5 (y=14.8)
  if (x >= 10.7 && x <= 13.0 && z >= -29.0 && z <= -18.5 && currentY >= 7.8) {
    const t = Math.min(1, Math.max(0, (z - -28.5) / 9.0));
    height = Math.max(height, 8.6 + t * 6.2);
  }
  // Top bridge connecting upper flight onto Mausoleum Roof Terrace
  if (x >= 9.5 && x <= 13.0 && z >= -22.5 && z <= -18.2 && currentY >= 12.5) {
    height = Math.max(height, 14.8);
  }

  // Mausoleum Roof Terrace (y = 14.8)
  if (x >= -10.5 && x <= 10.5 && z >= -38.5 && z <= -17.5 && currentY >= 12.8) {
    height = Math.max(height, 14.8);
  }

  return height;
}

/**
 * Resolves horizontal collisions against solid monument structures & outer perimeter boundaries.
 */
export function resolveWorldCollision(
  x: number,
  z: number,
  y: number,
  radius = 0.45,
): { x: number; z: number } {
  let nx = Math.max(WORLD_BOUNDS.minX, Math.min(WORLD_BOUNDS.maxX, x));
  let nz = Math.max(WORLD_BOUNDS.minZ, Math.min(WORLD_BOUNDS.maxZ, z));

  // Prevent walking directly up the sheer 1.8m vertical edge of the marble plinth except via the grand front stairs
  const onPlinthWallY = y >= 0.4 && y < 2.05;
  if (onPlinthWallY) {
    const inFrontStairs = nx >= -4.4 && nx <= 4.4 && nz >= -10.4 && nz <= -5.0;
    if (!inFrontStairs) {
      const pMinX = -18.0 - radius;
      const pMaxX = 18.0 + radius;
      const pMinZ = -46.0 - radius;
      const pMaxZ = -10.0 + radius;
      if (nx > pMinX && nx < pMaxX && nz > pMinZ && nz < pMaxZ) {
        const dLeft = Math.abs(nx - pMinX);
        const dRight = Math.abs(pMaxX - nx);
        const dBack = Math.abs(nz - pMinZ);
        const dFront = Math.abs(pMaxZ - nz);
        const minD = Math.min(dLeft, dRight, dBack, dFront);
        if (minD === dFront) nz = pMaxZ;
        else if (minD === dBack) nz = pMinZ;
        else if (minD === dLeft) nx = pMinX;
        else nx = pMaxX;
      }
    }
  }

  for (const box of BOX_COLLIDERS) {
    if (box.minY !== undefined && y < box.minY - 0.5) continue;
    if (box.maxY !== undefined && y > box.maxY) continue;

    const minX = box.minX - radius;
    const maxX = box.maxX + radius;
    const minZ = box.minZ - radius;
    const maxZ = box.maxZ + radius;
    if (nx > minX && nx < maxX && nz > minZ && nz < maxZ) {
      const dLeft = Math.abs(nx - minX);
      const dRight = Math.abs(maxX - nx);
      const dBack = Math.abs(nz - minZ);
      const dFront = Math.abs(maxZ - nz);
      const minD = Math.min(dLeft, dRight, dBack, dFront);
      if (minD === dLeft) nx = minX;
      else if (minD === dRight) nx = maxX;
      else if (minD === dBack) nz = minZ;
      else nz = maxZ;
    }
  }

  for (const c of CIRCLE_COLLIDERS) {
    if (c.minY !== undefined && y < c.minY - 0.5) continue;
    if (c.maxY !== undefined && y > c.maxY) continue;

    const dx = nx - c.x;
    const dz = nz - c.z;
    const distSq = dx * dx + dz * dz;
    const minDist = c.r + radius;
    if (distSq < minDist * minDist && distSq > 1e-6) {
      const dist = Math.sqrt(distSq);
      const push = (minDist - dist) / dist;
      nx += dx * push;
      nz += dz * push;
    }
  }

  return { x: nx, z: nz };
}

/**
 * Spring-arm camera obstruction check: samples along the ray from player head to desired camera
 * position and pulls the camera in smoothly if it intersects monument walls, minarets, gates, or ground.
 */
export function resolveCameraObstruction(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
): { x: number; y: number; z: number } {
  const steps = 10;
  let safeT = 1.0;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = ox + (dx - ox) * t;
    const py = oy + (dy - oy) * t;
    const pz = oz + (dz - oz) * t;

    // Ground clearance
    const gh = getGroundHeight(px, pz, py);
    if (py < gh + 0.55) {
      safeT = Math.max(0.25, (i - 0.5) / steps);
      break;
    }

    // Outer garden wall bounds
    if (px < -51.5 || px > 51.5 || pz < -53.5 || pz > 47.0) {
      safeT = Math.max(0.28, (i - 0.7) / steps);
      break;
    }

    // Solid architectural volumes
    let hit = false;
    for (const box of BOX_COLLIDERS) {
      if (box.minY !== undefined && py < box.minY) continue;
      if (box.maxY !== undefined && py > box.maxY) continue;
      if (
        px > box.minX - 0.35 &&
        px < box.maxX + 0.35 &&
        pz > box.minZ - 0.35 &&
        pz < box.maxZ + 0.35
      ) {
        hit = true;
        break;
      }
    }
    if (!hit) {
      for (const c of CIRCLE_COLLIDERS) {
        if (c.minY !== undefined && py < c.minY) continue;
        if (c.maxY !== undefined && py > c.maxY) continue;
        const ddx = px - c.x;
        const ddz = pz - c.z;
        const r = c.r + 0.45;
        if (ddx * ddx + ddz * ddz < r * r) {
          hit = true;
          break;
        }
      }
    }

    if (hit) {
      safeT = Math.max(0.25, (i - 0.8) / steps);
      break;
    }
  }

  const rx = ox + (dx - ox) * safeT;
  const rz = oz + (dz - oz) * safeT;
  const ry = Math.max(getGroundHeight(rx, rz, dy) + 0.65, oy + (dy - oy) * safeT);
  return { x: rx, y: ry, z: rz };
}

