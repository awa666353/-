/**
 * 统计在给定区域划分下满足：每行每列各一、每区域各一、八邻不相邻的解的个数。
 * 超过 maxCount 提前停止（用于唯一解检测）。
 */
export function countSolutions(n, regions, maxCount = 2) {
  const usedCol = new Array(n).fill(false);
  const regionPony = new Array(n).fill(false);
  const colAtRow = new Array(n).fill(-1);
  let count = 0;

  function dfs(row) {
    if (count >= maxCount) return;
    if (row === n) {
      count++;
      return;
    }
    for (let col = 0; col < n; col++) {
      if (usedCol[col]) continue;
      const reg = regions[row][col];
      if (regionPony[reg]) continue;
      let ok = true;
      for (let pr = 0; pr < row; pr++) {
        const pc = colAtRow[pr];
        if (Math.max(Math.abs(row - pr), Math.abs(col - pc)) < 2) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      usedCol[col] = true;
      regionPony[reg] = true;
      colAtRow[row] = col;
      dfs(row + 1);
      if (count >= maxCount) return;
      colAtRow[row] = -1;
      regionPony[reg] = false;
      usedCol[col] = false;
    }
  }

  dfs(0);
  return count;
}

/** 返回第一个解（用于提示/答案），若无解返回 null */
export function findOneSolution(n, regions) {
  const usedCol = new Array(n).fill(false);
  const regionPony = new Array(n).fill(false);
  const colAtRow = new Array(n).fill(-1);

  function dfs(row) {
    if (row === n) return true;
    for (let col = 0; col < n; col++) {
      if (usedCol[col]) continue;
      const reg = regions[row][col];
      if (regionPony[reg]) continue;
      let ok = true;
      for (let pr = 0; pr < row; pr++) {
        const pc = colAtRow[pr];
        if (Math.max(Math.abs(row - pr), Math.abs(col - pc)) < 2) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      usedCol[col] = true;
      regionPony[reg] = true;
      colAtRow[row] = col;
      if (dfs(row + 1)) return true;
      colAtRow[row] = -1;
      regionPony[reg] = false;
      usedCol[col] = false;
    }
    return false;
  }

  if (!dfs(0)) return null;
  return colAtRow.slice();
}
