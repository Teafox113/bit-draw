# README 圖片來源

這些檔案用於專案首頁，讓 GitHub 直接顯示圖片，不需執行本機 HTML。

| 檔案 | 來源與用途 |
|---|---|
| `poses-v16.png`、`wave-patch-v16.png` | `npm run review:poses` 及附加 `-- --canvas` 分別輸出三個動作的全圖對照與揮手局部預演。[實測](../../qa/POSE-REVIEW.md) |
| `characters-v15.png`、`feedback-v15.png`、`eyes-v15.png`、`belt-v15.png` | 角色精修、色階範例及兩次 CLI 局部預演。[重現方式](../../qa/STYLE-REVIEW.md) |
| `characters-v14.png`、`feedback-v14.png` | `npm run review:characters` 從信使與藥師兩張 AI 圖重建，顯示 64 格全圖與局部回饋。[實測](../../qa/CHARACTER-REVIEW.md) |
| `grid-v13.png`、`methods-v13.png` | `npm run review:ai` 從 [兩張 AI 測試原圖](../../dist/examples) 重建，分別顯示前後與四方案。[驗證紀錄](../../qa/AI-REVIEW.md)。 |
| `grid-v12.png`、`colors-v12.png` | `npm run review:grid` 以工作台核心生成的格距與色數對照。[驗證紀錄](../../qa/GRID-REVIEW.md)與[素材授權](../../ASSET_LICENSES.md)。 |
| `cover.svg` | 本專案繪製的向量標題與像素格，MIT。不是軟體效果圖。 |
| `../e-sticker-workbench.jpg` | 實際工作台截圖，展示左右比對、文件分頁、色票與圖層。 |
| `pixel-natural.png` | 原封複製 `qa/e-review/anime-180x180-24-E.png`，自然取樣 35、median 縮色。 |
| `pixel-refined.png` | 原封複製 `qa/e-review/anime-180x180-24-G.png`，相同取樣、refined 縮色。 |
| `pixel-sticker.png` | 原封複製 `qa/e-review/anime-180x180-24-S2.png`，G 加深色 1 px／白色 2 px 輪廓。 |
| `mask-before.png`、`mask-v1.png`、`mask-v2.png` | 從 `qa/mask-auto-review/report.json` 的 `pointing-raw`、180 px 案例直接解碼 `outputs[].crop`；使用原比較預覽，不另行修圖。ROI 為 x=130、y=60、width=46、height=70。檔案為原生 46 × 70 px，README 以 138 × 210 顯示；互動比較頁另採最近鄰顯示。 |

重建取樣輸出：`npm run review:e`。重建遮罩輸出：依 [驗證紀錄](../../qa/MASK-AUTO-REVIEW.md) 的準備與比較步驟執行。固定測試素材的 SHA-256 見 `qa/fixtures-v11/sources.json` 與 `qa/fixtures-mask2/sources.json`。

動漫素材為 Kasuga 的 Wikipe-tan；衍生像素圖與合成圖維持 CC BY-SA 3.0，並非 MIT。背景為 NASA 公有領域人像；介面與封面程式碼採 MIT。完整原作、作者、授權連結及修改說明見 [ASSET_LICENSES.md](../../ASSET_LICENSES.md)。
