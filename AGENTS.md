# BIT DRAW 開發與代理操作

這是人與 Codex／Claude 共用的像素編輯器。新功能需同時提供介面與 JSON 指令，兩者共用核心，不另做一套繪圖邏輯。各 app 維持獨立資料夾。

## 操作活頁

- 優先本機 CLI。先 node agent.mjs sessions，再 SESSION list，明確選擇 session、documentId 與 revision；不能猜活躍文件。
- inspect、recipes、rules 只取摘要。需要定位才匯出原圖、區域、focusPreview 或 atlas；不要印 source、完整像素、mask runs、壓縮 data 或 PNG base64。
- 修改帶 expectedRevision，先 dryRun；小步驟合成一批、一次復原。版本衝突或逾時先 inspect，不盲目重送。
- 優先 paint.rect、paint.line、fill、palette.map、region.paintVerified 等高階命令，不列數千個座標。
- 正式保存用 save；CLI 寫檔成功才 markSaved。修改離線 JSON 不代表活頁已更新。
- 保留不可變原圖、多文件獨立狀態及左右／上下／透明疊圖比對。
- .bitdraw-runtime.json 是本機權杖，禁止輸出、提交或分享；服務只監聽 loopback。

## 0.16 同角色的多張圖片

- 只在新匯入或已授權重建的文件使用。先選眼睛、頭髮、衣服都清楚的一張。series DOC REV qa/pose-job.json --profile team.json --preview parts.png 預演並寫新檔。三欄為原圖、分區、成品。已有規則可略過取樣。
- poses team.json doc-2@0 doc-3@0 預演，依 list 換成實際 ID 與版本。先檢查 eyes、missing，再對可疑文件用 series DOC REV team.json --preview check.png。整批確認後才加 --commit。遇到衝突先 list，已完成的文件不會自動回滾。
- patch DOC REV eyes auto --preview eyes.png 只看眼部。側臉可只找到一眼。method 為 keep 或 changed 為 0 就停止。逐張確認、交付與存檔。不要把全部色票、像素和遮罩送到對話中。

## 0.15 角色精修

- 新匯入的單人角色可用 character DOC REV qa/character-job.json --preview face.png。看過預演再用同版本 --commit。qa/style-job.json 另有換色範例。拿到 preview 才讀新圖，rows 依序為名稱、x、y、寬、高。
- 局部修正用 patch DOC REV eyes contrast --preview eyes.png 或 patch DOC REV x,y,w,h resample --preview crop.png。優先看原圖、目前、修正後三欄。選定才移除預覽選項加 --commit，之後用新版本。changed 為 0 可省略提交。既有手繪不要用 character 整張蓋掉。
- 估算色階與眼口定位仍需看圖。patch 保留框外及貼紙，框內可被覆寫。npm run review:style 及附加 -- --canvas 可重跑實測。

## 0.14 角色修復

- 單人動漫角色可用 local DOC REV [job.json] 預演。預設只看摘要。需要看圖才加 --preview crops.png，依回覆 preview 和 rows 讀取原圖、整圖、局部三欄，沒有 preview 就不要讀舊檔。眼睛、嘴和補線仍需核對。features 是候選區數。
- 使用 qa/character-job.json 可固定 64 × 64、24 色。確認後用相同參數移除 --preview 和檔名，改加 --commit。新 revision 交給 deliver，另用 save 保存。自訂 features 或 ink 時另備驗收檔。npm run review:characters 可重跑兩張角色圖。

## 0.13 代理選優

- 已確認連線後，import FILE --brief 只讀 ID、版本和原圖尺寸。best DOC REV [job.json] 預演，檢查 selected、ranks、review 和尺寸，確認後用同一版加 --commit。不要把未經授權的既有單層編輯覆寫。多層或局部編輯後用 score DOC [LAYER] 重算主體評分，audit 或 deliver 驗收合成 PNG。
- 規則圖與原生圖自動尺寸只保留固定候選。非規則 AI 圖可估算尺寸，review 需看圖，無法估算就指定寬高。分數限同原圖同尺寸，沒有臉部辨識或美感保證。npm run review:ai 可重跑實圖。

## 0.12 成品交付

- 先 grid DOC。native、grid 優先保護原尺寸，review 需指定尺寸或人工確認。repair DOC REV [job.json] 預設預演，確認摘要後再加 --commit。只對允許從原圖重建的單層執行。
- 固定 96 × 74 雙圈範例使用 qa/sticker-job.json。驗收用 audit DOC qa/sticker-goal.json，檢查 pass。要交檔可直接 deliver DOC NEW_REV qa/sticker-goal.json output.png，驗收後寫出同一份 PNG。五官和相連背景仍需看圖。專案需另外 save。
- npm run review:grid 不需模型。npm run build:trial 只複製試用入口及相依模組，發佈前核對 .trial-site 的檔案清單，禁止加入本機橋接、模型、權杖。

## 圖片與配色

- import → source 預覽 → pixel-plan / focus → image.pixelize 或 recipe 預演／提交 → 匯出核對 → 區域分類配色 → save/export。
- 原生輸出 width/height 為 1–1024；export scale 只是最近鄰放大。使用 plan.layout 換算來源座標，不把 exact 模式的 cellWidth 當成精確映射。
- 照片可用 quality 去背；動漫可用 anime、kind:illustration。使用者已選 E，後續基準明確帶 featureMode:natural、featureStrength:35、paletteMethod:median；crisp 劣化，不再預設推薦。paletteMethod:refined 為新比較選項，尚待評選，不能把較低色差當作視覺驗收。framing:face 會裁切，不代表保留完整原圖。
- 雙層輪廓用 outline.sticker，內／外圈各 1–4 px，padding 至少為兩者總和。預設保留封閉透明孔洞、禁止裁斷；回覆 sticker 含 layerId、sourceLayerId、clipped，可直接隱藏圖層比較。輪廓是靜態圖層，修改主體後需刪除舊輪廓再生成；重複執行會新增圖層。
- 所有模型結果需核對，reliability:review 不等於精確遮罩。多人、遮擋或含真人的背景仍可能誤留；沒找到臉時不可宣稱辨識成功。
- 描邊前可 image.cleanIslands maxArea:4 keepDistance:1；僅清除透明背景隔開的小部件，保留八向連通、最大部件、五官保護範圍及鄰近部件。先 dryRun 看 islands 摘要，幾何判斷不代表語意辨識。較強 16／0 仍可能誤刪飾品；不預設套用。recipes/anime-clean-sticker.json 可合併取樣、清理、雙層輪廓為一次復原。清理前先刪除舊輪廓，以免留下孤立外圈。
- 五官保護矩形為輸出座標；改尺寸後重新定位。清晰取樣保留來源亮暗細節，不生成五官。
- 先 regions，再用回傳的 region.paintVerified。區域 ID 不跨圖、不跨拓撲變動；顏色候選不是語意分類。
- skin/hair/clothes 等分類需看圖證據。無種子分區只是幾何區域。polygon 可拆同色相連部位；不傳完整遮罩給模型。
- 遮罩修正完成後，以 region.rules.apply reference:source 重配色；只改遮罩不等於改了像素。專用區域色盤優先於分類規則。

## 流程與保存

- 優先 recipes/anime-icon.json 或 smart-cutout.json。定義保存一次，之後用 recipeId、expectedUpdated、documentId、expectedRevision 與 values。
- recipes/anime-sticker.json 將像素化與雙層輪廓合為一批、一次復原；預設自然 35＋試用色群校正，可 values.paletteMethod:median 回到 E 縮色。先在單圖層文件執行，改輸出尺寸前移除舊輪廓。
- rules 跨圖重用分類→色盤，不重用舊圖的座標。操作前核對覆寫與待分類區域。
- 重要批次前可 backup；復原開新文件，不覆蓋活頁。備份在 IndexedDB，正式交付仍另存專案。
- 目前 0.11，內容 schema v5、外層 bitdraw-packed v1；可讀 v1–v4。模型不嵌入專案。不可用舊編輯器處理新格式。
- 只聲稱減少請求資料與往返；尚無實際 Token 基準，不把 JSON bytes 當 Token。

## 開發與發布

- npm ci --ignore-scripts；npm run setup:models；需要動漫時 npm run setup:anime。
- npm test 包含 loopback HTTP；UI 變更需真實瀏覽器檢查。npm run test:images 使用附帶的授權素材，詳見 qa/VERIFICATION-0.11.md。
- 新模式要測參數拒絕、原圖不變、預演／復原、精確尺寸及專案重開。避免對低風險文案建立重複測試。
- 提交前檢查秘密、模型二進位、大型專案與第三方授權。原創程式 MIT，素材與模型維持各自授權。
- 完整命令範例見 docs/COMMANDS.md。後續動畫以 frame 指令、對齊及洋蔥皮設計；MCP 作既有協定轉接。

## 提示式遮罩修正

- 先用 document.export 的局部 region 看圖，再指定 mask.refine version:1 space:output、activeLayerId、region、hints.keep/remove。提示各 1–64 點；ROI 最多 65536 格。座標為目前輸出像素，不跨尺寸直接重用。
- node agent.mjs schema mask.refine 可離線讀取共用規格；command.schema 是活頁查詢。48 個繪圖 op 全部有共用規格；schema 無 op 回傳精簡清單。
- document.maskPreview 需 documentId、expectedRevision、command；以 agent request FILE output.png 寫出局部前後圖。摘要含 removedPixels、reviewPixels、protectedPixels（攔下的刪除數）、changedBounds，沒有完整遮罩。確認後用 document.apply 同版本提交；圖片或提示改變須再預演。
- maxRemoveFraction 預設 .35，以 ROI 非透明格為分母；超過即整批拒絕。不要未看圖就提高上限。不確定路徑分數不是語意機率；少量保留點不代表整個角色已被保護。
- 目前為 JavaScript 色彩／邊界種子路徑分割，使用已縮色像素，不是 GrabCut。只修剪透明度，不恢復先前被去背的部分、不改 source matte。重建會重設，需重跑流程；在獨立貼紙輪廓之前使用。
- recipes/prompt-mask.json 支援 rectangle 與 maskHints 型別；先存流程再傳 values。同一圖與尺寸可重播，任意新圖仍需看圖定位。尚未量測實際 Token 節省比例。

## 所有繪圖指令共用規格

- 48 個 op 全部由 dist/command-contracts.js 定義與驗證，capabilities 的清單也取自同一處。先 `node agent.mjs schema` 讀摘要，再 `schema OP [VERSION]` 只讀要用的規格；不要每次傾倒全部 Schema。
- 舊 op 省略 version 時補成 1；mask.refine 必須明確指定 1 或 2。有效舊欄位保留相容性，過去可能被忽略的未知欄位現在拒絕，包含巢狀設定。JSON Schema 驗證欄位形狀，畫布邊界、ID 與跨欄位條件仍由核心檢查。
- `node agent.mjs normalize old.json new.json` 離線檢查並寫出帶 version 的單筆／陣列，回覆只有路徑與數量。流程的 $param 定義不要直接交給 normalize；透過 recipe.run 解析後共用核心驗證。
- 活頁 action 與繪圖 op 是兩層；這輪統一的是 48 個繪圖 op，不是所有查詢／檔案傳輸 action。未新增 MCP server。

## 少提示遮罩 v2

- 使用 mask.refine version:2、space:output、layerId、region、hints:{remove:[…]}。autoHints 預設 true，可不給 keep；先挑小範圍與明確背景點。不是任意圖片零提示去背，ROI 仍需看圖指定。
- 從背景提示相反側、不同色的像素取保留候選；依有限的亮度／色度差補背景候選。edgeGuard 預設 .015，對可由前景色解釋的像素保守保留。候選可能含背景、也可能漏掉角色顏色，必須看局部 PNG。
- 有效 background 分類可提供移除候選，其他人工命名分類可提供保留候選；自動 area-N 分類不當作語意證據。分類過期不能重用。
- 回覆 manualHints／generatedHints 數量、edgeRetainedPixels 與 abstained／reason，不回傳整張遮罩。abstained 表示沒有足夠提示，沒有刪除像素；補點後再預演。明確手動保留點、五官保護與未知像素維持保留。
- recipe-save recipes/prompt-mask-auto.json 後只傳 ID、版本、region 與 partialMaskHints。不要把不同取景／尺寸的座標直接重播。局部改好後重新分類，最後再描邊。
