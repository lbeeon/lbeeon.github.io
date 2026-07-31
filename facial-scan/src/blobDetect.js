// 通用連通元件分群（4-鄰接 flood fill）。給一個布林遮罩，回傳每一群的像素索引與外框資訊。
// blemish.js／pigmentation.js 都需要「找出局部小團塊」，故抽成共用函式。
export function findConnectedBlobs(mask, w, h) {
  const visited = new Uint8Array(w * h);
  const blobs = [];

  for (let start = 0; start < w * h; start++) {
    if (!mask[start] || visited[start]) continue;

    const stack = [start];
    visited[start] = 1;
    const pixels = [];
    let sumX = 0;
    let sumY = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    while (stack.length) {
      const idx = stack.pop();
      const x = idx % w;
      const y = (idx / w) | 0;

      pixels.push(idx);
      sumX += x;
      sumY += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const up = idx - w;
      const down = idx + w;
      const left = idx - 1;
      const right = idx + 1;

      if (up >= 0 && mask[up] && !visited[up]) {
        visited[up] = 1;
        stack.push(up);
      }
      if (down < w * h && mask[down] && !visited[down]) {
        visited[down] = 1;
        stack.push(down);
      }
      if (x > 0 && mask[left] && !visited[left]) {
        visited[left] = 1;
        stack.push(left);
      }
      if (x < w - 1 && mask[right] && !visited[right]) {
        visited[right] = 1;
        stack.push(right);
      }
    }

    blobs.push({ pixels, count: pixels.length, sumX, sumY, minX, maxX, minY, maxY });
  }

  return blobs;
}
