import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

/** Camera fallback for phones that do not have a PDA scan engine. */
export function ScanCapture({
  streamRequest,
  onCode,
  onClose,
}: {
  streamRequest: Promise<MediaStream> | null;
  onCode: (code: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState("");

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const view = video;
    view.playsInline = true;
    view.setAttribute("playsinline", "");
    view.setAttribute("webkit-playsinline", "");
    let stopped = false;
    let stream: MediaStream | null = null;
    let frame = 0;
    const Detector = (window as unknown as { BarcodeDetector?: new (options: { formats: string[] }) => { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector;
    const detector = Detector ? new Detector({ formats: ["qr_code", "code_128", "code_39", "ean_13", "ean_8", "data_matrix", "pdf417"] }) : null;

    async function run() {
      try {
        stream = streamRequest
          ? await streamRequest
          : await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" } } });
      } catch {
        if (!stopped) setError("Camera is not available. Type the code instead.");
        return;
      }
      if (stopped) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      view.srcObject = stream;
      await view.play();
      const tick = async () => {
        if (stopped || !detector) return;
        try {
          const codes = await detector.detect(view);
          const value = codes[0]?.rawValue?.trim();
          if (value) {
            onCode(value);
            return;
          }
        } catch {
          // The next frame retries.
        }
        frame = window.requestAnimationFrame(() => void tick());
      };
      if (detector) frame = window.requestAnimationFrame(() => void tick());
      else if (!stopped) setError("The camera is on. This phone cannot read the barcode itself. Type the code.");
    }
    void run();
    return () => {
      stopped = true;
      if (frame) window.cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [onCode, streamRequest]);

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-black pt-[env(safe-area-inset-top)] text-white" data-testid="camera-scan">
      <video ref={videoRef} className="min-h-0 flex-1 object-cover" autoPlay muted playsInline />
      <div className="grid gap-3 bg-black/80 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {error ? <p className="text-sm">{error}</p> : <p className="text-sm">Point the camera at the code.</p>}
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const code = manual.trim();
            if (code) onCode(code);
          }}
        >
          <input
            value={manual}
            onChange={(event) => setManual(event.target.value)}
            aria-label="Type a code"
            placeholder="Type a code"
            className="h-11 min-w-0 flex-1 rounded-xl bg-white px-3 text-base text-[#1c3144]"
          />
          <Button type="submit" className="h-11">Use</Button>
        </form>
        <Button type="button" variant="outline" className="h-11 bg-white text-[#1c3144]" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
