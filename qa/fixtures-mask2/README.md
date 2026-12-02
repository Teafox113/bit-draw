# 新增遮罩測試素材

sources.json 記錄原始尺寸、RGBA SHA-256、下載檔 SHA-256、作者、來源與授權。

- face.png：https://upload.wikimedia.org/wikipedia/commons/d/db/Wikipe-tan_face.png
- pointing.png：https://upload.wikimedia.org/wikipedia/commons/1/14/Wikipe-tan_do_not.png
- cat.png：https://raw.githubusercontent.com/scikit-image/scikit-image/v0.20.0/skimage/data/chelsea.png

原始檔以 Pillow 解碼並 convert('RGBA')，再 gzip 壓縮為 .rgba.gz；未改尺寸或去背。原始 PNG 不重複納入 Git。比較腳本只需要已收錄的 gzip 與雜湊，不依賴 Pillow。

face 與 pointing 為 Kasuga 的作品，選用 CC BY-SA 3.0；cat 為 Stefan van der Walt 的 Chelsea，CC0。原作頁及修改方式見專案 ASSET_LICENSES.md，動漫衍生圖維持 CC BY-SA 3.0，沒有改授權為 MIT。
