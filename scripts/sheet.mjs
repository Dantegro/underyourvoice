// Frames laid out as contact sheets, each with its file name, so that a run's frames can be looked through a sheet at a time.
//
//   node scripts/sheet.mjs out/polish/before/play investigator-grieving-house [--cols 4] [--rows 4] [--width 1600]
//
// Takes every .jpg in the folder whose name starts with the prefix, in name order, and writes <prefix>-sheet-N.jpg beside them.
import { readdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";

const [dir, prefix] = process.argv.slice(2);
const arg = (name, fallback) => (process.argv.includes(`--${name}`) ? Number(process.argv[process.argv.indexOf(`--${name}`) + 1]) : fallback);
const cols = arg("cols", 4);
const rows = arg("rows", 4);
const width = arg("width", 1600);
const files = readdirSync(dir).filter((f) => f.startsWith(prefix) && f.endsWith(".jpg") && !f.includes("-sheet-")).sort();
if (!files.length) throw new Error(`no frames named ${prefix}* in ${dir}`);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width, height: 100 } });
const each = cols * rows;
for (let n = 0; n * each < files.length; n++) {
  const cells = files
    .slice(n * each, (n + 1) * each)
    .map((f) => `<figure><img src="data:image/jpeg;base64,${readFileSync(`${dir}/${f}`).toString("base64")}"><figcaption>${f.slice(prefix.length + 1)}</figcaption></figure>`)
    .join("");
  await page.setContent(`<style>body{margin:0;background:#111;display:grid;grid-template-columns:repeat(${cols},1fr);gap:4px}figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:4px;top:2px;color:#ff0;font:14px monospace;text-shadow:0 0 3px #000}</style>${cells}`);
  await page.waitForLoadState("load");
  await page.screenshot({ path: `${dir}/${prefix}-sheet-${n}.jpg`, type: "jpeg", quality: 80, fullPage: true });
}
await browser.close();
console.log(`${Math.ceil(files.length / each)} sheets of ${files.length} frames`);
