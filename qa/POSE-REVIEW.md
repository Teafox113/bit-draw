# 0.16　同一位信使的三個動作

[線上試用](https://teafox113.github.io/bit-draw/) · [AI 生成原圖](../dist/examples/poses.png) · [站姿色盤與輪廓](pose-style.json) · [代理指令](../docs/COMMANDS.md)

先選「站姿」，按「固定這張的色盤和輪廓」，再看「跑步」和「揮手」。要換成自己的角色，先解除共用，匯入一張臉部和服裝清楚的圖，再固定或匯出規則。

![從左至右為原圖、各自縮色、角色分區及共用配色](../docs/readme/poses-v16.png)

**左至右為原圖、0.15 角色精修、0.16 語意分區、0.16 共用規則。** 每列取自同一張透明圖的不同格，依序是正面站姿、右側跑步、斜身揮手。原圖 2172 × 724，等分後每張 724 × 724，輸出 80 × 80。比較圖從 PNG 直接解碼，不另外局部修圖，深灰只用於展示透明區。

第三欄的紫、橘、青、粉、綠、黃、藍灰與深紫，依序表示頭髮、皮膚、眼睛、嘴、服裝、配件、陰影和輪廓。分區只作標示。成品可看到青色虹膜和紅色嘴部，星形髮夾縮小後已難保留每個尖角。側跑後腳的靴子仍有少量格子歸在服裝。

## 三張合計用了幾種顏色

每一組都用相同的輸出尺寸、24 色上限和透明原圖。0.15 各張獨立縮色。0.16 每個尺寸從站姿取一次色票，固定 1 px 深紫色內輪廓，另兩張重新定位部位。表中計算三張可見 RGB 色號的聯集，重複色只算一次。

| 尺寸 | PNG 直接解碼，0.15 → 0.16 | 模擬 Canvas，0.15 → 0.16 | 站、跑、揮手的眼睛候選數 |
|---|---:|---:|---|
| 64 × 64 | 68 → 22 | 67 → 21 | 2、1、2 |
| 80 × 80 | 70 → 22 | 70 → 24 | 2、1、2 |
| 96 × 96 | 71 → 24 | 70 → 24 | 2、1、2 |

兩條路徑各跑三種尺寸和三個動作。逐格檢查 0.15 與 0.16 的透明度一致、所有可見格都有且只有一個標籤、色號都在共用規則內。透明邊界與各自的 0.15 輸出比較。色數反映色票重用程度，不能據此推論分區正確率或美感。

Canvas 處理半透明像素時，RGB 經過預乘與取整可能有微小差異，進而影響縮色。第二組模擬 8 位元預乘再還原。要在兩個環境使用相同色號，請匯入同一份規則檔。

## 代理實際操作

本機工作台透過 CLI 匯入三張 PNG，以站姿預演寫出 937 位元組的規則檔。一次 `poses` 指令對三份文件預演，確認後再批次提交。80 × 80 的三張成品依序用了 24、21、22 色。接著各跑一次 `patch DOC REV eyes auto --preview eyes.png`，僅傳回摘要和局部圖路徑。未量測模型實際 token 消耗。

| 動作 | 局部選優 | 改變格數 | 採用結果 |
|---|---|---:|---|
| 站姿 | structure | 2 | 採用，雙眼各調整一格 |
| 跑步 | keep | 0 | 側臉只檢查可見的眼睛 |
| 揮手 | resample | 18 | 保留預演，成品維持系列重建 |

![揮手雙眼，從左到右為參考、現有與重新取樣](../docs/readme/wave-patch-v16.png)

上圖用 Canvas 模擬重跑。局部目標涵蓋眼睛，也會框到瀏海和臉頰。候選改善了整體評分（88.3 → 88.5），但改動範圍超過虹膜，所以這次保留原稿。直接解碼 PNG 的同一張圖則選擇保留。三份活頁都已另存專案，輸出驗收的半透明格與 PNG 回讀差異均為 0。

### 線上試用版核對

公開頁面直接載入整張示例再分格，本機 CLI 匯入的是分開寫出的三張 PNG。實際在試用版選站姿、固定規則、選跑步再選揮手，三張依序使用 24、21、20 色，眼睛候選數為 2、1、2，PNG 回讀都一致。線上揮手的雙眼選優為保留原樣，本機 CLI 則提出 18 格的候選。這兩條載入路徑的結果有差異，尚未確認造成差異的確切步驟。需要逐格重現時，請保留輸入檔、解碼方式和規則檔。

## 如何重跑

```sh
npm run review:poses
npm run review:poses -- --canvas
```

第一行產生四欄圖、[共用規則](pose-style.json)和本機 `qa/real-v16/` 中的單格圖。第二行只更新揮手的局部圖。終端機各列依序為動作、邊長、眼睛數、輪廓格數、色數、相對角色精修的改色格數、局部方案和局部變更格數。`union` 列為邊長和兩版的色號聯集大小。

這是同一張 AI 動作表的三格測試。方法依賴顏色、連通區、位置與五官線索。深膚色、相近髮衣色、遮臉、多人物、複雜背景或更大的跨圖造型差異仍需人工檢查。共用規則控制顏色和輪廓，不會重畫姿勢、統一肢體比例或補回缺少的配件。

## 生成來源

使用內建 OpenAI ImageGen，文字生成透明 PNG，無參考圖。[原始檔](../dist/examples/poses.png)的 SHA-256 固定在 [ai-source.mjs](ai-source.mjs)。以下為生成時使用的完整提示。

```text
Create one production character sprite sheet, wide landscape 3:1 if possible, transparent PNG. Exactly three equal-width columns in a SINGLE horizontal row, no lines or labels, each a separated complete full-body sprite of the SAME original adult anime courier character in three different poses. Center the figures at 1/6, 1/2 and 5/6 of the width with clear transparent gutters. Identical scale, feet aligned, generous clear space above hair and below boots. Cute expressive 16-bit JRPG pixel art with chunky square pixels as if about 72 pixels tall per figure, precise stepped dark plum outlines, clean solid colour clusters and minimal shading. Memorable design: short saturated cobalt blue bob hair with sky-blue highlights, golden yellow star hair pin, big bright teal eyes with white catchlights, warm peach skin, scarlet red hooded short coat with visible crimson shadows, mustard yellow scarf, dark navy leggings, brown boots, small tan leather crossbody satchel with brass clasp. Left sprite stands facing front smiling, hands on hips. Middle sprite in full right-facing profile running briskly with a clear stride and scarf trailing behind, one eye visible. Right sprite turned three-quarter toward the viewer's left, one hand raised overhead waving, the other holding the strap. Keep same face, proportions, accessories, palette, strongly distinct silhouettes. No scenery, no shadows on ground, no text, no logos, no duplicates or overlapping cells. Transparent background.
```
