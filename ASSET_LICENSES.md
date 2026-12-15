# 圖片與測試素材授權

程式碼的 MIT 授權不涵蓋下列第三方圖片。圖片沒有重新授權為 MIT。

README 展示圖片：`docs/readme/pixel-*.png` 沿用 Wikipe-tan full length 的像素化、縮色與描邊衍生圖；`docs/readme/mask-*.png` 為 Wikipe-tan do not 與 NASA 人像合成後的局部遮罩比較。上述動漫衍生圖維持 CC BY-SA 3.0。`docs/readme/cover.svg` 是本專案原創向量標題，採 MIT。各檔案與測試產物的對照見 [圖片清單](docs/readme/README.md)。

| 素材 | 作者與原始來源 | 授權與修改 |
|---|---|---|
| Wikipe-tan full length | Kasuga， [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Wikipe-tan_full_length.png) | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)（[法律全文](https://creativecommons.org/licenses/by-sa/3.0/legalcode)）。本專案使用 CC BY-SA 選項；解碼、背景合成、去背、裁切、縮放、縮色及像素化的衍生圖繼續採 CC BY-SA 3.0。 |
| Eileen Collins, early NASA portrait | NASA，[Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Eileen_Collins,_early_NASA_portrait.jpg) | 公有領域；測試中縮放、裁切、去背及像素化。 |
| Coffee | Rachel Michetti，由 [scikit-image data](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.coffee) 提供 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)；解碼、縮放並作為動漫合成背景。 |

適用位置：

- `qa/fixtures-v11/anime.rgba.gz`、`photo.rgba.gz`、`coffee.rgba.gz` 是上述圖片的 gzip 壓縮 RGBA；尺寸、來源與 SHA-256 見同目錄 `sources.json`。
- `dist/sampling-review.html` 內嵌的取樣圖、`qa/sampling-review/` 產物及比較頁截圖也適用上述素材授權；動漫衍生圖採 CC BY-SA 3.0，照片維持原來源狀態。
- `dist/e-review.html`、`qa/e-review/`、`docs/e-sticker-review.jpg` 與 `docs/e-sticker-workbench.jpg` 同樣適用；本輪另做色群校正、雜點清理與雙層輪廓。
- `dist/island-review.html`、`qa/island-review/` 與 `docs/island-review.jpg` 同樣適用；另做離散碎片刪除與雙層輪廓。
- `docs/quality-v10.html`、`docs/quality-v11.html` 內嵌比較圖、對應截圖及 `qa/workspace-0.10.png` 中的動漫衍生圖片，維持 CC BY-SA 3.0；照片維持上述來源狀態。截圖中的 BIT DRAW 介面與文件程式碼採 MIT。
- `qa/real-v*/` 內本機產出的圖片、專案內嵌原圖及其衍生圖也遵循各來源授權。這些大型產物通常不提交 Git。動漫與其他素材的背景合成圖採 CC BY-SA 3.0。
- `qa/portrait-source-v6.png`、`portrait-pixel-v6.png`、`portrait-night-v6.png` 為本專案程式產生的合成測試圖；內建 BOTANICAL 示例亦由本專案程式繪製，採 MIT。

比較頁已標示作者、原作、授權連結及修改方式。轉載動漫比較圖時，請保留這些資訊與 CC BY-SA 3.0 授權；若單獨匯出圖片，應將署名資訊一起提供。以上署名不表示原作者或 NASA 為 BIT DRAW 背書。

- `dist/mask-review.html`、`qa/mask-review/` 與 `docs/mask-review.jpg` 的實圖比較適用以上素材授權；另做人工提示的局部透明度刪除。動漫合成圖與其比較截圖採 CC BY-SA 3.0。

## 少提示比較新增素材

| 素材 | 作者與來源 | 授權與修改 |
|---|---|---|
| Wikipe-tan face | Kasuga，[Commons](https://commons.wikimedia.org/wiki/File:Wikipe-tan_face.png) | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)；解碼、縮放、縮色，透明底控制組。 |
| Wikipe-tan do not | Kasuga，[Commons](https://commons.wikimedia.org/wiki/File:Wikipe-tan_do_not.png) | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)；解碼、合成背景、去背、縮色、局部遮罩修正，衍生圖同授權。 |
| Chelsea the cat | Stefan van der Walt，[scikit-image](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea) | CC0；解碼、縮放、縮色、局部遮罩修正及作為合成背景。 |

適用於 qa/fixtures-mask2/、qa/mask-auto-review/、dist/mask-auto-review.html 與 docs/mask-auto-review.jpg。檔案雜湊與原始尺寸見 qa/fixtures-mask2/sources.json。比較頁中動漫與照片合成圖維持 CC BY-SA 3.0；照片獨立結果維持原授權。程式碼仍採 MIT。

## 0.12 格線與色數比較

`docs/readme/grid-v12.png` 和 `docs/readme/colors-v12.png` 收錄 Kasuga 的 Wikipe-tan 臉部、指向前方及全身角色，Stefan van der Walt 的 Chelsea、NASA 太空人與 Rachel Michetti 的咖啡。各圖使用的素材依圖中內容而定。修改包含縮放、縮色、雙圈描邊、重新取樣與並排比較。兩張比較圖以 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) 分享。原始檔的署名、來源和個別授權見 [第一組](qa/fixtures-mask2/sources.json)與[第二組](qa/fixtures-v11/sources.json)。線上 BOTANICAL-01 為專案內程式繪製的範例。

## 0.16 同角色動作示例

[三格信使原圖](dist/examples/poses.png)由 OpenAI ImageGen 依本專案的文字提示生成，未提供外部角色參考圖。[四欄比較](docs/readme/poses-v16.png)和[眼部預演](docs/readme/wave-patch-v16.png)由 BIT DRAW 產生。原圖隨試用版提供作測試用途。程式碼的 MIT 授權不代表對生成角色的獨占或第三方權利保證。[生成提示與重現步驟](qa/POSE-REVIEW.md)。

## 0.15 角色精修與局部操作

[角色與配色](docs/readme/characters-v15.png)、[局部比較](docs/readme/feedback-v15.png)、[雙眼預演](docs/readme/eyes-v15.png)與[背帶預演](docs/readme/belt-v15.png)沿用下方信使與藥師兩張 AI 原圖。由 BIT DRAW 核心及本機 CLI 產生，詳見[實測紀錄](qa/STYLE-REVIEW.md)。

## 0.14 AI 角色圖與局部比對

[信使](dist/examples/courier.png)和[藥師](dist/examples/herbalist.png)由本專案於 2026-12-15 使用 OpenAI ImageGen 依文字描述產生。試用版按需讀取相同 PNG。[前後比較](docs/readme/characters-v14.png)及[局部回饋](docs/readme/feedback-v14.png)由 BIT DRAW 重建、放大和排版，詳見[測試紀錄](qa/CHARACTER-REVIEW.md)。MIT 程式碼授權不作為 AI 圖片獨占權利的聲明。

## 0.13 AI 測試原圖與比較圖

[小熊貓](dist/examples/panda.png)及[茶壺小屋](dist/examples/kettle.png)為本專案於 2026-12-15 使用 OpenAI ImageGen 依文字描述產生的測試 PNG。線上版按需載入相同檔案。[前後圖](docs/readme/grid-v13.png)與[四方案圖](docs/readme/methods-v13.png)由本專案縮色、重建、放大展示及排版。這些圖片的來源與測試方法見 [0.13 驗證紀錄](qa/AI-REVIEW.md)。MIT 程式碼授權不作為 AI 圖片獨占權利的聲明。
