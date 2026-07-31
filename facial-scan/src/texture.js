// 規則式紋理粗糙度：以局部二值模式（LBP）判斷局部紋理複雜度。
// 對每個像素與其 8 個鄰居比較亮度高低組成 8-bit 圖樣，計算圖樣中 0/1 的「跳動次數」；
// 跳動次數 <=2 屬於平滑/邊緣等「均勻圖樣」，>2 則是紋理複雜的區域（細紋、粗糙毛孔叢集等）。
// 分數 = 非均勻圖樣像素比例，比例越高代表該區域紋理越不均勻／粗糙。
import { sampleEllipse } from "./sampling.js";

const TEXTURE_GAIN = 1.3;

function luma(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function transitions(code) {
  let count = 0;
  for (let i = 0; i < 8; i++) {
    const bit = (code >> i) & 1;
    const nextBit = (code >> ((i + 1) % 8)) & 1;
    if (bit !== nextBit) count++;
  }
  return count;
}

export function computeTexture(ctx, ellipse) {
  const sample = sampleEllipse(ctx, ellipse);
  if (!sample || sample.pixelCount < 20) return 0;

  const { data, mask, w, h } = sample;
  const gray = new Float32Array(w * h);
  for (let idx = 0; idx < w * h; idx++) {
    if (!mask[idx]) continue;
    const i = idx * 4;
    gray[idx] = luma(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255);
  }

  let sampled = 0;
  let nonUniform = 0;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (!mask[idx]) continue;

      const neighborOffsets = [
        -w - 1, -w, -w + 1, 1, w + 1, w, w - 1, -1,
      ];
      let allInMask = true;
      for (const off of neighborOffsets) {
        if (!mask[idx + off]) {
          allInMask = false;
          break;
        }
      }
      if (!allInMask) continue;

      const center = gray[idx];
      let code = 0;
      for (let b = 0; b < neighborOffsets.length; b++) {
        if (gray[idx + neighborOffsets[b]] >= center) code |= 1 << b;
      }

      sampled++;
      if (transitions(code) > 2) nonUniform++;
    }
  }

  if (sampled === 0) return 0;
  return Math.min(1, (nonUniform / sampled) * TEXTURE_GAIN);
}
