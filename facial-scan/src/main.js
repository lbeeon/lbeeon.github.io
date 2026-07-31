import {
  FaceLandmarker,
  FilesetResolver,
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";
import { computeRegions } from "./regions.js";
import { computeOiliness } from "./oiliness.js";
import { computeTexture } from "./texture.js";
import { computePoreScore } from "./pore.js";
import { detectBlemishes } from "./blemish.js";
import { detectPigmentation } from "./pigmentation.js";
import { drawHeatmap, drawSpotMarkers, scoreToColor } from "./heatmap.js";
import { buildRecommendations } from "./recommend.js";

const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task";
const WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";

const BLEMISH_COLOR = [255, 82, 82];
const PIGMENTATION_COLOR = [200, 140, 60];

const METRIC_TITLES = {
  oiliness: "出油分布",
  texture: "紋理粗糙度分布",
  pore: "毛孔密度分布",
};

const video = document.getElementById("video");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const statusEl = document.getElementById("status");
const btnCamera = document.getElementById("btn-camera");
const fileInput = document.getElementById("file-input");
const btnScreenshot = document.getElementById("btn-screenshot");
const btnDebug = document.getElementById("btn-debug");
const metricSelector = document.getElementById("metric-selector");
const activeMetricTitle = document.getElementById("active-metric-title");

let faceLandmarker = null;
let runningMode = "VIDEO";
let debugPoints = false;
let animationId = null;
let activeMetric = "oiliness";
let lastFrame = null; // 快取最近一次偵測結果，供切換指標時直接重繪不必重新偵測

// 開發用除錯功能（如「顯示關鍵點」）預設隱藏，一般使用者用不到；
// 需要時在網址加上 ?debug=1 即可顯示，不必改程式碼。
if (new URLSearchParams(location.search).has("debug")) {
  document.querySelectorAll(".dev-only").forEach((el) => {
    el.style.display = "";
  });
}

init();

btnCamera.addEventListener("click", () => {
  if (video.srcObject) {
    stopLoop(); // 使用者手動關閉相機：停止串流，畫面保留最後一次分析結果
  } else {
    startCamera();
  }
});
fileInput.addEventListener("change", handleFileUpload);
btnScreenshot.addEventListener("click", downloadScreenshot);
btnDebug.addEventListener("click", () => {
  debugPoints = !debugPoints;
  btnDebug.textContent = `顯示關鍵點：${debugPoints ? "開" : "關"}`;
  drawFrame();
});
metricSelector.addEventListener("click", (event) => {
  const btn = event.target.closest(".metric-btn");
  if (!btn || btn.dataset.metric === activeMetric) return;

  activeMetric = btn.dataset.metric;
  metricSelector.querySelectorAll(".metric-btn").forEach((b) => {
    b.classList.toggle("active", b === btn);
  });
  activeMetricTitle.textContent = METRIC_TITLES[activeMetric];
  drawFrame();
});

async function init() {
  try {
    await createLandmarker("GPU");
  } catch (err) {
    console.warn("GPU delegate 初始化失敗，改用 CPU", err);
    await createLandmarker("CPU");
  }
  statusEl.textContent = "模型已就緒，請開啟相機或上傳照片";
  btnCamera.disabled = false;
  fileInput.disabled = false;
}

async function createLandmarker(delegate) {
  const filesetResolver = await FilesetResolver.forVisionTasks(WASM_URL);
  faceLandmarker = await FaceLandmarker.createFromOptions(filesetResolver, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    outputFaceBlendshapes: false,
    runningMode,
    numFaces: 1,
  });
}

async function startCamera() {
  try {
    stopLoop();

    if (runningMode !== "VIDEO") {
      await faceLandmarker.setOptions({ runningMode: "VIDEO" });
      runningMode = "VIDEO";
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: 640, height: 480 },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    statusEl.textContent = "";
    btnCamera.textContent = "關閉相機";
    loopVideo();
  } catch (err) {
    console.error(err);
    statusEl.textContent = "無法開啟相機，請確認已授權瀏覽器使用攝影機";
  }
}

function loopVideo() {
  const detect = () => {
    if (!video.srcObject) return;
    const result = faceLandmarker.detectForVideo(video, performance.now());
    analyze(video, result);
    animationId = requestAnimationFrame(detect);
  };
  animationId = requestAnimationFrame(detect);
}

function stopLoop() {
  if (animationId) cancelAnimationFrame(animationId);
  animationId = null;
  if (video.srcObject) {
    video.srcObject.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
  }
  btnCamera.textContent = "開啟相機";
}

async function handleFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  stopLoop();

  if (runningMode !== "IMAGE") {
    await faceLandmarker.setOptions({ runningMode: "IMAGE" });
    runningMode = "IMAGE";
  }

  const img = new Image();
  img.onload = () => {
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const result = faceLandmarker.detect(img);
    analyze(img, result);
    URL.revokeObjectURL(img.src);
  };
  img.src = URL.createObjectURL(file);
}

// 執行一次完整偵測＋分析，結果存進 lastFrame，再交給 drawFrame() 畫出來。
// 切換熱力圖指標時只需要呼叫 drawFrame()，不必重新跑一次昂貴的像素分析。
function analyze(source, result) {
  if (!result?.faceLandmarks?.length) {
    lastFrame = null;
    btnScreenshot.disabled = true;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    statusEl.textContent = "未偵測到臉部，請正對鏡頭、確保光線充足";
    resetScores();
    return;
  }
  statusEl.textContent = "";

  // 分析函式（computeOiliness 等）用 ctx.getImageData 讀目前畫布內容，
  // 所以必須先把這一幀畫上去，分析結果才是這一幀的真實像素，而不是上一幀殘留的畫面。
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

  // 把這一幀「凍結」成靜態像素快照。source 在相機模式下是持續播放中的 <video>，
  // 若之後 drawFrame() 又直接用 drawImage(source, ...) 重畫，中間這段分析耗時
  // （尤其現在紋理/毛孔/色素沉澱都要跑）足以讓影片播到下一幀，導致關鍵點/熱力圖
  // 疊圖跟畫面實際內容對不齊。改存快照可保證疊圖永遠對應到真正被分析的那一幀。
  const frameSnapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);

  const landmarks = result.faceLandmarks[0];
  const regions = computeRegions(landmarks, canvas.width, canvas.height);

  const metricScores = { oiliness: {}, texture: {}, pore: {} };
  for (const key of Object.keys(regions)) {
    metricScores.oiliness[key] = computeOiliness(ctx, regions[key]);
    metricScores.texture[key] = computeTexture(ctx, regions[key]);
    metricScores.pore[key] = computePoreScore(ctx, regions[key]);
  }

  const blemishes = detectBlemishes(ctx, regions);
  const pigmentation = detectPigmentation(ctx, regions);

  lastFrame = { frameSnapshot, landmarks, regions, metricScores, blemishes, pigmentation };
  btnScreenshot.disabled = false;
  drawFrame();

  const recommendations = buildRecommendations({
    regionScores: metricScores.oiliness,
    textureScores: metricScores.texture,
    poreScores: metricScores.pore,
    blemishSpots: blemishes,
    pigmentationSpots: pigmentation,
  });
  renderRecommendations(recommendations);
}

function drawFrame() {
  if (!lastFrame) return;
  const { frameSnapshot, landmarks, regions, metricScores, blemishes, pigmentation } = lastFrame;

  ctx.putImageData(frameSnapshot, 0, 0);

  drawHeatmap(ctx, regions, metricScores[activeMetric]);
  drawSpotMarkers(ctx, blemishes, BLEMISH_COLOR);
  drawSpotMarkers(ctx, pigmentation, PIGMENTATION_COLOR);
  updateScorePanel(metricScores[activeMetric]);
  updateBlemishSummary(blemishes);
  updatePigmentationSummary(pigmentation);

  if (debugPoints) drawLandmarkDots(landmarks);
}

// 下載目前畫布內容（含熱力圖／標記）為 PNG，跟「關閉相機凍結畫面」看到的內容完全一致，
// 差別在於這個會真的存成檔案，而不是只停留在分頁裡、重新整理就消失。
function downloadScreenshot() {
  if (!lastFrame) return;
  const link = document.createElement("a");
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  link.download = `skin-scan-${timestamp}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function drawLandmarkDots(landmarks) {
  ctx.save();
  ctx.fillStyle = "rgba(0, 200, 255, 0.6)";
  for (const point of landmarks) {
    ctx.beginPath();
    ctx.arc(point.x * canvas.width, point.y * canvas.height, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function updateScorePanel(scores) {
  for (const key of Object.keys(scores)) {
    const row = document.querySelector(`.score-row[data-region="${key}"]`);
    if (!row) continue;
    const pct = Math.round(scores[key] * 100);
    row.querySelector(".fill").style.width = `${pct}%`;
    row.querySelector(".fill").style.background = scoreToColor(scores[key]);
    row.querySelector(".value").textContent = `${pct}`;
  }
}

function resetScores() {
  document.querySelectorAll(".score-row .fill").forEach((el) => {
    el.style.width = "0%";
  });
  document.querySelectorAll(".score-row .value").forEach((el) => {
    el.textContent = "--";
  });
  document.getElementById("blemish-count").textContent = "--";
  document.getElementById("pigmentation-count").textContent = "--";
  document.getElementById("recommend-list").innerHTML = "";
}

function updateBlemishSummary(spots) {
  const el = document.getElementById("blemish-count");
  el.textContent = spots.length > 0 ? `${spots.length} 處` : "未偵測到";
}

function updatePigmentationSummary(spots) {
  const el = document.getElementById("pigmentation-count");
  el.textContent = spots.length > 0 ? `${spots.length} 處` : "未偵測到";
}

const SEVERITY_LABELS = { good: "穩定", low: "輕微", medium: "中等", high: "明顯" };

function renderRecommendations(cards) {
  const list = document.getElementById("recommend-list");
  list.innerHTML = "";

  for (const card of cards) {
    const el = document.createElement("div");
    el.className = `recommend-card severity-${card.severity}`;

    const header = document.createElement("div");
    header.className = "recommend-header";
    const concern = document.createElement("span");
    concern.className = "concern";
    concern.textContent = card.concern;
    const badge = document.createElement("span");
    badge.className = "severity-badge";
    badge.textContent = SEVERITY_LABELS[card.severity] ?? "";
    header.append(concern, badge);

    const tags = document.createElement("div");
    tags.className = "tags";
    for (const ingredient of card.ingredients) {
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = ingredient;
      tags.appendChild(tag);
    }

    const productTypes = document.createElement("div");
    productTypes.className = "product-types";
    productTypes.textContent = card.productTypes.join("・");

    const tip = document.createElement("p");
    tip.className = "tip";
    tip.textContent = card.tip;

    el.append(header, tags, productTypes, tip);
    list.appendChild(el);
  }
}
