import { readBarcodes, prepareZXingModule, type ReaderOptions, type ReadResult } from "zxing-wasm/reader";

/** Same families the camera already asks the browser to read, plus UPC. */
const FORMATS = ["QRCode", "Code128", "Code39", "EAN13", "EAN8", "UPCA", "UPCE", "DataMatrix", "PDF417"] as const;

const OPTIONS: ReaderOptions = {
  formats: [...FORMATS],
  maxNumberOfSymbols: 1,
  tryHarder: true,
  tryRotate: true,
  tryInvert: true,
};

let started = false;

function textOf(rows: ReadResult[]): string | null {
  const row = rows.find((item) => item.isValid !== false && item.text.trim());
  if (!row) return null;
  const text = row.text.trim();
  // A UPC-A symbol is an EAN-13 with a leading zero. Keep the 12 digits printed on the label.
  if (row.format === "EAN13" && text.length === 13 && text.startsWith("0")) return text.slice(1);
  return text;
}

/**
 * Load the reader wasm on first use. The browser build points at the file Vite
 * emits. Node tests prepare the module themselves before calling decode.
 */
export async function useBundledWasm(): Promise<void> {
  if (started) return;
  if (typeof window === "undefined") {
    started = true;
    return;
  }
  const wasmUrl = (await import("zxing-wasm/reader/zxing_reader.wasm?url")).default;
  await prepareZXingModule({
    overrides: {
      locateFile: (file, prefix) => (file.endsWith(".wasm") ? wasmUrl : prefix + file),
    },
    fireImmediately: true,
  });
  started = true;
}

export async function decodeBarcodeBytes(bytes: Uint8Array): Promise<string | null> {
  await useBundledWasm();
  return textOf(await readBarcodes(bytes, OPTIONS));
}

export async function decodeBarcodeImage(image: ImageData): Promise<string | null> {
  await useBundledWasm();
  return textOf(await readBarcodes(image, OPTIONS));
}

let frame: HTMLCanvasElement | null = null;

/** Downscale a camera frame and read one code. Used only when the browser has no BarcodeDetector. */
export async function decodeVideoFrame(video: HTMLVideoElement): Promise<string | null> {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth === 0) return null;
  const longest = Math.max(video.videoWidth, video.videoHeight);
  const scale = Math.min(1, 960 / longest);
  const width = Math.max(1, Math.round(video.videoWidth * scale));
  const height = Math.max(1, Math.round(video.videoHeight * scale));
  frame ??= document.createElement("canvas");
  if (frame.width !== width) frame.width = width;
  if (frame.height !== height) frame.height = height;
  const ctx = frame.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, width, height);
  return decodeBarcodeImage(ctx.getImageData(0, 0, width, height));
}
