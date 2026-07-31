// 規則式色素沉澱／斑點偵測：局部比周圍膚色「暗且偏黃棕」的區塊視為疑似色素沉澱，
// 藉由排除偏紅（a* 偏高）的像素，與痘痘/紅疹（blemish.js）的判定互斥，降低重疊誤判。
import { sampleEllipse } from "./sampling.js";
import { rgbToLab } from "./colorSpace.js";
import { findConnectedBlobs } from "./blobDetect.js";

const L_DROP_THRESHOLD = 6; // 亮度低於區域平均多少視為偏暗
const MIN_LIGHTNESS = 25; // 排除過暗的陰影/髮絲/毛孔黑點
const B_DEVIATION_THRESHOLD = 4; // b* 高於區域平均多少視為偏黃棕
const A_EXCLUDE_THRESHOLD = 5; // a* 偏高則視為紅疹而非色素沉澱，排除避免重疊
const MIN_BLOB_AREA_RATIO = 0.002;
const MAX_BLOB_AREA_RATIO = 0.05;
const MIN_FILL_RATIO = 0.3;

export function detectPigmentation(ctx, regions) {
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
  const bArr = new Float32Array(w * h);

  let sumL = 0;
  let sumA = 0;
  let sumB = 0;
  for (let idx = 0; idx < w * h; idx++) {
    if (!mask[idx]) continue;
    const i = idx * 4;
    const [L, a, b] = rgbToLab(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255);
    lArr[idx] = L;
    aArr[idx] = a;
    bArr[idx] = b;
    sumL += L;
    sumA += a;
    sumB += b;
  }
  const meanL = sumL / pixelCount;
  const meanA = sumA / pixelCount;
  const meanB = sumB / pixelCount;

  const candidate = new Uint8Array(w * h);
  for (let idx = 0; idx < w * h; idx++) {
    if (!mask[idx]) continue;
    const darker = meanL - lArr[idx] > L_DROP_THRESHOLD && lArr[idx] > MIN_LIGHTNESS;
    const browner = bArr[idx] - meanB > B_DEVIATION_THRESHOLD;
    const notReddish = aArr[idx] - meanA < A_EXCLUDE_THRESHOLD;
    if (darker && browner && notReddish) {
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

    const avgLDrop =
      blob.pixels.reduce((sum, idx) => sum + (meanL - lArr[idx]), 0) / blob.count;

    spots.push({
      region: regionKey,
      x: x0 + blob.sumX / blob.count,
      y: y0 + blob.sumY / blob.count,
      r: Math.max(2, Math.max(boxW, boxH) / 2),
      strength: Math.min(1, avgLDrop / (L_DROP_THRESHOLD * 2)),
    });
  }

  return spots;
}
