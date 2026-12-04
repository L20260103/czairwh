import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { test } from "node:test";

import { prepareZXingModule as prepareReader } from "zxing-wasm/reader";
import { prepareZXingModule as prepareWriter, writeBarcode, type WriteInputBarcodeFormat } from "zxing-wasm/writer";

import { decodeBarcodeBytes } from "./barcodeReader.ts";

function wasmBinary(spec: string): ArrayBuffer {
  const bytes = readFileSync(createRequire(import.meta.url).resolve(spec));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

async function png(format: WriteInputBarcodeFormat, text: string): Promise<Uint8Array> {
  const written = await writeBarcode(text, { format, scale: 4, withQuietZones: true });
  assert.ok(written.image, written.error || `${format} did not draw`);
  return new Uint8Array(await written.image.arrayBuffer());
}

test("software reader decodes the warehouse formats from still images", async () => {
  await prepareReader({
    overrides: { wasmBinary: wasmBinary("zxing-wasm/reader/zxing_reader.wasm") },
    fireImmediately: true,
  });
  await prepareWriter({
    overrides: { wasmBinary: wasmBinary("zxing-wasm/writer/zxing_writer.wasm") },
    fireImmediately: true,
  });

  const expected: Array<[WriteInputBarcodeFormat, string, string]> = [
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

  for (const [format, text, want] of expected) {
    const started = Date.now();
    const value = await decodeBarcodeBytes(await png(format, text));
    console.log(`${format} ${Date.now() - started}ms ${value}`);
    assert.equal(value, want);
  }

  const again = await png("Code128", "CZ00001");
  const started = Date.now();
  assert.equal(await decodeBarcodeBytes(again), "CZ00001");
  const elapsed = Date.now() - started;
  console.log(`Code128 warmed ${elapsed}ms`);
  assert.ok(elapsed < 250, `warm read took ${elapsed}ms`);
});
