// 分數轉色相：0 -> 綠(120deg)，1 -> 紅(0deg)
export function scoreToColor(score) {
  const clamped = Math.max(0, Math.min(1, score));
  const hue = (1 - clamped) * 120;
  return `hsl(${hue}, 85%, 50%)`;
}

function withAlpha(hsl, alpha) {
  return hsl.replace("hsl(", "hsla(").replace(")", `, ${alpha})`);
}

export function drawHeatmap(ctx, regions, scores) {
  for (const key of Object.keys(regions)) {
    const { cx, cy, rx, ry } = regions[key];
    const color = scoreToColor(scores[key] ?? 0);

    const gradient = ctx.createRadialGradient(
      cx,
      cy,
      0,
      cx,
      cy,
      Math.max(rx, ry)
    );
    gradient.addColorStop(0, withAlpha(color, 0.55));
    gradient.addColorStop(1, withAlpha(color, 0));

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.restore();
  }
}

// rgbTriplet 例如 [255, 82, 82]（紅：痘痘/紅疹）或 [200, 140, 60]（棕：色素沉澱）
export function drawSpotMarkers(ctx, spots, rgbTriplet) {
  const [r, g, b] = rgbTriplet;
  ctx.save();
  ctx.lineWidth = 2;
  for (const spot of spots) {
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, spot.r + 2, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${0.5 + spot.strength * 0.5})`;
    ctx.stroke();
  }
  ctx.restore();
}
