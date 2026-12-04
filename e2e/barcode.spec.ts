import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { expect, test } from "@playwright/test";
import { prepareZXingModule, writeBarcode, type WriteInputBarcodeFormat } from "zxing-wasm/writer";

import { mockSupabase } from "./mock";

function wasmBinary(spec: string): ArrayBuffer {
  const bytes = readFileSync(createRequire(import.meta.url).resolve(spec));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

async function barcodePng(format: WriteInputBarcodeFormat, text: string): Promise<string> {
  await prepareZXingModule({
    overrides: { wasmBinary: wasmBinary("zxing-wasm/writer/zxing_writer.wasm") },
    fireImmediately: true,
  });
  const written = await writeBarcode(text, { format, scale: 4, withQuietZones: true });
  if (!written.image) throw new Error(written.error || "no barcode image");
  return Buffer.from(await written.image.arrayBuffer()).toString("base64");
}

test("WebKit decodes barcode images when the phone has no built-in reader", async ({ page }) => {
  const samples: Array<[WriteInputBarcodeFormat, string, string]> = [
    ["Code128", "CZ00001", "CZ00001"],
    ["Code39", "CZ00001", "CZ00001"],
    ["EAN13", "4006381333931", "4006381333931"],
    ["EAN8", "96385074", "96385074"],
    ["UPCA", "036000291452", "036000291452"],
    ["UPCE", "01234565", "0012345000065"],
    ["QRCode", "CZ00001", "CZ00001"],
    ["DataMatrix", "CZ00001", "CZ00001"],
    ["PDF417", "CZ00001", "CZ00001"],
  ];
  const images = [];
  for (const [format, text, want] of samples) images.push({ png: await barcodePng(format, text), want, format });
  await page.goto("#/");
  const values = await page.evaluate(async (rows) => {
    const { decodeBarcodeImage } = await import("/src/lib/barcodeReader.ts");
    const out: string[] = [];
    for (const row of rows) {
      const img = new Image();
      img.src = `data:image/png;base64,${row.png}`;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.drawImage(img, 0, 0);
      out.push((await decodeBarcodeImage(ctx.getImageData(0, 0, canvas.width, canvas.height))) ?? "");
    }
    return out;
  }, images);
  expect(values).toEqual(images.map((row) => row.want));
});

test("WebKit reads a fake camera frame", async ({ page }) => {
  const png = await barcodePng("Code128", "CZ00001");
  await page.goto("#/");
  const value = await page.evaluate(async (pngBase64) => {
    const { decodeVideoFrame } = await import("/src/lib/barcodeReader.ts");
    const img = new Image();
    img.src = `data:image/png;base64,${pngBase64}`;
    await img.decode();
    const video = document.createElement("video");
    Object.defineProperty(video, "readyState", { get: () => HTMLMediaElement.HAVE_ENOUGH_DATA });
    Object.defineProperty(video, "videoWidth", { get: () => img.width });
    Object.defineProperty(video, "videoHeight", { get: () => img.height });
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (source: CanvasImageSource, ...args: number[]) {
      if (source === video) return draw.call(this, img, 0, 0, img.width, img.height);
      return draw.call(this, source, ...(args as []));
    };
    return decodeVideoFrame(video);
  }, png);
  expect(value).toBe("CZ00001");
});

test("the barcode reader is not downloaded with the first page", async ({ page }) => {
  const urls: string[] = [];
  page.on("request", (request) => urls.push(request.url()));
  await mockSupabase(page);
  await page.goto("#/");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  expect(urls.some((url) => /zxing|barcodeReader/i.test(url))).toBe(false);
  await page.evaluate(() => import("/src/lib/barcodeReader.ts"));
  expect(urls.some((url) => /zxing|barcodeReader/i.test(url))).toBe(true);
});
