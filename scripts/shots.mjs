// Capture screenshots of each tab from the running dev server (localhost:3100)
// using the system Chrome via puppeteer-core. Outputs to docs/screenshots/.
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE || "http://localhost:3100";
const OUT = "docs/screenshots";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox", "--force-color-profile=srgb", "--hide-scrollbars"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1240, height: 940, deviceScaleFactor: 2 });
await page.goto(BASE, { waitUntil: "networkidle0" });

async function tab(name) {
  await page.click(`[data-testid="tab-${name}"]`);
  await sleep(450);
}
async function shot(name) {
  const el = (await page.$("main")) || page;
  await el.screenshot({ path: `${OUT}/${name}.png` });
  console.log("✓", name);
}

// 1) Capture — file drag&drop mode
await page.click('[data-testid="mode-file"]');
await sleep(300);
await shot("01-capture-file");

// 2) Capture — URL (arXiv/PDF/article) mode
await page.click('[data-testid="mode-url"]');
await sleep(300);
await shot("02-capture-url");

// 3) Library
await tab("Library");
await shot("03-library");

// 4) Search — run a query
await tab("Search");
await page.type('[data-testid="search-query"]', "how to suppress lithium dendrite growth in batteries");
await page.click('[data-testid="search-run"]');
await page.waitForSelector('[data-testid="search-hits"]', { timeout: 5000 }).catch(() => {});
await sleep(500);
await shot("04-search");

// 5) Review — reveal a card
await tab("Review");
await page.waitForSelector('[data-testid="review-reveal"]', { timeout: 5000 }).catch(() => {});
await page.click('[data-testid="review-reveal"]').catch(() => {});
await sleep(400);
await shot("05-review");

// 6) Graph — full knowledge graph
await tab("Graph");
await sleep(700);
await shot("06-graph");

// 7) Graph — concept filter (click the "Park" author hub)
await page.evaluate(() => {
  const gs = [...document.querySelectorAll('[data-testid="graph-node-author"]')];
  const park = gs.find((g) => g.querySelector("text")?.textContent === "Park");
  park?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});
await sleep(500);
await shot("07-graph-filter");

await browser.close();
console.log("done →", OUT);
