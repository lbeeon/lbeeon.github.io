// 規則式毛孔粗大評估：毛孔在畫面上通常表現為大量「比周圍略暗、面積極小」的斑點。
// 找出這類微小暗點並統計密度（斑點數／區域面積），密度越高代表毛孔越明顯。
// 與 blemish.js 的差異：毛孔偏暗而非偏紅、面積遠小於痘痘團塊，且用「密度分數」而非逐點標記
// （單一區域內可能有數十到上百個毛孔點，逐點畫圈會讓畫面過於雜亂）。
import { sampleEllipse } from "./sampling.js";
import { findConnectedBlobs } from "./blobDetect.js";

const DARK_DROP_THRESHOLD = 0.1; // 亮度低於區域平均多少（0-1 尺度）視為候選暗點
const MIN_LUMA = 0.08; // 排除過暗的陰影/毛髮，避免誤判成毛孔
const MAX_BLOB_AREA_RATIO = 0.003; // 團塊面積上限（相對區域面積），超過視為痘疤/陰影而非毛孔
const DENSITY_GAIN = 4000; // 密度分數放大係數（毛孔數／區域像素數 通常是很小的比例）

function luma(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function computePoreScore(ctx, ellipse) {
  const sample = sampleEllipse(ctx, ellipse);
  if (!sample || sample.pixelCount < 20) return 0;

  const { data, mask, w, h, pixelCount } = sample;
  const gray = new Float32Array(w * h);
  let sumLuma = 0;

  for (let idx = 0; idx < w * h; idx++) {
    if (!mask[idx]) continue;
    const i = idx * 4;
    const l = luma(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255);
    gray[idx] = l;
    sumLuma += l;
  }
  const meanLuma = sumLuma / pixelCount;

  const candidate = new Uint8Array(w * h);
  for (let idx = 0; idx < w * h; idx++) {
    if (!mask[idx]) continue;
    if (meanLuma - gray[idx] > DARK_DROP_THRESHOLD && gray[idx] > MIN_LUMA) {
      candidate[idx] = 1;
    }
  }

  const maxArea = pixelCount * MAX_BLOB_AREA_RATIO;
  let poreCount = 0;
  for (const blob of findConnectedBlobs(candidate, w, h)) {
    if (blob.count <= maxArea) poreCount++;
  }

  return Math.min(1, (poreCount / pixelCount) * DENSITY_GAIN);
}
