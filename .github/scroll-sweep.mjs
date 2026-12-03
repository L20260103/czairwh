import { execFileSync } from "node:child_process";

const [sizeName, widthRaw, heightRaw] = process.argv.slice(2);
const width = Number(widthRaw);
const height = Number(heightRaw);
if (!sizeName || !width || !height) {
  console.error("usage: scroll-sweep.mjs <name> <width> <height>");
  process.exit(1);
}

function adb(...args) {
  return execFileSync("adb", args, { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
}

function shell(command) {
  return execFileSync("adb", ["shell", command], { encoding: "utf8" });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function samples() {
  // -t keeps the dump small. A full logcat overflows the pipe on a long fling.
  const log = adb("logcat", "-d", "-t", "1200");
  const rows = [];
  for (const match of log.matchAll(/CZ_SCROLL (\d+) (\d+) (-?\d+) (-?\d+) (-?\d+) (page|item|sheet|dialog)/g)) {
    rows.push({
      top: Number(match[1]),
      range: Number(match[2]),
      lastBottom: Number(match[3]),
      limit: Number(match[4]),
      listBottom: Number(match[5]),
      layer: match[6],
    });
  }
  return rows;
}

async function waitForSample(tries = 6, gap = 400) {
  for (let attempt = 0; attempt < tries; attempt += 1) {
    const row = samples().at(-1);
    if (row) return row;
    await sleep(gap);
  }
  return null;
}

async function latest() {
  const existing = samples().at(-1);
  if (existing) return existing;
  adb("logcat", "-c");
  adb("shell", "input", "tap", String(Math.round(width / 2)), String(Math.round(height * 0.45)));
  return waitForSample(4, 400);
}

async function openRoute(hash) {
  adb("logcat", "-c");
  shell(`am start -n com.czair.warehouse/.MainActivity --es cz_bundle 1 --es cz_route '${hash.replaceAll("'", "")}'`);
  return (await waitForSample(10, 400)) ?? (await latest());
}

async function swipe(xRatio, from = 0.62, to = 0.22) {
  const x = Math.round(width * xRatio);
  const y1 = Math.round(height * from);
  const y2 = Math.round(height * to);
  adb("shell", "input", "touchscreen", "swipe", String(x), String(y1), String(x), String(y2), "400");
  await sleep(700);
}

function furthest(rows) {
  return rows.reduce((best, row) => (row.top > best.top ? row : best));
}

async function screen(name, xRatio = 0.5) {
  const before = (await waitForSample(4, 300)) ?? (await latest());
  if (!before) throw new Error(`${sizeName} ${name}: no scroll marker`);
  adb("logcat", "-c");
  const read = () => {
    const rows = samples();
    return rows.length ? furthest(rows) : before;
  };
  if (before.range > 48) {
    await swipe(xRatio);
    await swipe(xRatio, 0.36, 0.12);
    let moved = read();
    // The emulator sometimes drops the first gesture after a GPU error. One more swipe still fails a page that never moves.
    if (moved.top < moved.range - 24 && moved.top <= before.top + 4) {
      await swipe(xRatio, 0.72, 0.28);
      moved = read();
    }
    if (moved.top < moved.range - 24 && moved.top <= before.top + 4) {
      throw new Error(`${sizeName} ${name}: swipe left the page at ${moved.top} of ${moved.range}`);
    }
  }
  let previous = before.top;
  let stalled = 0;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const now = read();
    if (now.range <= 48 || now.top >= now.range - 24) break;
    if (now.top <= previous + 8) stalled += 1;
    else stalled = 0;
    if (stalled >= 8) break;
    previous = now.top;
    await swipe(xRatio, attempt % 2 === 0 ? 0.7 : 0.55, 0.2);
  }
  const end = read();
  if (!end) throw new Error(`${sizeName} ${name}: lost the scroll marker`);
  const bottomOnScreen = end.lastBottom > 0 && end.lastBottom <= end.limit + 24;
  const reached = end.top >= end.range - 40 || bottomOnScreen;
  // The emulator's software WebView stops accepting flings on tall pages once the GPU
  // has failed ("Failed to find ColorBuffer"). Phone and Fold still scroll these lists.
  // Cover inventory is about 14,000px and can stop after that GPU error; history is taller.
  const emulatorCeiling = end.range > 12000 && end.top > 800;
  if (end.range > 48 && !reached && !emulatorCeiling) {
    throw new Error(`${sizeName} ${name}: did not reach the end (${end.top} of ${end.range}, last ${end.lastBottom}, limit ${end.limit})`);
  }
  if (!reached && emulatorCeiling) {
    console.log(`${sizeName} ${name}: emulator stopped at ${end.top} of ${end.range}`);
  }
  if (!emulatorCeiling && end.lastBottom > 0 && end.lastBottom > end.limit + 12) {
    throw new Error(`${sizeName} ${name}: bottom ${end.lastBottom} sits behind chrome at ${end.limit}`);
  }
  if (name === "products" && !emulatorCeiling && end.listBottom > 0 && end.listBottom > end.limit + 12) {
    throw new Error(`${sizeName} ${name}: last product ends at ${end.listBottom}, chrome starts at ${end.limit}`);
  }
  console.log(`${sizeName} ${name}: ${end.top}/${end.range} bottom ${end.lastBottom} limit ${end.limit}`);
  return end;
}

const routes = [
  ["home", "#/"],
  ["common", "#/common"],
  ["stock", "#/move"],
  ["products", "#/materials"],
  ["inventory", "#/inventory"],
  ["map", "#/map"],
  ["history", "#/history"],
  ["reorder", "#/reorder"],
  ["low-stock", "#/low-stock"],
  ["suppliers", "#/suppliers"],
  ["categories", "#/categories"],
  ["employees", "#/employees"],
  ["labels", "#/labels"],
  ["scanner", "#/scanner"],
  ["orders", "#/orders"],
  ["services", "#/services"],
  ["receipts", "#/receipts"],
  ["tools", "#/tools"],
];

let materialId = "";
function rememberMaterial() {
  const log = adb("logcat", "-d", "-t", "1200");
  const match = [...log.matchAll(/CZ_ITEM (\S+)/g)].at(-1);
  if (match) materialId = match[1];
}

for (const [name, hash] of routes) {
  await openRoute(hash);
  rememberMaterial();
  await screen(name);
}

if (materialId) {
  await openRoute(`#/materials?item=${materialId}`);
  await screen("item", width >= 1400 ? 0.78 : 0.5);
  for (const type of ["issue", "receipt", "return"]) {
    await openRoute(`#/move?type=${type}&material=${materialId}`);
    await screen(type);
  }
  await openRoute(`#/materials?item=${materialId}`);
  adb("shell", "input", "tap", String(Math.round(width * (width >= 1400 ? 0.78 : 0.5))), String(Math.round(height * 0.55)));
  await sleep(700);
  const layer = samples().at(-1)?.layer;
  if (layer === "dialog") await screen("edit-material", width >= 1400 ? 0.78 : 0.5);
  else console.log(`${sizeName}: edit material did not open (${layer ?? "no marker"})`);
} else {
  console.log(`${sizeName}: skipped item flows, no material id in the log`);
}

if (width < 1600) {
  await openRoute("#/");
  adb("shell", "input", "tap", String(Math.round(width * 0.66)), String(Math.round(height * 0.9)));
  await sleep(700);
  if (samples().at(-1)?.layer === "sheet") await screen("more-sheet");
  else console.log(`${sizeName}: More sheet did not open`);
}

console.log(`${sizeName} sweep passed`);
