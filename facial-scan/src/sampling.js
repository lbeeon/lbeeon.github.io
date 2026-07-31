// 共用的橢圓區域取樣工具：回傳邊界框內的像素資料 + 「是否在橢圓內」遮罩。
// oiliness.js 與 blemish.js 都需要同一種橢圓取樣，故抽成共用函式。
export function sampleEllipse(ctx, ellipse) {
  const { cx, cy, rx, ry } = ellipse;
  if (rx <= 0 || ry <= 0) return null;

  const x0 = Math.max(0, Math.floor(cx - rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const w = Math.min(ctx.canvas.width - x0, Math.ceil(rx * 2));
  const h = Math.min(ctx.canvas.height - y0, Math.ceil(ry * 2));
  if (w <= 0 || h <= 0) return null;

  const { data } = ctx.getImageData(x0, y0, w, h);
  const mask = new Uint8Array(w * h);
  let pixelCount = 0;

  for (let y = 0; y < h; y++) {
    const ny = (y0 + y - cy) / ry;
    for (let x = 0; x < w; x++) {
      const nx = (x0 + x - cx) / rx;
      if (nx * nx + ny * ny > 1) continue;
      mask[y * w + x] = 1;
      pixelCount++;
    }
  }

  return { x0, y0, w, h, data, mask, pixelCount };
}
