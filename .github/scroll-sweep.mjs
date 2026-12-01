import { execFileSync } from "node:child_process";

const [sizeName, widthRaw, heightRaw] = process.argv.slice(2);
const width = Number(widthRaw);
const height = Number(heightRaw);
if (!sizeName || !width || !height) {
  console.error("usage: scroll-sweep.mjs <name> <width> <height>");
  process.exit(1);
}

function adb(...args) {
  return execFileSync("adb", args, { encoding: "utf8" });
}

function shell(command) {
  return execFileSync("adb", ["shell", command], { encoding: "utf8" });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function samples() {
  const log = adb("logcat", "-d");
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

async function latest() {
  adb("logcat", "-c");
  adb("shell", "input", "tap", String(Math.round(width / 2)), String(Math.round(height * 0.45)));
  await sleep(500);
  const rows = samples();
  return rows.at(-1) ?? null;
}

async function openRoute(hash) {
  shell(`am start -n com.czair.warehouse/.MainActivity --es cz_route '${hash.replaceAll("'", "")}'`);
  await sleep(1200);
  const rows = samples();
  return rows.at(-1) ?? (await latest());
}

async function swipe(xRatio) {
  const x = Math.round(width * xRatio);
  const y1 = Math.round(height * 0.72);
  const y2 = Math.round(height * 0.34);
  adb("shell", "input", "swipe", String(x), String(y1), String(x), String(y2), "240");
  await sleep(450);
}

async function screen(name, xRatio = 0.5) {
  const before = samples().at(-1);
  if (!before) throw new Error(`${sizeName} ${name}: no scroll marker`);
  if (before.range > 48) {
    await swipe(xRatio);
    const moved = samples().at(-1);
    if (!moved || moved.top <= before.top + 12) {
      throw new Error(`${sizeName} ${name}: swipe left the page at ${moved?.top ?? "none"} of ${before.range}`);
    }
  }
  let previous = -1;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const now = samples().at(-1);
    if (!now || now.range <= 48 || now.top >= now.range - 24) break;
    if (now.top === previous) break;
    previous = now.top;
    await swipe(xRatio);
  }
  const end = samples().at(-1);
  if (!end) throw new Error(`${sizeName} ${name}: lost the scroll marker`);
  if (end.range > 48 && end.top < end.range - 40) {
    throw new Error(`${sizeName} ${name}: did not reach the end (${end.top} of ${end.range})`);
  }
  if (end.lastBottom > 0 && end.lastBottom > end.limit + 12) {
    throw new Error(`${sizeName} ${name}: bottom ${end.lastBottom} sits behind chrome at ${end.limit}`);
  }
  if (name === "products" && end.listBottom > 0 && end.listBottom > end.limit + 12) {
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
];

let materialId = "";
function rememberMaterial() {
  const log = adb("logcat", "-d");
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
