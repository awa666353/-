import { countSolutions, findOneSolution } from "./solver.js";

function chebyshev(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

export class PonyPastureGame {
  /**
   * @param {{ n: number, regions: number[][], solution: number[], colors: string[], name?: string, id?: number }} level
   */
  constructor(level) {
    this.level = level;
    this.n = level.n;
    this.regions = level.regions;
    this.colors = level.colors;
    /** @type {Set<string>} */
    this.excluded = new Set();
    /** @type {Set<string>} 双击确认且与谜底一致 */
    this.confirmed = new Set();
    this.cachedSolution = level.solution
      ? level.solution.slice()
      : findOneSolution(this.n, this.regions);
  }

  key(r, c) {
    return `${r},${c}`;
  }

  isExcluded(r, c) {
    return this.excluded.has(this.key(r, c));
  }

  isConfirmed(r, c) {
    return this.confirmed.has(this.key(r, c));
  }

  getConfirmedList() {
    return Array.from(this.confirmed.keys()).map((k) => {
      const [r, c] = k.split(",").map(Number);
      return { r, c };
    });
  }

  /** 单击：切换「排除」叉叉；已确认的格不可切换 */
  toggleExclude(r, c) {
    const k = this.key(r, c);
    if (this.confirmed.has(k)) return { ok: false, reason: "confirmed" };
    if (this.excluded.has(k)) {
      this.excluded.delete(k);
      return { ok: true, action: "unexclude" };
    }
    this.excluded.add(k);
    return { ok: true, action: "exclude" };
  }

  /**
   * 涂抹一笔：`add` 只加叉，`clear` 只去叉（已由确认的格不动）
   * @param {"add"|"clear"} mode
   */
  paintStrokeCell(r, c, mode) {
    const k = this.key(r, c);
    if (this.confirmed.has(k)) return { changed: false };
    if (mode === "add") {
      if (this.excluded.has(k)) return { changed: false };
      this.excluded.add(k);
      return { changed: true };
    }
    if (mode === "clear") {
      if (!this.excluded.has(k)) return { changed: false };
      this.excluded.delete(k);
      return { changed: true };
    }
    return { changed: false };
  }

  /**
   * 双击：尝试确认为小马位
   * @returns {{ ok: boolean, reason?: string, correct?: boolean, duplicate?: boolean }}
   */
  tryConfirm(r, c) {
    const k = this.key(r, c);
    if (this.excluded.has(k)) return { ok: false, reason: "excluded" };
    if (this.confirmed.has(k)) return { ok: true, duplicate: true, correct: true };
    const sol = this.cachedSolution;
    if (!sol) return { ok: false, reason: "nosol" };
    if (sol[r] === c) {
      this.confirmed.add(k);
      this.excluded.delete(k);
      return { ok: true, correct: true };
    }
    return { ok: true, correct: false };
  }

  reset() {
    this.excluded.clear();
    this.confirmed.clear();
  }

  /** 所有谜底格均已双击确认 */
  isSolved() {
    const sol = this.cachedSolution;
    if (!sol || this.confirmed.size !== this.n) return false;
    for (let r = 0; r < this.n; r++) {
      if (!this.confirmed.has(this.key(r, sol[r]))) return false;
    }
    return true;
  }

  /** 提示：参考已确认马的位置做简单遮挡（与旧版放置规则一致） */
  getHintCell() {
    const sol = this.cachedSolution;
    if (!sol) return null;

    for (let r = 0; r < this.n; r++) {
      const c = sol[r];
      if (this.isConfirmed(r, c)) continue;

      let blocked = false;
      for (const { r: pr, c: pc } of this.getConfirmedList()) {
        if (pr === r || pc === c) {
          blocked = true;
          break;
        }
        const reg = this.regions[r][c];
        if (this.regions[pr][pc] === reg) {
          blocked = true;
          break;
        }
        if (chebyshev(r, c, pr, pc) < 2) {
          blocked = true;
          break;
        }
      }
      if (!blocked) return { r, c };
    }

    for (let r = 0; r < this.n; r++) {
      const c = sol[r];
      if (!this.isConfirmed(r, c)) return { r, c };
    }
    return null;
  }
}

export function verifyLevelUnique(n, regions) {
  return countSolutions(n, regions, 2) === 1;
}
