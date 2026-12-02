<p align="center">
  <img src="docs/readme/cover.svg" alt="BIT DRAW — 在本機重建與編輯像素圖，支援人與程式代理操作" width="100%">
</p>

<p align="center">
  <strong>把照片、插畫與 AI 圖片，整理成可以繼續編輯的像素素材。</strong><br>
  本機處理 · 每格單色 · 自訂色盤 · 圖層 · JSON 指令
</p>

<p align="center">
  <a href="#quick-start">快速開始</a> ·
  <a href="#features">已有功能</a> ·
  <a href="#examples">實際效果</a> ·
  <a href="#agents">代理操作</a> ·
  <a href="#roadmap">開發方向</a>
</p>

---

BIT DRAW 是一個本機像素繪圖工作台。你可以從空白畫布開始畫，也可以匯入圖片、校準格線、指定輸出尺寸，再重建像素與調整配色。介面與 JSON 指令共用繪圖核心，Codex／Claude 等本機代理可以直接操作同一份文件。

**目前為 0.11 開發版。** 核心編輯與指令流程已可使用；自動去背、五官保留與相連背景修正仍在改善。它能產生每格單色的像素圖，但不保證任意圖片一鍵變成手繪成品。

![BIT DRAW 工作台：左側原圖參考、右側像素成品，右欄為色盤與圖層](docs/e-sticker-workbench.jpg)

*實際工作台截圖：多文件分頁、左右比對、色票與圖層。範例為 96 × 74 px 的動漫素材及雙層輪廓；畫面放大供檢視，不代表原生輸出尺寸。圖片署名見文末。*

## 為什麼做 BIT DRAW

AI 產生的「像素風」圖片常常仍含模糊邊緣、細碎色差與不一致的格線。直接縮小或加上像素濾鏡，未必能得到方便修改的素材。

BIT DRAW 想把這段工作做完整：**匯入 → 校準或縮小 → 每格單色重建 → 縮色 → 局部修正 → 輸出。** 人負責觀看與決定，重複工作可以保存成指令流程，交給代理再次執行。

適合處理角色圖示、遊戲素材、貼圖起稿與 AI 像素圖清理，也適合需要固定尺寸與統一色盤的批次工作。

<a id="features"></a>

## 已有功能

| 工作 | 目前可以做什麼 |
|---|---|
| 圖片匯入與比對 | 匯入 PNG、JPG、WebP；保留原圖；左右、上下及透明疊圖比對 |
| 像素重建 | 格線校準、每格單色取樣、指定原生寬高、裁切與留白；可從空白畫布繪製 |
| 繪圖與文件 | 鉛筆、橡皮擦、填色、選區；多文件分頁、最多 16 個圖層、復原與重做 |
| 色彩與色盤 | 原圖色盤分析、工作色盤、混色、替換、縮色；12 組預設色盤及 HSV／RGB／HEX 自訂 |
| 主體與細節 | 通用／動漫去背、五官保護、雜點清理；辨識與清理結果需預覽確認 |
| 描邊 | 單色、彩色、選擇性描邊；可調內外圈的雙層貼紙輪廓，另存為圖層 |
| 區域配色 | 命名皮膚、頭髮、衣服、陰影等區域；修改遮罩、指定區域色盤、保存分類配色規則 |
| 局部遮罩修正 | 保留／刪除提示點、預演與復原；v2 可由少量背景點補出候選提示 |
| 保存與復原 | PNG 輸出、壓縮 `.bitdraw.json` 專案、自動備份與中斷後復原 |
| 代理操作 | 47 個版本化繪圖指令、共用 Schema、批次操作、版本檢查、預演及參數化流程 |

> 常用尺寸：**370 × 320、240 × 240、96 × 74、180 × 180 px**，也可自訂至 1024 × 1024。輸出寬高決定真正的像素數；PNG 的整數放大倍率只改變呈現尺寸。

<a id="quick-start"></a>

## 快速開始

需要 **Node.js 20 以上**，以及支援 WebAssembly 的現代瀏覽器。

```sh
git clone https://github.com/Teafox113/bit-draw.git
cd bit-draw
npm ci --ignore-scripts
npm run setup:models
npm start
```

開啟 [http://127.0.0.1:4173/](http://127.0.0.1:4173/)。介面直接載入 `dist/`，不需額外建置；完成首次安裝後，Windows 也可雙擊 `Start BIT DRAW.cmd` 啟動。

需要動漫去背時，再安裝動漫模型：

```sh
npm run setup:anime
```

首次安裝需要網路。`setup:models` 會安裝推論執行檔與約 181 MB 的通用去背模型；動漫模型另約 176 MB。下載會核對 SHA-256，模型不納入 Git，也不會嵌入每份專案。準備完成後，圖片處理在本機執行，不需付費模型 API。

## 第一次使用

1. **匯入圖片**：按「匯入圖片」，先確認原圖與要保留的範圍。已有像素風格的 AI 圖可先校準格線；照片與插畫則指定目標寬高。
2. **重建像素**：在「像素重建」設定尺寸、色數、取景與去背模式。動漫可先試自然取樣、強度 35、24 色，再用原圖比對調整。
3. **修正與配色**：以鉛筆、填色、色盤替換或區域配色調整細節。相連背景可框定局部範圍、加背景提示點，先預覽遮罩修正，再決定套用。
4. **描邊與保存**：主體修好後再加輪廓；按「儲存」保留可編輯專案，按「匯出 PNG」取得圖片。只輸出 PNG 不會保存圖層與流程。

**貼紙輪廓是獨立的靜態圖層。** 主體形狀改變後需重新產生；重做像素化也會重設局部遮罩修正。建議順序為「重建 → 修正 → 配色 → 描邊」。

<a id="examples"></a>

## 實際效果

### 取樣、縮色與雙層描邊

同一張插畫、相同取景、180 × 180 px、主體上限 24 色。以下直接使用程式輸出的 PNG；原圖本身有透明背景，**這組用來展示取樣與輪廓，不是去背測試**。

| 自然取樣 E | 色群校正 G（試用） | G＋雙層貼紙輪廓 |
|:---:|:---:|:---:|
| ![自然取樣，強度 35，180 × 180 px](docs/readme/pixel-natural.png) | ![相同取樣後重新校正色群](docs/readme/pixel-refined.png) | ![深色內圈 1 px、白色外圈 2 px](docs/readme/pixel-sticker.png) |
| median 縮色 | refined 縮色 | 輪廓另加 2 色 |

目前介面與動漫流程以 **自然取樣、強度 35** 為基準。舊「清晰」模式可能放大碎點或改變眼口形狀；色群校正仍為試用選項，顏色誤差較低不等於視覺效果一定較好。

### 相連背景的局部修正

以下為「動漫插畫＋照片背景」的局部放大：原生畫布 180 × 180 px，從保留背景的起稿開始，兩版處理同一範圍。刪除後的透明區域會顯示目前網頁的底色。

| 修正前 | v1：4 個手動提示點 | v2：2 個手動背景點 |
|:---:|:---:|:---:|
| <img src="docs/readme/mask-before.png" alt="修正前的角色邊緣與照片背景" width="138" height="210"> | <img src="docs/readme/mask-v1.png" alt="v1 局部修正結果，仍有相連背景" width="138" height="210"> | <img src="docs/readme/mask-v2.png" alt="v2 局部修正結果，背景殘留減少但尚未清除" width="138" height="210"> |
| 殘留背景 1,718 格 | 殘留背景 993 格 | 殘留背景 656 格 |

此範圍的角色漏失在三張圖中均為 0 格，真值來自原始插畫的透明度。**數字只適用這個局部案例**，尚有背景殘留，不能當成任意圖片的成功率。貓照片、毛髮及同色前後景仍可能留下碎塊或被誤刪。

最新比較包含 **6 張來源圖片、9 個情境、兩種尺寸，共 18 組**；其中 4 個情境是不提供提示的控制組，用來檢查證據不足時是否保持原樣。[完整方法與結果](qa/MASK-AUTO-REVIEW.md) 同時記錄成功與效果不佳的案例。

<details>
<summary><strong>開啟更多比較與驗證紀錄</strong></summary>

啟動工作台後，可開啟下列本機頁面。GitHub 的 HTML 檔案連結只顯示原始碼，不會直接執行比較工具。

| 比較 | 本機互動頁 | 驗證紀錄 |
|---|---|---|
| 少提示遮罩 v1／v2 | [開啟](http://127.0.0.1:4173/mask-auto-review.html) | [方法與結果](qa/MASK-AUTO-REVIEW.md) |
| 自然取樣與雙層輪廓 | [開啟](http://127.0.0.1:4173/e-review.html) | [取樣與貼紙](qa/E-STICKER-REVIEW.md) |
| 離散碎點清理 | [開啟](http://127.0.0.1:4173/island-review.html) | [清理範圍與限制](qa/ISLAND-REVIEW.md) |
| 六種取樣方案 | [開啟](http://127.0.0.1:4173/sampling-review.html) | [144 張輸出比較](qa/SAMPLING-REVIEW.md) |

較早的模型驗證見 [0.11 測試紀錄](qa/VERIFICATION-0.11.md)；該版本的清晰取樣不是目前推薦的起始設定。

</details>

<a id="agents"></a>

## 給 Codex／Claude 使用

代理操作是本專案的主要用途之一。繪圖指令直接呼叫與介面相同的核心，不必逐格模擬滑鼠；**目前提供本機 CLI 與活頁橋接，尚未提供 MCP server**。

開啟工作台後，先讀取連線與文件，再取得需要的指令規格：

```sh
node agent.mjs sessions
node agent.mjs SESSION list
node agent.mjs SESSION inspect DOC
node agent.mjs schema
node agent.mjs schema mask.refine 2
```

`SESSION`、`DOC` 必須換成實際回傳的 ID。修改指定 `documentId` 與 `expectedRevision`，先預演，再提交；版本衝突時重新讀取狀態。

```text
匯入 → 讀取文件摘要 → 查看原圖／局部預覽
     → 執行流程預演 → 核對差異 → 提交 → 保存專案／匯出 PNG
```

| 可重用流程 | 用途 |
|---|---|
| [anime-icon.json](recipes/anime-icon.json) | 動漫角色圖示，參數包含寬高、色數、取景與取樣；預設臉部取景 |
| [anime-sticker.json](recipes/anime-sticker.json) | 像素化＋雙層輪廓；預設含試用的 refined 縮色，可改 median |
| [anime-clean-sticker.json](recipes/anime-clean-sticker.json) | 像素化、離散碎點清理與雙層輪廓，合為一批 |
| [prompt-mask-auto.json](recipes/prompt-mask-auto.json) | v2 局部修正，重用流程並傳入本次範圍與提示 |

流程保存後，以 ID 和參數呼叫；跨圖片可以重用規則，但不能直接沿用舊圖的座標。舊指令可用 `node agent.mjs normalize old.json new.json` 驗證並補上版本。

回覆以摘要、變更範圍與計數為主，需要看圖時才輸出局部 PNG。這些設計減少資料交換與往返，**實際 Token 節省尚未量測**。完整操作見 [指令文件](docs/COMMANDS.md)，開發代理請先讀 [AGENTS.md](AGENTS.md)。

<a id="roadmap"></a>

## 開發方向

目標是讓一張來源圖片能經過可檢查、可修改、可重跑的流程，成為可用的像素素材。介面與代理保持共用核心；新功能應同時有畫面操作與指令入口。

| 狀態 | 方向 | 預計解決的問題 |
|---|---|---|
| 已有基礎 | 重建、色盤、圖層、備份、區域配色、版本化指令 | 讓人與代理能保存並接續同一份工作 |
| 持續改善 | 複雜背景、角色邊緣、小尺寸五官、少提示修正 | 減少殘留與誤刪，降低逐格修補的需求 |
| 下一階段規劃 | 指令傳輸整理與 MCP 轉接、更多實圖驗證 | 讓代理接入更直接，並建立可比較的品質基準 |
| 已評估，尚未開發 | Chrome 擴充功能 | 網頁圖片右鍵匯入、快速套用流程、開啟完整工作台 |
| 後續規劃 | GIF 拆幀／匯出、動畫時間軸、洋蔥皮與動作對齊 | 檢查角色連續動作與轉向，重用配色與修正規則 |
| 長期探索 | 與 3D 工作流程銜接 | 先研究素材與定位資料的交換；目前沒有 3D 編輯器 |

以上是開發方向，沒有承諾發布日期。Chrome 版的初步構想是「輕量取圖入口＋完整編輯分頁」，沿用現有核心與指令；目前尚無可安裝的擴充功能。

## 保存與目前限制

- **尺寸**：來源圖片最多 8,388,608 像素，工作畫布最大 1024 × 1024。大型模型也需要較多記憶體。
- **備份**：自動備份保存在相同瀏覽器來源的 IndexedDB；清除網站資料會移除備份。重要作品請另外儲存 `.bitdraw.json`。
- **專案格式**：壓縮封裝保留原圖、圖層、色盤、分類與去背遮罩；可讀舊版 v1–v4 專案。
- **自動辨識**：複雜背景、多角色、側臉、遮擋、毛髮與前後景同色仍可能失敗。五官保護保留來源細節，不會生成新的五官。
- **遮罩修正**：目前只修剪既有圖層像素，不會補回先前去背誤刪的角色，也不會修改不可變原圖。
- **尚未提供**：PSD 相容、GIF 匯入／匯出、動畫時間軸、Chrome 擴充功能、MCP server 與 3D 編輯。

## 開發與驗證

```sh
npm test
npm run test:images
```

`npm test` 不需要模型，包含本機 HTTP 測試；`test:images` 需要先備妥通用與動漫模型，使用倉庫內的授權圖片產生比較結果。

最近一輪少提示修正驗證為 **133 項測試通過**，並核對介面、離線 CLI 與儲存流程的輸出一致；這是 [2026-12-01 的驗證紀錄](qa/MASK-AUTO-REVIEW.md)，不是即時 CI 狀態。

<details>
<summary>重新產生比較頁</summary>

```sh
npm run review:sampling
npm run review:e
npm run review:islands
npm run review:masks:prepare
npm run review:masks
npm run review:mask-auto:prepare
npm run review:mask-auto
```

中間圖片與大型專案寫入 `qa/` 下各比較資料夾，通常不提交 Git。更多前置條件請看各驗證紀錄；較早期 QA 腳本可能依賴本機實驗檔。

</details>

服務只監聽 loopback。`.bitdraw-runtime.json` 是本機執行期權杖，已排除於 Git，請勿分享或提交。

回報問題可使用 [GitHub Issues](https://github.com/Teafox113/bit-draw/issues)。請附來源尺寸、輸出尺寸、色數、模式與重現步驟；圖片可提供局部，分享專案前請確認其中原圖適合公開。

## 授權與圖片署名

BIT DRAW 原創程式碼採 [MIT](LICENSE)，可修改、散布及商用，請保留授權聲明。第三方套件與模型維持各自授權，見 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

本頁動漫範例使用 Kasuga 的 [Wikipe-tan full length](https://commons.wikimedia.org/wiki/File:Wikipe-tan_full_length.png) 與 [Wikipe-tan do not](https://commons.wikimedia.org/wiki/File:Wikipe-tan_do_not.png)，採 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)。本專案做了裁切、像素化、縮色、背景合成、遮罩修正與描邊；衍生圖維持同一授權，**不改授權為 MIT**。背景使用 NASA Eileen Collins 公有領域人像。

完整來源、修改方式及截圖適用範圍見 [ASSET_LICENSES.md](ASSET_LICENSES.md)；README 圖片對照見 [圖片清單](docs/readme/README.md)。圖片作者與 NASA 並未為本專案背書。
