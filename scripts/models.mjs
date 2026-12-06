// Makes the models (src/models) into models/*.glb, by way of models.html on the dev server, so they're made with the game's
// own code. Run again after changing one. The dev server has to be running.
//
//   npm run models
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const port = process.argv.includes("--port") ? process.argv[process.argv.indexOf("--port") + 1] : 5173;
const browser = await chromium.launch();
const page = await browser.newPage();
// A throw in the model code fails at once, rather than when the wait below runs out.
const failed = new Promise((_, reject) => page.on("pageerror", reject));
const began = Date.now();
// The models are made as the page loads, which can take longer than a page is given to.
await page.goto(`http://localhost:${port}/models.html`, { waitUntil: "commit" });
await Promise.race([page.waitForFunction(() => window.made, null, { timeout: 300_000 }), failed]);
const made = await page.evaluate(() => window.made);
mkdirSync("models", { recursive: true });
for (const [name, base64] of Object.entries(made)) {
  const bytes = Buffer.from(base64, "base64");
  writeFileSync(`models/${name.replaceAll(" ", "-")}.glb`, bytes);
  console.log(`${name.padEnd(12)} ${(bytes.length / 1024).toFixed(0)} KB`);
}
console.log(`made in ${((Date.now() - began) / 1000).toFixed(0)} s`);
await browser.close();
