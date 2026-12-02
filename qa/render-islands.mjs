import {readFile,writeFile} from 'node:fs/promises';
const data=JSON.parse(await readFile('qa/island-review/data.json','utf8'));
const report=JSON.parse(await readFile('qa/island-review/report.json','utf8'));
for(const c of data.cases)for(const s of c.samples){const r=report.find(r=>r.case===c.id&&r.width===s.width&&r.variant===s.id);if(r)s.note=`本組移除 ${r.removedComponents} 塊／${r.removedPixels} px`+(r.bounds?`，位置 (${r.bounds.x}, ${r.bounds.y})`:'');}
let html=await readFile('qa/sampling-review-template.html','utf8');
html=html.replace('/* DATA */',JSON.stringify(data))
 .replace('<title>BIT DRAW · 取樣比較</title>','<title>BIT DRAW · 離散碎點與雙層輪廓</title>')
 .replace('取樣比較 · 由你選成品','離散碎點與雙層輪廓')
 .replace("storeKey='bitdraw-sampling-review-1'","storeKey='bitdraw-island-review-1'")
 .replace('hint.textContent=v.hint','hint.textContent=v.hint+(s.note?"。"+s.note:"")')
 .replace('<option>24</option><option>48</option>','<option>24</option>')
 .replace('色數上限<select','主體色數上限<select').replace(' 色上限',' 主體色上限')
 .replace('每組固定相同裁切、去背遮罩、尺寸和色數上限；關閉描邊、雜點清理與二次細節還原，避免混在一起比較。D／E／F 的差別只有細節強度。平均與其他模式的色盤會各自計算。','本輪固定 E 自然 35、原有縮色、24 色與 4 px 留白。I／J 只刪除被透明背景隔開的小碎片，不修改保留下來的顏色；S／T／U 再加入內 1 px、外 2 px 的雙層輪廓（最多額外兩色）。')
 .replace('自然模式從面積平均開始，只小幅調整亮度，不再逐格挑選亮點或黑線。0 代表不增強對比。它是待評估方案，不代表一定比較好。','八向相連的部件視為同一塊；最大部件與五官保護區會保留。I／T 保留隔 1 格的近鄰碎片，J／U 的保留距離改為 0。這是幾何判斷，無法分辨飾品或背景；大型殘留、相連殘留也不會移除。有些組合完全一樣，代表沒有符合條件的碎片，並非漏跑。')
 .replace('例如：E 的嘴巴較自然，但左眼仍太碎；48 色比 24 色更好。','例如：U 清掉底部碎片，但頭飾應保留；32 px 的 T 較自然。')
 .replace('version:1,reviews','version:3,reviews').replaceAll('bitdraw-sampling-review.json','bitdraw-island-review.json');
await writeFile('dist/island-review.html',html);
