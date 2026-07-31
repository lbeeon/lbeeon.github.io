// 規則式保養建議：把偵測到的膚況指標對應到「成分／產品類型」層級的通用建議。
// 刻意不指定真實品牌或商品——這是可替換的示範資料，之後若要接真實商品目錄，
// 只需要把每張卡片的 ingredients/productTypes 換成實際商品查詢條件即可。

function severityFromScore(score) {
  if (score >= 0.75) return "high";
  if (score >= 0.5) return "medium";
  return "low";
}

function averageScore(scores) {
  const values = Object.values(scores);
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function buildRecommendations({
  regionScores,
  textureScores,
  poreScores,
  blemishSpots,
  pigmentationSpots,
}) {
  const cards = [];

  const tZoneOil = (regionScores.forehead + regionScores.nose) / 2;
  const uZoneOil =
    (regionScores.leftCheek + regionScores.rightCheek + regionScores.chin) / 3;
  const dominantOilyZone =
    tZoneOil >= uZoneOil
      ? { name: "T 字部位（額頭＋鼻子）", score: tZoneOil }
      : { name: "臉頰／下巴", score: uZoneOil };

  if (dominantOilyZone.score >= 0.5) {
    cards.push({
      concern: `${dominantOilyZone.name}出油偏高`,
      severity: severityFromScore(dominantOilyZone.score),
      ingredients: ["水楊酸（BHA）", "菸鹼醯胺", "鋅 PCA"],
      productTypes: ["清爽凝膠質地保濕", "控油化妝水"],
      tip: "清潔早晚各一次即可，過度洗臉／去角質反而會刺激皮脂分泌更旺盛。",
    });
  }

  if (blemishSpots.length > 0) {
    cards.push({
      concern: `偵測到 ${blemishSpots.length} 處疑似痘痘／紅疹`,
      severity:
        blemishSpots.length >= 6
          ? "high"
          : blemishSpots.length >= 3
            ? "medium"
            : "low",
      ingredients: ["水楊酸（BHA）", "積雪草萃取", "茶樹精油（局部點狀使用）"],
      productTypes: ["抗痘／舒緩精華", "區域點狀凝膠"],
      tip: "發炎泛紅期間先以舒緩保濕為主，避免同時疊加高濃度去角質酸類。",
    });
  }

  const avgTexture = averageScore(textureScores);
  if (avgTexture >= 0.5) {
    cards.push({
      concern: "整體膚質紋理不均／偏粗糙",
      severity: severityFromScore(avgTexture),
      ingredients: ["果酸（AHA）", "杏仁酸", "A 醇／A 酯（建議晚間使用）"],
      productTypes: ["溫和去角質", "夜間修護精華"],
      tip: "去角質頻率一週 1–2 次即可，A 醇類建議由低濃度、隔天使用開始，並加強日間防曬。",
    });
  }

  const tZonePore = (poreScores.forehead + poreScores.nose) / 2;
  if (tZonePore >= 0.5) {
    cards.push({
      concern: "T 字部位毛孔明顯",
      severity: severityFromScore(tZonePore),
      ingredients: ["杏仁酸", "菸鹼醯胺", "水楊酸（BHA）"],
      productTypes: ["毛孔緊緻精華", "清爽控油乳"],
      tip: "毛孔粗大常與出油、老廢角質堆積有關，建議搭配定期溫和去角質與控油保養一起處理。",
    });
  }

  if (pigmentationSpots.length > 0) {
    cards.push({
      concern: `偵測到 ${pigmentationSpots.length} 處疑似色素沉澱／斑點`,
      severity: pigmentationSpots.length >= 5 ? "high" : pigmentationSpots.length >= 2 ? "medium" : "low",
      ingredients: ["維生素 C", "傳明酸（Tranexamic Acid）", "熊果素"],
      productTypes: ["美白精華", "日間防曬 SPF30+"],
      tip: "美白成分需要搭配防曬才有效，色素沉澱的改善通常需要較長時間持續使用才會看到變化。",
    });
  }

  if (cards.length === 0) {
    cards.push({
      concern: "目前偵測未見明顯膚況問題",
      severity: "good",
      ingredients: ["玻尿酸", "維生素 C（早上使用）", "SPF30+ 防曬"],
      productTypes: ["日常保濕", "防曬"],
      tip: "維持清潔、保濕、防曬三步驟即可，持續觀察膚況變化。",
    });
  }

  return cards;
}
