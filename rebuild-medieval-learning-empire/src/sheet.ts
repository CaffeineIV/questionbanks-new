/* Debug contact sheet: ?sheet=<theme>&part=<buildings|terrain>  — handy to eyeball every sprite of a theme. */
import { THEMES } from "./game/themes";
import { buildingSprite, bridgeSprite, decorSprite, foundationSprite, roadSprite, tileSprite, type Sprite } from "./game/sprites";
import type { PlotKind } from "./game/world";

export function renderSheet(root: HTMLElement, themeIdx: number, part: string) {
  const th = THEMES[themeIdx] ?? THEMES[0];
  const c = document.createElement("canvas");
  const W = 1500;
  const H = part === "terrain" ? 520 : 1500;
  c.width = W;
  c.height = H;
  c.style.background = "#123a52";
  root.appendChild(c);
  const g = c.getContext("2d")!;
  g.fillStyle = "#17506c";
  g.fillRect(0, 0, W, H);
  const put = (s: Sprite, x: number, y: number, label?: string) => {
    g.drawImage(s.c, x - s.ox, y - s.oy, s.w, s.h);
    if (label) {
      g.fillStyle = "#fff";
      g.font = "11px sans-serif";
      g.fillText(label, x - 20, y + 40);
    }
  };
  if (part === "terrain") {
    let x = 60;
    for (let v = 0; v < 4; v++) put(tileSprite(th, "g", v), (x += 80), 60);
    put(tileSprite(th, "plaza", 0), (x += 80), 60);
    put(tileSprite(th, "pond", 0), (x += 80), 60);
    put(bridgeSprite(th, "i"), (x += 80), 60);
    put(bridgeSprite(th, "j"), (x += 80), 60);
    x = 60;
    for (let m = 0; m < 16; m++) put(roadSprite(th, m), (x += 80), 140);
    x = 60;
    for (const k of ["tree", "bush", "rock", "flower", "spec"]) for (let v = 0; v < 3; v++) put(decorSprite(th, k, v), (x += 80), 260, `${k}${v}`);
    put(foundationSprite(th, 1), 100, 400);
    put(foundationSprite(th, 2), 260, 400);
    return;
  }
  const rows: [PlotKind, number][] = [["keep", 6], ["house", 3], ["farm", 3], ["tower", 4], ["library", 4], ["market", 4], ["forge", 3], ["chapel", 4], ["hall", 4], ["harbor", 3]];
  let y = 150;
  let x = 80;
  for (const [k, max] of rows) {
    for (let t = 1; t <= max; t++) {
      const s = buildingSprite(th, k, t, 0);
      const wide = k === "keep" ? 300 : 190;
      if (x + wide > W) {
        x = 80;
        y += 230;
      }
      put(s, x + wide / 2 - 40, y + (k === "keep" ? 80 : 0), `${k}${t}`);
      x += wide;
    }
    if (k === "keep" || k === "tower" || k === "hall") {
      x = 80;
      y += k === "keep" ? 260 : 220;
    }
  }
}
