// MediaPipe FaceMesh 468 點拓撲中，以下為常見且穩定的錨點索引：
// 10=額頭上緣 168=眉心 1=鼻尖 152=下巴尖 17=下唇下緣
// 33=右眼外角 263=左眼外角 61=嘴角右 291=嘴角左 234=右臉頰邊緣 454=左臉頰邊緣
// 「左/右」以使用者臉部方向為準（非畫面方向）。

function toPoint(landmarks, index, width, height) {
  const p = landmarks[index];
  return { x: p.x * width, y: p.y * height };
}

export function computeRegions(landmarks, width, height) {
  const p = (index) => toPoint(landmarks, index, width, height);

  const foreheadTop = p(10);
  const glabella = p(168);
  const noseTip = p(1);
  const chinTip = p(152);
  const mouthBottom = p(17);
  const rightEyeOuter = p(33);
  const leftEyeOuter = p(263);
  const rightMouth = p(61);
  const leftMouth = p(291);
  const rightFaceEdge = p(234);
  const leftFaceEdge = p(454);

  const faceWidth = Math.hypot(
    leftFaceEdge.x - rightFaceEdge.x,
    leftFaceEdge.y - rightFaceEdge.y
  );
  const faceHeight = Math.hypot(
    chinTip.x - foreheadTop.x,
    chinTip.y - foreheadTop.y
  );

  return {
    forehead: {
      cx: (foreheadTop.x + glabella.x) / 2,
      cy: (foreheadTop.y + glabella.y) / 2,
      rx: faceWidth * 0.3,
      ry: faceHeight * 0.16,
    },
    rightCheek: {
      cx: (rightEyeOuter.x + rightMouth.x + rightFaceEdge.x) / 3,
      cy: (rightEyeOuter.y + rightMouth.y) / 2,
      rx: faceWidth * 0.16,
      ry: faceHeight * 0.14,
    },
    leftCheek: {
      cx: (leftEyeOuter.x + leftMouth.x + leftFaceEdge.x) / 3,
      cy: (leftEyeOuter.y + leftMouth.y) / 2,
      rx: faceWidth * 0.16,
      ry: faceHeight * 0.14,
    },
    nose: {
      cx: noseTip.x,
      cy: (glabella.y + noseTip.y) / 2 + faceHeight * 0.03,
      rx: faceWidth * 0.1,
      ry: faceHeight * 0.14,
    },
    chin: {
      cx: chinTip.x,
      cy: (mouthBottom.y + chinTip.y) / 2,
      rx: faceWidth * 0.14,
      ry: faceHeight * 0.1,
    },
  };
}
