// 規則式痘痘／紅疹偵測：在既有的臉部分區內，找出明顯比周圍膚色偏紅、
// 且範圍小而集中（非大片陰影或高光）的區塊，視為疑似痘痘/紅疹。
import { sampleEllipse } from "./sampling.js";
import { rgbToLab } from "./colorSpace.js";
import { findConnectedBlobs } from "./blobDetect.js";

const A_DEVIATION_THRESHOLD = 9; // a* 高於區域平均多少視為偏紅
const MAX_LIGHTNESS = 82; // 排除高亮度的鏡面反光
const MIN_BLOB_AREA_RATIO = 0.0015; // 團塊面積下限（相對區域面積），過濾雜訊
const MAX_BLOB_AREA_RATIO = 0.06; // 團塊面積上限，過濾大片紅暈/陰影
const MIN_FILL_RATIO = 0.35; // 團塊填滿其邊界框的比例，過濾細長邊緣雜訊（如髮絲、輪廓陰影）

export function detectBlemishes(ctx, regions) {
  const spots = [];
  for (const key of Object.keys(regions)) {
    spots.push(...detectInRegion(ctx, regions[key], key));
  }
  return spots;
}

function detectInRegion(ctx, ellipse, regionKey) {
  const sample = sampleEllipse(ctx, ellipse);
  if (!sample || sample.pixelCount < 20) return [];

  const { data, mask, w, h, pixelCount, x0, y0 } = sample;
  const lArr = new Float32Array(w * h);
  const aArr = new Float32Array(w * h);

  let sumA = 0;
  for (let idx = 0; idx < w * h; idx++) {
    if (!mask[idx]) continue;
    const i = idx * 4;
    const [L, a] = rgbToLab(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255);
    lArr[idx] = L;
    aArr[idx] = a;
    sumA += a;
  }
  const meanA = sumA / pixelCount;

  const candidate = new Uint8Array(w * h);
  for (let idx = 0; idx < w * h; idx++) {
    if (!mask[idx]) continue;
    if (aArr[idx] - meanA > A_DEVIATION_THRESHOLD && lArr[idx] < MAX_LIGHTNESS) {
      candidate[idx] = 1;
    }
  }

  const minArea = pixelCount * MIN_BLOB_AREA_RATIO;
  const maxArea = pixelCount * MAX_BLOB_AREA_RATIO;
  const spots = [];

  for (const blob of findConnectedBlobs(candidate, w, h)) {
    if (blob.count < minArea || blob.count > maxArea) continue;

    const boxW = blob.maxX - blob.minX + 1;
    const boxH = blob.maxY - blob.minY + 1;
    const fillRatio = blob.count / (boxW * boxH);
    if (fillRatio < MIN_FILL_RATIO) continue;

    const avgDeviation =
      blob.pixels.reduce((sum, idx) => sum + (aArr[idx] - meanA), 0) / blob.count;

    spots.push({
      region: regionKey,
      x: x0 + blob.sumX / blob.count,
      y: y0 + blob.sumY / blob.count,
      r: Math.max(2, Math.max(boxW, boxH) / 2),
      strength: Math.min(1, avgDeviation / (A_DEVIATION_THRESHOLD * 2)),
    });
  }

  return spots;
}
