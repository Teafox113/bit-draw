export function botanical() {
  const tile = document.createElement('canvas'); tile.width = tile.height = 48; const ctx = tile.getContext('2d');
  const rect = (color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  // Original procedural test artwork: a tiny botanical exploration robot.
  rect('#162c2e', 12, 39, 24, 3); rect('#274342', 8, 41, 33, 2);
  rect('#152b2b', 15, 31, 6, 9); rect('#152b2b', 27, 31, 6, 9);
  rect('#739e78', 16, 32, 4, 6); rect('#95bb8b', 28, 32, 4, 6);
  rect('#d8e8af', 13, 38, 8, 3); rect('#d8e8af', 27, 38, 8, 3);
  rect('#173936', 10, 22, 28, 10); rect('#173936', 7, 24, 4, 8); rect('#173936', 37, 24, 4, 8);
  rect('#92b78b', 8, 25, 3, 5); rect('#cfde9b', 37, 25, 3, 5);
  rect('#1c4540', 14, 23, 20, 12); rect('#487866', 15, 24, 18, 9); rect('#66957a', 17, 25, 14, 7);
  rect('#e2dca0', 20, 26, 8, 5); rect('#ca995f', 22, 27, 4, 3);
  rect('#152e30', 12, 10, 24, 15); rect('#152e30', 10, 13, 28, 10);
  rect('#78997a', 13, 11, 22, 13); rect('#d4e4b3', 14, 11, 20, 3); rect('#a9c69c', 11, 14, 26, 8);
  rect('#4a7969', 12, 21, 24, 3); rect('#172f34', 15, 15, 18, 7); rect('#26535a', 16, 16, 16, 5);
  rect('#79d2c6', 18, 17, 3, 3); rect('#d9f7cc', 19, 17, 2, 1); rect('#79d2c6', 27, 17, 3, 3); rect('#d9f7cc', 28, 17, 2, 1);
  rect('#345f54', 22, 8, 4, 3); rect('#6b9d57', 23, 4, 2, 5);
  rect('#3e704a', 17, 3, 6, 3); rect('#a2cb68', 18, 3, 4, 2); rect('#42754b', 25, 1, 6, 4); rect('#c7de80', 26, 1, 4, 2);
  rect('#d6c67c', 5, 13, 2, 2); rect('#d6c67c', 40, 8, 2, 2); rect('#87bda4', 4, 36, 2, 2); rect('#87bda4', 40, 32, 2, 2);
  const large = document.createElement('canvas'); large.width = large.height = 384; const lc = large.getContext('2d'); lc.imageSmoothingEnabled = false; lc.drawImage(tile, 0, 0, 384, 384);
  const image = lc.getImageData(0, 0, 384, 384); let seed = 137;
  for (let i = 0; i < image.data.length; i += 4) if (image.data[i + 3]) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = (seed % 19) - 9;
    for (let c = 0; c < 3; c++) image.data[i + c] = Math.max(0, Math.min(255, image.data[i + c] + noise));
  }
  return {width:384,height:384,pixels:image.data};
}
