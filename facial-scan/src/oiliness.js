// 規則式「出油／泛光」偵測：皮脂反光的典型特徵是「高亮度 + 低飽和度」的鏡面反射。
// 在橢圓區域內逐像素取樣，統計符合高光特徵的像素比例，並用經驗係數放大到 [0,1]。
import { sampleEllipse } from "./sampling.js";

const LIGHTNESS_THRESHOLD = 0.68;
const SATURATION_THRESHOLD = 0.35;
const SCORE_GAIN = 6;

export function computeOiliness(ctx, ellipse) {
  const sample = sampleEllipse(ctx, ellipse);
  if (!sample || sample.pixelCount === 0) return 0;

  const { data, mask, w, h, pixelCount } = sample;
  let highlightWeight = 0;

  for (let idx = 0; idx < w * h; idx++) {
    if (!mask[idx]) continue;
    const i = idx * 4;
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));

    if (l > LIGHTNESS_THRESHOLD && s < SATURATION_THRESHOLD) {
      highlightWeight +=
        (l - LIGHTNESS_THRESHOLD) / (1 - LIGHTNESS_THRESHOLD);
    }
  }

  return Math.min(1, (highlightWeight / pixelCount) * SCORE_GAIN);
}
