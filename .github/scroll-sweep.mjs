import { execFileSync } from "node:child_process";

const [sizeName, width, height] = process.argv.slice(2);
if (!sizeName || !width || !height) {
  console.error("usage: scroll-sweep.mjs <name> <width> <height>");
  process.exit(1);
}

function adb(...args) {
  return execFileSync("adb", args, { encoding: "utf8" });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function webviewSocket() {
  const listing = adb("shell", "cat /proc/net/unix");
  const sockets = [...listing.matchAll(/webview_devtools_remote_\d+/g)].map((match) => match[0]);
  const unique = [...new Set(sockets)];
  if (unique.length === 0) throw new Error("WebView devtools socket was not found");
  return unique[0];
}

let messageId = 0;
let socket;
const pending = new Map();

function send(method, params = {}) {
  const id = ++messageId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function connect() {
  let page;
  for (let attempt = 0; attempt < 8 && !page; attempt += 1) {
    try {
      const name = webviewSocket();
      adb("forward", "--remove", "tcp:9222");
      adb("forward", "tcp:9222", `localabstract:${name}`);
      const pages = await fetch("http://127.0.0.1:9222/json/list").then((response) => response.json());
      page = pages.find((entry) => entry.type === "page" && entry.webSocketDebuggerUrl);
    } catch {
      page = undefined;
    }
    if (!page) await sleep(1000);
  }
  if (!page) throw new Error("No WebView page for scroll sweep");
  socket = new WebSocket(page.webSocketDebuggerUrl);
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    const waiter = pending.get(message.id);
    if (!waiter) return;
    pending.delete(message.id);
    if (message.error) waiter.reject(new Error(JSON.stringify(message.error)));
    else waiter.resolve(message.result);
  });
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  await send("Runtime.enable");
}

async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || "evaluate failed");
  return result.result.value;
}

const MEASURE = `(() => {
  const overlay = document.querySelector(".item-pane [data-scroll-root], [data-slot='dialog-content'] [data-scroll-root], [data-slot='sheet-content'][data-scroll-root]");
  const nodes = [];
  if (overlay) nodes.push(overlay);
  else {
    if (document.scrollingElement) nodes.push(document.scrollingElement);
    document.querySelectorAll("[data-scroll-root]").forEach((node) => nodes.push(node));
  }
  let top = 0;
  let range = 0;
  let scroller = document.scrollingElement;
  for (const node of nodes) {
    const room = node.scrollHeight - node.clientHeight;
    if (room > range) {
      range = room;
      top = node.scrollTop || 0;
      scroller = node;
    }
  }
  let limit = window.innerHeight - 8;
  const capsule = document.querySelector("nav[aria-label='Mobile']");
  if (capsule) {
    const box = capsule.getBoundingClientRect();
    if (box.height > 20 && box.top > 80 && box.top < limit) limit = box.top - 4;
  }
  const actions = document.querySelector(".oui-detail-actions, [data-slot='dialog-footer']");
  if (actions) {
    const box = actions.getBoundingClientRect();
    if (box.height > 20 && box.top > 80 && box.top < limit) limit = box.top - 4;
  }
  const host = scroller === document.scrollingElement || scroller === document.documentElement || scroller === document.body
    ? document.querySelector("main")
    : scroller;
  const last = host && host.lastElementChild;
  const box = last ? last.getBoundingClientRect() : null;
  const list = document.querySelector(".oui-list");
  const listBottom = list ? list.getBoundingClientRect().bottom : null;
  const rows = [...document.querySelectorAll("[data-testid='catalogue-row']")];
  const lastRow = rows.length ? rows[rows.length - 1].getBoundingClientRect().bottom : null;
  return {
    top: Math.round(top),
    range: Math.round(range),
    limit: Math.round(limit),
    lastBottom: box ? Math.round(box.bottom) : null,
    listBottom: listBottom == null ? null : Math.round(listBottom),
    lastRow,
  };
})()`;

async function metrics() {
  return evaluate(MEASURE);
}

async function swipeTarget() {
  return evaluate(`(() => {
    const ratio = window.devicePixelRatio || 1;
    const pane = document.querySelector(".item-pane, [data-slot='dialog-content'], [data-slot='sheet-content']");
    const box = pane ? pane.getBoundingClientRect() : { left: 0, width: window.innerWidth, top: window.innerHeight * 0.2, height: window.innerHeight * 0.6 };
    const x = (box.left + box.width / 2) * ratio;
    const y1 = (box.top + box.height * 0.72) * ratio;
    const y2 = (box.top + Math.max(box.height * 0.28, 48)) * ratio;
    return { x: Math.round(x), y1: Math.round(y1), y2: Math.round(y2) };
  })()`);
}

async function swipe() {
  const point = await swipeTarget();
  adb("shell", "input", "swipe", String(point.x), String(point.y1), String(point.x), String(point.y2), "260");
  await sleep(350);
  adb("shell", "input", "touchscreen", "swipe", String(point.x), String(point.y1), String(point.x), String(point.y2), "260");
  await sleep(400);
}

async function go(hash) {
  await evaluate(`(() => {
    document.querySelector("[data-slot='dialog-close']")?.click();
    document.querySelector("[data-slot='sheet-close']")?.click();
    if (location.hash !== ${JSON.stringify(hash)}) location.hash = ${JSON.stringify(hash)};
  })()`);
  await sleep(700);
}

async function screen(name) {
  const before = await metrics();
  if (before.range > 48) {
    await swipe();
    const moved = await metrics();
    if (moved.top <= before.top + 12) {
      throw new Error(`${sizeName} ${name}: swipe left the page at ${moved.top} of ${moved.range}`);
    }
  }
  let previous = -1;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const now = await metrics();
    if (now.range <= 48 || now.top >= now.range - 24) break;
    if (now.top === previous) break;
    previous = now.top;
    await swipe();
  }
  const end = await metrics();
  if (end.range > 48 && end.top < end.range - 40) {
    throw new Error(`${sizeName} ${name}: did not reach the end (${end.top} of ${end.range})`);
  }
  if (end.lastBottom != null && end.lastBottom > end.limit + 12) {
    throw new Error(`${sizeName} ${name}: bottom ${end.lastBottom} sits behind chrome at ${end.limit}`);
  }
  if (name === "products" && end.listBottom != null && end.listBottom > end.limit + 12) {
    throw new Error(`${sizeName} ${name}: last product ends at ${end.listBottom}, capsule starts at ${end.limit}`);
  }
  console.log(`${sizeName} ${name}: ${end.top}/${end.range} bottom ${end.lastBottom} limit ${end.limit}`);
}

let materialId = "";

async function rememberMaterial() {
  const found = await evaluate(`(() => {
    const href = [...document.querySelectorAll("a")].map((link) => link.getAttribute("href") || "").find((value) => value.includes("item="));
    const match = href?.match(/item=([^&]+)/);
    return match ? decodeURIComponent(match[1]) : "";
  })()`);
  if (found) materialId = found;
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

await connect();
for (const [name, hash] of routes) {
  await go(hash);
  await rememberMaterial();
  await screen(name);
}

if (materialId) {
  await go(`#/materials?item=${encodeURIComponent(materialId)}`);
  await evaluate(`document.querySelector("[aria-label='Item']")?.parentElement?.querySelector("button")?.click?.()`);
  const specs = await evaluate(`[...document.querySelectorAll("button")].some((button) => button.textContent?.trim() === "Specs")`);
  if (specs) {
    await evaluate(`[...document.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Specs")?.click()`);
    await sleep(300);
  }
  await screen("item");
  for (const type of ["issue", "receipt", "return"]) {
    await go(`#/move?type=${type}&material=${encodeURIComponent(materialId)}`);
    await screen(type);
  }
  await go(`#/materials?item=${encodeURIComponent(materialId)}`);
  await sleep(400);
  const opened = await evaluate(`(() => {
    const button = [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === "Edit material");
    if (!button) return false;
    button.click();
    return true;
  })()`);
  if (opened) {
    await sleep(500);
    await screen("edit-material");
    await evaluate(`document.querySelector("[data-slot='dialog-close']")?.click()`);
  }
} else {
  console.log(`${sizeName}: skipped item flows, no material id (${materialId})`);
}

const phone = await evaluate("window.innerWidth < 768");
if (phone) {
  await go("#/");
  await evaluate(`document.querySelector("[aria-label='More']")?.click()`);
  await sleep(500);
  await screen("more-sheet");
  await evaluate(`document.querySelector("[data-slot='sheet-close']")?.click()`);
}

socket.close();
console.log(`${sizeName} sweep passed`);
