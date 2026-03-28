/** 字符串种子 → 确定性 PRNG（Mulberry32） */

export function seedToUint(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * @param {string} seedStr
 * @returns {{ next: () => number, int: (n: number) => number, shuffle: <T>(arr: T[]) => T[] }}
 */
export function createRng(seedStr) {
  let a = seedToUint(String(seedStr));
  if (a === 0) a = 0x811c9dc5;

  function next() {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function int(n) {
    if (n <= 0) return 0;
    return Math.floor(next() * n);
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = int(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  return { next, int, shuffle };
}

export function randomSeedString() {
  if (globalThis.crypto?.getRandomValues) {
    const u = new Uint32Array(4);
    crypto.getRandomValues(u);
    return Array.from(u, (x) => x.toString(36)).join("");
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}
