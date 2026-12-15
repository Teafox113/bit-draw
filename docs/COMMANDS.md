# 指令操作

BIT DRAW 的瀏覽器與離線 CLI 共用 `dist/core.js`。本機代理透過 `agent.mjs` 操作活頁；檔案批次使用 `cli.mjs`。代理不需要模擬滑鼠，也不需要傳送整張像素陣列。

## 選擇文件

啟動 `node server.mjs` 並開啟工作台後：

```sh
node agent.mjs help
node agent.mjs sessions
node agent.mjs SESSION list
node agent.mjs SESSION inspect DOC
node agent.mjs SESSION import input.png
node agent.mjs SESSION source DOC source-preview.png
```

`SESSION`、`DOC` 與 revision 必須使用實際回傳值。每個瀏覽器分頁各自連線，頁面內可有多份文件。`inspect` 只回傳尺寸、圖層、色盤、版本等摘要，不回傳原圖、模型或完整遮罩。

## 0.16　系列共用和局部選優

先用 `sessions` 和 `SESSION list` 找到工作台與文件。以下用三張**新匯入**的單人圖示範。請替換 SESSION、文件 ID 與版本。重建會覆寫主體，舊稿請先保存。

```sh
node agent.mjs SESSION series doc-2 0 qa/pose-job.json --profile team.json --preview parts.png
node agent.mjs SESSION poses team.json doc-2@0 doc-3@0 doc-4@0
node agent.mjs SESSION series doc-3 0 team.json --preview check.png
node agent.mjs SESSION poses team.json doc-2@0 doc-3@0 doc-4@0 --commit
node agent.mjs SESSION patch doc-3 1 eyes auto --preview eye.png
```

1. 選一張五官和服裝清楚的圖來建色盤。`--profile` 僅限預演，寫入新的 JSON 檔案，放在 `--preview` 前。只需要單張重建時可省略兩個選項，確認後加 `--commit`。使用現成的 [站姿規則](../qa/pose-style.json) 可以跳過建色盤。
2. `poses` 一次收 1 到 8 個不重複的 DOC@REV。只回傳各張版本、色數、眼睛候選數、缺色階的類別與分數。第二次加 `--commit` 會先預演全部，再逐張提交。中途失敗時檢查 `committed` 與 `list`，不要重送整批。各文件獨立復原，逾時的那一張須另查。
3. 只針對有疑問的部位要求局部預覽。三欄為原圖、現況、候選。若要採用，移除 `--preview eye.png` 並加入 `--commit`。最後依新版本逐張 `deliver` 與 `save`。

### 共用核心的 JSON

```json
{"op":"asset.repair","strategy":"series","width":80,"height":80,"maxColors":24,"line":{"width":1,"color":"#27162f"}}
```

- 先從透明背景、相近比例的全身像開始。可用 `line.width` 0、1、2 保留原邊或往內描邊。這和外加的 `sticker` 分開，後者另預留兩色。建議給定寬高，原生格線保護或無法估算時須指定尺寸。
- 取回 `asset.series.style` 後，用 `style` 取代 `line`。它含版本、輪廓和各區色階。不要同時傳入 0.15 的頂層 `ramps`。每張重算遮罩，依頭髮、皮膚、眼睛、嘴部、服裝、配件、陰影、輪廓、背景分區，僅建立有像素的標籤。部位缺色階或色差過大時在整份共用色盤選近色。`missing` 只列缺少色階的類別。
- 工作台和試用版都能固定、匯出與讀取規則。為了重現相同的配色，請重用同一份 JSON。試用版不開本機代理連線。

```json
{"op":"asset.repair","strategy":"patch","target":"eyes","method":"auto"}
```

`eyes` 包含單眼側臉。也可用 `left`、`right`、`mouth`、`face` 或以輸出座標的 `region` 取代 `target`。比較保留、整線、重新取樣、強化明暗及有定位時的結構修復。局部誤差包含原圖色差、邊緣明暗和變更代價。`ranks` 越低越好，`null` 表示整體評分下降或亮部保護未通過。改善不超過 0.05 時保留先前方案。有效系列分區會鎖定輪廓，局部改色受該區色票限制。遇到 `keep` 或 `changed: 0` 可直接略過提交。

[看三個尺寸的實測與限制](../qa/POSE-REVIEW.md)

## 0.15　角色精修與局部修正

新圖可先用 `character` 從原圖重建，再用 `patch` 修目前畫布。兩者都是 `asset.repair` 的策略，各自獨立提交和復原。已有手繪內容且只想改一小區時，直接用 patch。工作台於「像素重建」的取樣方案切換。Lite 可在「角色精修」之後追加一個區域，切回「不再修正」可復原該步。複製局部修正指令時只複製最後一步。

### 代理看圖再修

先查 sessions 和 SESSION list。將 SESSION、DOC、REV 換成實際值，R1 和 R2 分別取自前一次提交回覆的 revision。

```sh
node agent.mjs SESSION import dist/examples/courier.png --brief
node agent.mjs SESSION character DOC REV qa/character-job.json --preview face.png
node agent.mjs SESSION character DOC REV qa/character-job.json --commit
node agent.mjs SESSION patch DOC R1 eyes contrast --preview eyes.png
node agent.mjs SESSION patch DOC R1 42,49,15,15 resample --preview belt.png
node agent.mjs SESSION patch DOC R1 42,49,15,15 resample --commit
node agent.mjs SESSION deliver DOC R2 qa/character-job.json output.png
node agent.mjs SESSION save DOC character.bitdraw.json
```

這是[信使的實測流程](../qa/STYLE-REVIEW.md)。兩個預演共用 R1，只提交保留的方案。其他圖片請依 `rows` 重新定位。每行是 `[名稱,x,y,寬,高]`，使用輸出格座標。預設只回傳摘要，傳入 `--preview` 才會產生局部 PNG。拿到 `preview` 欄位再讀檔，避免誤讀舊圖。遇到版本衝突先 inspect。指令不會呼叫付費 API。

### character

```json
{"op":"asset.repair","strategy":"character","width":64,"height":64,"maxColors":24,"smooth":true,"ramps":{"clothes":["#153549","#147f83","#9ae8b9"]}}
```

- 延用 local 的尺寸、格線保護、單層限制、貼紙、features 與 ink。原生或規則格在未指定尺寸時跳過造型處理。需要套用色階時請指定寬高，或使用可估算非規則格距的圖片。
- 利用原圖支持的明暗樣點調整上眼瞼、瞳孔、反光和嘴線，再於五官外整理缺乏原圖支持的單格轉折。smooth 預設開啟。眼口處理使評分下降時會回退並回傳 reverted。整線若使評分下降或可疑鋸齒變多也會撤回。使用者指定換色時保留換色意圖。
- `ramps` 可指定 hair、skin、clothes 的任意組合，每組 2–5 個六位 HEX，依亮度自動排序。[可重用設定](../qa/style-job.json)可直接取代範例的重建設定。交付另用只含尺寸與色數的驗收條件。色數受限時可能合併其他近似色，無法容納時拒絕整次重建。估算主色群可能誤選或漏選，無眼口定位時不套自訂色階。
- 摘要包含 prior 與 score 分數、details 眼口格數、smooth 整線格數及 ramps 估算或指定色階。API 的 `asset.character` 提供對應欄位，整線格數為 smoothed。局部圖為原圖、0.14、0.15。

### patch

```json
{"op":"asset.repair","strategy":"patch","target":"eyes","method":"contrast"}
```

- 目標擇一。用 `target` 選 face、eyes、left、right、mouth。left 和 right 以畫面方向為準，face 只含眼口三框。或用 `"region":{"x":42,"y":49,"width":15,"height":15}` 指定矩形。CLI 亦接受 JSON 設定檔。
- 具名區域預設 structure 重建眼口。矩形預設 resample 從原圖重新取樣。另可用 smooth 整線、contrast 強化明暗。只使用目前主體色盤，跳過透明格。保留框外像素及獨立貼紙圖層。重取樣可能蓋掉框內手修，預演後決定是否提交。
- 限完整原圖 contain 取景、指定或估算尺寸、單幀、單層或貼紙主體、最多 262144 格、二值透明且最多 64 色。拒絕裁切、去背遮罩或尺寸不符的畫布。定位失敗時可改用矩形和 resample。若需要更小色數上限可另帶 maxColors 驗收。
- 回覆 `changed`、`prior`、`score` 和方法。預覽三欄為原圖、目前畫布、修正結果。預演沒有改變時可直接跳過提交。直接呼叫 `document.apply` 時，一次只放一筆命令，傳入實際的 expectedRevision，並把 dryRun 和 visual 都設成 true，從 `asset.patch.regions` 讀取範圍。

## 0.14　角色局部選優與視覺回饋

先確認連線及文件。匯入後用新的文件 ID 和 revision 取代 DOC 與 REV。

```sh
node agent.mjs SESSION import dist/examples/courier.png --brief
node agent.mjs SESSION local DOC REV qa/character-job.json --preview crops.png
```

省略 `--preview crops.png` 即可只拿摘要。核對圖像或摘要後，以相同版本提交，用回傳的 NEW_REV 交付。

```sh
node agent.mjs SESSION local DOC REV qa/character-job.json --commit
node agent.mjs SESSION deliver DOC NEW_REV qa/character-job.json output.png
node agent.mjs SESSION save DOC character.bitdraw.json
```

[範例設定](../qa/character-job.json)僅含驗收可接受的寬高與色數。含策略或開關的自訂設定需另備驗收檔。核心命令範例如下。

```json
{"op":"asset.repair","version":1,"strategy":"local","width":64,"height":64,"maxColors":24,"features":true,"ink":true}
```

- 工作台「像素重建」和 Lite「重建方案」皆可切換局部選優。預演與提交使用同一核心。從原圖重建會取代目前單層內容。多層、多幀或圖層不透明度低於 100% 時停止。先保存已有編輯。
- 自動模式省略寬高。原生或規則格走固定方案，CLI 回覆 `native:true`，不建立縮圖。對非規則格，若兩軸的格距相近且至少一軸證據充足，允許另一軸略弱。證據仍不足時指定寬高。指定或估算尺寸預設 24 色，最多 262144 格。
- `local` 先執行整圖四方案選優，再以區塊的色差、明暗變化與相鄰接縫決定取樣。各方案套用同一色盤及透明輪廓。五官優先處理，必要時合併近似色以騰出色票。整體分數下降時先嘗試撤回外緣補線，仍較低則回到整圖結果。
- `features` 和 `ink` 僅供 local，預設皆開。前者以眼部反光、暗部和膚色估算一對眼睛和嘴。後者根據原圖深色筆畫補短缺口與內側輪廓，跳過五官候選區及透明格。可分別關閉，兩者都關閉仍做分區取樣。雙圈貼紙另外使用 `sticker`。
- CLI 的 `base` 是整圖方案，`score` 是最終主體分數，`tiles` 記錄各候選被採用的區塊數。`features` 是候選區數，`ink` 是補線數，`changed` 是相對整圖方案改色的格數，含色票合併。`fallback` 若為 `rim` 表示撤回外緣補線，`global` 表示保留整圖。局部結果標記 `review:true`。
- `--preview` 僅供預演。只有回傳 `preview` 時才讀取新檔。每行依序為原圖、整圖方案和修復後的主體，不含貼紙層。依 `rows` 讀取五官候選 face、補線集中處 ink、高色差區 check，缺乏候選時顯示中心 center。每行 432 × 112，最多三行。圖片不寫入專案，CLI 不列印像素或 Base64。
- 直接用 `document.apply` 時，單筆 local 預演可帶 `dryRun:true` 和 `visual:true` 取得 PNG。區域座標在 `asset.local.regions`，以輸出格為單位。完整候選分數在 `asset.ranks`，最終主體分數在 `asset.quality`。修改要帶 expectedRevision，衝突時先 inspect。

[兩張 AI 角色圖的八組實測與限制](../qa/CHARACTER-REVIEW.md)

## 0.13　非規則格線、評分與選優

已用 `node agent.mjs sessions` 選定連線後，可讓代理只讀必要數字。

```sh
node agent.mjs SESSION import dist/examples/panda.png --brief
node agent.mjs SESSION best DOC REV
node agent.mjs SESSION best DOC REV --commit
node agent.mjs SESSION score DOC
node agent.mjs SESSION audit DOC
```

將 SESSION、DOC、REV 換為實際連線、匯入回覆的 id 與 revision。第二行為預演，核對後才執行第三行。使用者有指定尺寸時用 `best DOC REV qa/sticker-job.json`，提交時在最後加上 `--commit`。交付沿用下面的 deliver，用提交後的新版本。遇到逾時或衝突請先 inspect。

| 入口 | 回覆與用途 |
|---|---|
| `import FILE --brief` | 僅列文件 ID、版本和原圖尺寸。 |
| `grid DOC` | 保留 0.12 的保守判斷。若 mode 為 review 且有 estimate，附候選 size、pitch、support。support 是局部間距的加權支持度，不能當成機率。 |
| `best DOC REV [options.json] [--commit]` | 以一筆 asset.repair 執行，比較四種方案。回覆版本、預演狀態、驗收、尺寸、色數、selected、ranks 和 review。沒有候選圖陣列。 |
| `score DOC [LAYER]` | 重新評估指定主體層，預設使用目前圖層。document.score 接受 documentId、選填 layerId 與 expectedRevision。隱藏或非 100% 不透明度的圖層請先核對。 |
| `repair DOC REV options.json` | 要取得品質分項、留白及修正內容時，使用帶 strategy 的設定檔，回覆完整 asset 摘要。 |

只需一個 op 即可在現有 document.apply 或已保存的流程啟用選優。

```json
{"op":"asset.repair","version":1,"strategy":"best"}
```

**方案**　省略 strategy 保留 0.12 行為。fixed 使用固定格線，adaptive 逐列與逐欄把取樣邊界向鄰近的強色差移動，最大位移為名義格距的 40%。每格用 5 × 5 個內部樣點聚合近色。detail 讓窄筆畫及亮點有更多機會留下。clean 修正部分單格突起並用 refined 色群校正。best 依序比較上述四種。preset 控制固定方案的取樣，其他三種使用各自的局部色群。

**尺寸**　使用者指定寬高時一律優先。自動尺寸遇到原生圖或已知整數格，只執行 fixed，不重複縮放。一般格線辨識失敗時，local、best、adaptive、detail、clean 才根據橫縱相鄰色塊的距離嘗試估算，預設 24 色。半格裁斷、空圖、間距證據不足時停止，手動指定尺寸再試。原本已是低色數二值透明的圖可能判為原生，若要強制重採樣請指定寬高。局部校準與四方案選優最多 262144 格，較大輸出可選 fixed。

**決策**　每個候選從同一份原圖取樣。合成後先檢查留白、色數、透明度和尺寸，未通過的候選不參與排序。零個合格就整批拒絕。同分時依 fixed、adaptive、detail、clean 排序。估算尺寸、最高分低於 75、或前兩名差距小於 1 分會標示 review。這是看圖提示，仍需用原版本明確提交。只有勝出方案會寫入文件，整批一次復原。[評分公式與實圖結果](../qa/AI-REVIEW.md)

## 0.12　辨識、預演、驗收與交付

```sh
node agent.mjs SESSION grid DOC
node agent.mjs SESSION repair DOC REV qa/sticker-job.json
node agent.mjs SESSION repair DOC REV qa/sticker-job.json --commit
node agent.mjs SESSION audit DOC qa/sticker-goal.json
node agent.mjs SESSION deliver DOC NEW_REV qa/sticker-goal.json output.png
```

先用 sessions、list 確認實際連線與文件。第二行預演，核對後才執行第三行。交付時 NEW_REV 使用提交回傳的 revision。只想輸出時可省略 audit，deliver 已驗收同一份 PNG。CLI 只列路徑和摘要。驗收失敗不寫檔，請勿拿舊的同名檔當新結果。

- **document.grid** 只分析原圖。mode 為 native、grid 或 review。cell 和 offset 是兩軸格距與起點，size 是候選寬高。score 是邊界集中程度，並非成功機率。只採用兩軸各至少四條有效邊界的整數格距，單軸最大 256。沒有規則格線而且在畫布上限內、可見色至多 256、透明度二值的圖片會保留 1 倍。部分裁斷不會自動切除。大型或有漸層的影像可能需指定輸出尺寸。
- **asset.repair** 使用 document.apply 的既有 dryRun、expectedRevision 與復原機制。省略檔案時 CLI 使用 `{"op":"asset.repair","version":1}`，保留原生尺寸或按偵測格距重建。review 時拒絕自動套用。提供 maxColors 才會限制自動模式色數。不要把修改過的單層當成原圖，這個指令會取代現有編輯內容。只允許單一可見、未鎖、不透明度 100% 的圖層，指令須置於批次最後。
- **指定尺寸** 同時提供 width、height（1–1024）。等比例放入，預設 illustration、24 色，可選 photo 或 ai-pixel。maxColors 為 2–64，sticker 為 true 時至少 4 色。margin 代表合成後最小透明留白。雙圈固定內 1 外 2，取樣時預留 3 格加 margin。自動格距模式不改畫布來塞入輪廓，留白不夠會拒絕。只在合成超色時從原圖重新計算一次，主體上限減 2，若仍失敗就整批復原。asset.fixes 只列出採取的修正。
- **document.audit** 讀現有圖層的合成結果，不依賴上次的報告。goal 接受成對的 width、height，另可設 maxColors、margin、binary（預設 true）。空白、尺寸、可見 RGB 色數、半透明、外留白與 PNG 回讀差異會依序列為 empty、size、colors、alpha、margin、png-diff。結果看 pass，查詢本身完成不代表驗收通過。binary 設為 false 可允許半透明，但若瀏覽器編碼改變可見 RGB，回讀檢查仍會失敗。
- **document.deliver** 需要 documentId、expectedRevision，接受同一份 goal。僅通過時回傳 1 倍完整 PNG 和 audit，CLI 直接落檔。無法判斷五官、意圖或語意去背是否正確。用一般 export 可查看未通過的圖。指定局部或放大仍用 document.export。

[範例指令](../qa/sticker-job.json)與[驗收條件](../qa/sticker-goal.json)可分別保存重用。線上試用版的「複製代理指令」會產生單筆 JSON，可存為本機 repair 的工作設定。瀏覽器試用版沒有連線到本機工作台。

## 一批完成像素化

將下列內容寫成 `request.json`，替換文件 ID 及版本：

```json
{
  "action":"document.apply", "documentId":"doc-2", "expectedRevision":0,
  "dryRun":true,
  "commands":[{
    "op":"image.pixelize", "width":96, "height":74, "padding":2,
    "kind":"illustration", "preset":"illustration", "framing":"face",
    "removeBackground":"anime", "subjectThreshold":0.5, "colors":24,
    "preserveFeatures":true, "featureMode":"balanced",
    "finish":{"autoProtect":true,"kind":"illustration","restoreDetails":true,
      "detailMode":"balanced","despeckle":{"maxArea":2}}
  }]
}
```

```sh
node agent.mjs SESSION apply request.json
```

`dryRun` 驗證並回傳變更摘要，不改活頁。確認後設 `dryRun:false`，再次核對 revision 再提交。一批為一次復原；失敗整批回復。提交後匯出 PNG 檢查結果；若需套用前比較圖，可在複製文件上提交、匯出後檢查。

- `width/height` 是原生尺寸，1–1024；`contain` 保留比例、`cover` 裁切填滿、`stretch` 拉伸。匯出倍率不改原生尺寸。
- `framing`：`full`、`face`、`subject`；也可用來源座標 `crop:{x,y,width,height}`，與 framing 擇一。沒找到臉時會報錯，改用全圖或明確裁切。
- `removeBackground`：`false`、`fast`、`model`、`quality`、`anime`。後三者需本機模型。已有透明輪廓時直接使用 alpha。
- 動漫用 `kind/preset:illustration`、`anime`；照片可用 `kind/preset:photo`、`quality`。原有 balanced 和 crisp 保留；crisp 可能過度強化亮暗小色群，請先比較。
- 試用 `featureMode:natural`、`featureStrength:35`（0–100，預設 35）。0 是五官區域平均取樣；提高強度只加入有限亮度修正，縮色不另提高五官權重。回覆包含 mode、strength、paletteWeight，不必讀像素陣列。
- `image.finish.detailMode` 支援 balanced、crisp、strong、natural；自然模式可帶 `detailStrength:0–100`。`autoProtect` 與手動 `protect` 擇一；保護矩形使用輸出座標。

去背及五官仍需看圖核對。多人物、遮擋、透明特效、很小的側臉都可能失敗。逾時或版本衝突後先 inspect，不自動重送。

## 重複使用流程

### E 基準、色群校正與雙層貼紙

描邊前可加 `{"op":"image.cleanIslands","maxArea":4,"keepDistance":1}`。這會刪除目前圖層上，被透明背景隔開、面積不超過門檻且遠離主要部件的小碎片，不重新配色。

`maxArea` 為 1–64，`keepDistance` 為 0–16，計算八向距離中的空白格數。斜角相連仍屬同一部件；所有面積並列最大的部件、超過面積門檻的部件，以及碰到任何五官保護區的部件都保留。小碎片不能互相充當距離基準，避免沿碎點串一路誤留。預設沿用 detail.protect；可傳輸出座標的 `protect` 矩形陣列覆寫，`protect:[]` 明確取消保護。沒有 region 參數。

`dryRun` 回覆 `islands`：removedPixels、removedComponents、components、keptNearby、protectedComponents、bounds、layerId 與使用的參數。0 表示沒有候選，不是失敗。套用會令目前圖層的既有分類遮罩標示失效；來源原圖不變，可復原。最近一次貼紙圖層仍存在時會拒絕清理，請先刪除舊輪廓，再清理並重新產生；其他手動建立或複製的輪廓也須自行處理。

`recipes/anime-clean-sticker.json` 使用 E 自然 35＋median、清理 4／1、雙層輪廓。保存後可只帶 recipeId、expectedUpdated、documentId、expectedRevision 與 values；例如 `{"width":180,"height":180,"maxArea":16,"keepDistance":0}`。先 dryRun 再套用，三個步驟整批一次復原。這是幾何清理，不移除大型或與主體相連的背景；飾品仍可能誤刪。

介面與動漫流程採自然 35；為避免改變舊流程結果，原始指令省略 featureMode 時仍為 balanced。重現 E 請明確帶：

```json
{"op":"image.pixelize","width":96,"height":74,"padding":4,"colors":24,
 "preset":"illustration","kind":"illustration","framing":"face",
 "removeBackground":"anime","preserveFeatures":true,
 "featureMode":"natural","featureStrength":35,"paletteMethod":"median"}
```

`paletteMethod:"refined"` 為 G 試用方案：從 median-cut 色盤開始做最多三輪加權色群校正，再將每格對應到最近色。限制主體色數、不改透明遮罩，額外運算在既有 Worker 執行。它降低的是加權 RGB 平方誤差，不保證每張圖的五官更好看。已完成的圖層也可用 `{"op":"palette.reduce","count":24,"method":"refined"}` 縮色；若圖層已不超過色數上限，這個命令不會重新取樣或改色。

像素化後可在同一批命令接上：

```json
{"op":"outline.sticker","innerWidth":1,"outerWidth":2,
 "color":"#252333","lightColor":"#ffffff","geometry":"diamond",
 "exteriorOnly":true,"allowClipping":false}
```

內外圈各為 1–4 px，`geometry` 可選 diamond（四向）或 square（八向）。使用目前圖層的非透明範圍，無 region 參數；在其下方新增輪廓圖層，作用中圖層仍是原主體。預設 `exteriorOnly:true` 只處理與畫布邊緣四向連通的透明區域，留下封閉孔洞。輪廓最多另外增加兩色，不計入 pixelize 的主體色數上限。

透明留白須至少為內外圈寬度總和；不足時整批拒絕、不修改文件。只有明確允許截斷時才帶 `allowClipping:true`。回覆的 `sticker` 摘要提供 `layerId`、`sourceLayerId`、`outlined`、`innerWidth`、`outerWidth`、`exteriorOnly`、`clipped`。例如 `layer.update id:回傳的layerId patch:{visible:false}` 可比對主體，無需讀整張像素。

輪廓是靜態圖層。修改主體後需重新產生，重複執行會新增圖層；重新跑不同尺寸的像素化前應移除舊輪廓。`recipes/anime-sticker.json` 將兩個步驟保存為一次復原的流程，預設 G 縮色＋內 1／外 2 px、留白 4 px；可只傳 values 覆寫色數、尺寸、padding、內外圈寬度或 paletteMethod。UI 在「像素重建 → 雙層貼紙輪廓 · 獨立圖層」提供同一命令的預演與套用。

```sh
node agent.mjs SESSION recipe-save recipes/anime-icon.json
node agent.mjs SESSION recipes
node agent.mjs SESSION recipe RECIPE_ID
node agent.mjs SESSION run run.json
```

`run.json` 使用儲存時回傳的 recipe ID 與 updated 值：

```json
{"documentId":"doc-2","expectedRevision":0,"recipeId":"RECIPE_ID",
 "expectedUpdated":1234567890,"dryRun":true,
 "values":{"width":96,"height":74,"colors":24,"framing":"face","threshold":0.5}}
```

先 dryRun，再提交。流程定義只存一次，之後只傳 ID、版本與變動參數。`recipes/smart-cutout.json` 適合照片；`recipes/anime-icon.json` 適合動漫。`recipe ID output.json` 可匯出定義。減少的是請求內容及操作次數，尚未測量不同模型的實際 Token 用量。

## 區域、分類與配色

```sh
node agent.mjs SESSION regions DOC
node agent.mjs SESSION labels DOC
node agent.mjs SESSION atlas DOC atlas.png
node agent.mjs SESSION rules
```

先看原圖／區域預覽，再用回傳的 `region.paintVerified` 或 `region.label` 指令操作。分離色塊可以歸到同一分類；同色相連的不同部位可用 polygon 分開。無種子的自動分區只產生幾何區域，不能當成皮膚、頭髮等語意判定。

`region.label` 建立具名遮罩與分類；`region.mask` 支援增減、split、merge、grow、shrink、fillHoles、keepLargest。每區域專用色盤優先於分類規則。`rule.save/get/run` 可跨圖片沿用分類到色盤的規則，但不能沿用另一張圖的遮罩座標或 region ID。

完成遮罩修正後，以 `region.rules.apply reference:source` 重新配色。只改遮罩並不會自動改掉已填錯的像素。重建或改尺寸後需重新分類。

## 常用操作

| 指令 | 用途 |
|---|---|
| grid.set / rebuild | 格寬高、起點、取樣方式與每格單色重建 |
| layer.add / duplicate / update / move / delete / mergeDown | 圖層、鎖定、可見性與不透明度 |
| paint.rect / paint.line / paint.stroke / fill | 矩形、線條、像素筆與連通填色 |
| palette.analyze / mix / map / reduce | 原圖色盤、混色、指定色盤映射、縮色 |
| swatch.save / select / replace / delete | 自訂具名色盤 |
| color.replace / adjust | 色碼替換、亮度與對比 |
| image.autoFocus / image.cutout / image.finish | 五官保護、去背、細節修整與描邊 |
| outline.auto | 外輪廓、內輪廓、色塊邊界；新增圖層 |
| image.pipeline | 像素化、帶種子分區、分類配色批次 |
| undo / redo | 單獨成批執行 |

座標從 0 開始；像素修改可帶矩形 `region`。完整能力清單見 `node agent.mjs help`，可執行範例在 `examples/`、`recipes/` 與測試。

## 儲存、備份及離線批次

```sh
node agent.mjs SESSION backup
node agent.mjs SESSION backups
node agent.mjs SESSION restore BACKUP_ID
node agent.mjs SESSION save DOC output.bitdraw.json
node agent.mjs SESSION export DOC output.png
node agent.mjs SESSION open output.bitdraw.json
node cli.mjs input.bitdraw.json examples/layers-commands.json output.bitdraw.json
```

備份存於同瀏覽器來源的 IndexedDB；restore 開新文件。save 寫入磁碟成功後才標記已儲存。離線 CLI 不會更新瀏覽器活頁。預設保存 bitdraw-packed v1，內容為專案 v5；讀取舊 v1–v4，模型不嵌入專案。

`document.focus` 需 expectedRevision，可指定 kind、subjectMode、subjectThreshold；`document.focusPreview` 可輸出 PNG。`document.readRegion` 最多讀 4096 px，以色盤＋RLE 回傳。`document.export` 可帶局部 region；透過 `request request.json output.png` 寫檔。不要將 PNG base64、壓縮專案 data 或 `.bitdraw-runtime.json` 送入對話。

## 提示式遮罩修正與共用規格

`node agent.mjs schema mask.refine` 不需服務連線；活頁可送 `{"action":"command.schema","op":"mask.refine"}`。兩者與核心驗證引用同一份 JSON Schema（Draft 2020-12）。目前 48 個繪圖 op 均已遷移；省略 version 的舊指令以 v1 驗證，mask.refine 必須明確指定 1 或 2。本版尚無 MCP server。

以下為實圖 180 × 180 案例，其他圖片需重新定位：

```json
{
  "op":"mask.refine","version":1,"space":"output","layerId":"layer-1",
  "region":{"x":42,"y":78,"width":35,"height":46},
  "hints":{"keep":[{"x":59,"y":94},{"x":67,"y":107},{"x":64,"y":117},{"x":48,"y":95}],"remove":[{"x":47,"y":103}]},
  "uncertainty":0.08,"edgeWeight":3,"maxRemoveFraction":0.6
}
```

先送 `document.maskPreview`，帶 documentId、expectedRevision 與上述 command；用 `node agent.mjs SESSION request preview.json preview.png` 保存左右局部比較。PNG 不進入文字回覆；摘要回傳刪除數、不確定保留數、保護攔下數及修改範圍。預演不變更版本或復原歷史。確認後送 `document.apply`，帶同一 documentId、expectedRevision 及 commands 陣列。

保留／刪除各 1–64 點，需在非透明的 ROI 內；ROI 面積最多 65536 格。未知欄位、版本、座標系、衝突點、鎖定圖層、刪除點碰到五官保護範圍均拒絕。maxRemoveFraction 預設 .35，以 ROI 非透明格數為分母，超過則整批失敗。uncertainty 是路徑分數差門檻（0–.9），不是正確機率。不確定像素保持原樣。

`recipes/prompt-mask.json` 可透過 recipe-save 保存；recipe.run 的 values 提供 layerId、region、hints、limit、uncertainty。rectangle 與 maskHints 為新型別，與核心共用欄位驗證。可重用流程結構；座標只適用相同來源、取景與尺寸。建議像素化 → 提示修正 → 分類／配色 → 貼紙輪廓。

修正使用目前圖層已縮色的 RGB 作為導引，只刪除像素，不補回已去背部位。原圖與 source matte 不變；重建會重設修正。已有獨立貼紙輪廓時需先移除它，避免留下孤立外圈。區域標註在像素刪除後失效，需重新分析。

## 共用規格與舊指令轉換

48 個繪圖 op 均使用 dist/command-contracts.js；capabilities 清單與核心驗證共用來源。每份 Schema 標明 version、欄位型別、界限與座標用途（output/source/mixed/none）。這些是欄位規格；文件狀態、圖層 ID、遮罩、座標是否超出目前畫布等，仍需執行核心的動態檢查。

```sh
node agent.mjs schema
node agent.mjs schema paint.rect
node agent.mjs schema mask.refine 2
node agent.mjs normalize old-commands.json versioned-commands.json
```

schema 不給 op 時只回傳精簡清單；指定 op 才回完整規格。活頁查詢為 `{"action":"command.schema","op":"mask.refine","version":2}`，省略 op 回目錄。繪圖 op 的 version 與查詢 action 的協定是不同層；本輪不變更檔案／文件傳輸 action 的格式。

舊 op 沒有 version 時按 v1 驗證；mask.refine 一直需要明確版本。normalize 只接受單筆指令或最多 1000 筆陣列，驗證全部成功才寫檔；它不會更新開啟中的文件，也不轉換流程的 $param 佔位符。未知欄位與巢狀欄位現在會拒絕，避免拼錯參數卻默默執行。舊流程保留不帶 version 的寫法即可，解析後與 UI／CLI 走同一核心。

## mask.refine v2：少提示模式

```json
{
  "op":"mask.refine","version":2,"space":"output","layerId":"layer-1",
  "region":{"x":42,"y":78,"width":35,"height":46},
  "hints":{"remove":[{"x":47,"y":103}]}
}
```

這是 180 px 全身動漫比較案例的座標。沿用 document.maskPreview → document.apply，兩次均帶 documentId 與 expectedRevision。autoHints 預設 true；從背景提示相反側選擇不同色的保留候選，再依相近色度、有限亮度差補背景候選。edgeGuard 預設 .015，範圍 0–.3；增加時保留更多與前景相似的像素，但也可能保留背景。不是正確率，也不是新增語意模型。

hints 在 v2 可省略，keep/remove 各可為 0–64 點。無背景提示時，只有既存有效 background 分類能補入；其他有效命名分類可補保留點，自動 area-N 分類不作語意證據。仍找不到可靠兩側候選時回覆 abstained:true、reason，刪除數為 0。不要把這當成已完成去背。autoHints:false 可關閉補點，但仍需手動提供兩側證據。

回覆額外含 manualHints、generatedHints（各為 keep/remove 數量）、edgeRetainedPixels（色彩保護攔下的候選數），不傳大型座標陣列。保留點、既有五官保護、ROI 外部與剩餘像素 RGB 不變。獨立輪廓需先刪除，修正完成後重新生成。重建原圖仍會重設這次修正。

`recipes/prompt-mask-auto.json` 使用 partialMaskHints 型別。保存一次後，以 recipeId、expectedUpdated、documentId、expectedRevision 和 values 執行；region 與 hints 仍需對應目前尺寸。沒有量測實際 Token 消耗，節省的是重複規格、座標輸入與回傳資料量。
