import { countSolutions } from "./solver.js";
import { createRng, randomSeedString } from "./rng.js";

const REGION_PALETTES = [
  ["#c8e6c9", "#ffccbc", "#b3e5fc", "#e1bee7", "#fff9c4", "#f8bbd9", "#d1c4e9", "#b2dfdb"],
];

/** @typedef {{ next: () => number, int: (n: number) => number, shuffle: <T>(a: T[]) => T[] }} Rng */

/** 生成一行 N 个列号的合法排列：任意两格 Chebyshev 距离 >= 2 */
function randomValidPermutation(n, tries, rng) {
  const cols = Array.from({ length: n }, (_, i) => i);
  for (let t = 0; t < tries; t++) {
    rng.shuffle(cols);
    let ok = true;
    for (let i = 0; i < n && ok; i++) {
      for (let j = i + 1; j < n; j++) {
        if (Math.max(Math.abs(i - j), Math.abs(cols[i] - cols[j])) < 2) {
          ok = false;
          break;
        }
      }
    }
    if (ok) return cols.slice();
  }
  return null;
}

/** 根据解格 (r,c) 生长连通区域，每个区域恰含一个解格 */
function growRegionsFromSolution(n, solutionCols, rng) {
  const owner = Array.from({ length: n }, () => Array(n).fill(-1));
  const seeds = [];
  for (let r = 0; r < n; r++) {
    const c = solutionCols[r];
    owner[r][c] = r;
    seeds.push([r, c, r]);
  }

  const unassigned = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (owner[r][c] === -1) unassigned.push([r, c]);
    }
  }
  rng.shuffle(unassigned);

  for (const [r, c] of unassigned) {
    const neighbors = [];
    const dirs = [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ];
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
      if (owner[nr][nc] >= 0) neighbors.push(owner[nr][nc]);
    }
    if (neighbors.length === 0) {
      owner[r][c] = rng.int(n);
      continue;
    }
    owner[r][c] = neighbors[rng.int(neighbors.length)];
  }

  const regions = Array.from({ length: n }, () => Array(n).fill(0));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      regions[r][c] = owner[r][c];
    }
  }
  return regions;
}

/** 修正：确保每个标号 0..n-1 的区域都至少出现一次 */
function relabelRegions(n, regions) {
  const present = new Set();
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) present.add(regions[r][c]);
  }
  const ids = Array.from(present).sort((a, b) => a - b);
  if (ids.length === n) {
    const map = new Map();
    ids.forEach((id, i) => map.set(id, i));
    return regions.map((row) => row.map((x) => map.get(x)));
  }
  return null;
}

/**
 * 尝试生成唯一解关卡
 * @param {Rng} rng
 * @returns {{ n: number, regions: number[][], solution: number[], colors: string[] } | null}
 */
export function generateUniqueLevel(n, maxAttempts = 400, rng = createRng(randomSeedString())) {
  const permTries = Math.max(8000, n * 2000);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const perm = randomValidPermutation(n, permTries, rng);
    if (!perm) continue;
    let regions = growRegionsFromSolution(n, perm, rng);
    const fixed = relabelRegions(n, regions);
    if (!fixed) continue;
    regions = fixed;
    if (countSolutions(n, regions, 2) !== 1) continue;

    const palette = REGION_PALETTES[0].slice(0, n);
    rng.shuffle(palette);

    return {
      n,
      regions,
      solution: perm,
      colors: palette,
    };
  }
  return null;
}

/**
 * 用固定种子生成与 `n` 对应的唯一解关卡（可用于分享链接复现）
 * @returns {{ n: number, regions: number[][], solution: number[], colors: string[], seed: string } | null}
 */
export function generateUniqueLevelFromSeed(n, seedStr, maxAttempts = 4000) {
  const rng = createRng(`${n}|${seedStr}`);
  const level = generateUniqueLevel(n, maxAttempts, rng);
  if (!level) return null;
  return { ...level, seed: String(seedStr) };
}

export { randomSeedString } from "./rng.js";

export function buildLevelPack(sizes) {
  const levels = [];
  const themes = ["春野", "花坡", "湖畔", "云杉", "暮色", "星莓", "暖风", "雨后"];
  let idx = 0;
  for (const n of sizes) {
    const g = generateUniqueLevel(n, n <= 5 ? 500 : 1200);
    if (g) {
      levels.push({
        id: idx + 1,
        name: themes[Math.min(idx, themes.length - 1)],
        ...g,
      });
      idx++;
    }
  }
  if (levels.length === 0) {
    const fallback = generateUniqueLevel(4, 5000);
    if (fallback) {
      levels.push({ id: 1, name: "春野", ...fallback });
    }
  }
  return levels;
}
