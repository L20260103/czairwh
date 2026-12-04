import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

type Detector = {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
};

const NATIVE_FORMATS = ["qr_code", "code_128", "code_39", "ean_13", "ean_8", "upc_a", "upc_e", "data_matrix", "pdf417"];

function nativeDetector(): Detector | null {
  const DetectorCtor = (window as unknown as { BarcodeDetector?: new (options: { formats: string[] }) => Detector }).BarcodeDetector;
  return DetectorCtor ? new DetectorCtor({ formats: NATIVE_FORMATS }) : null;
}

function supportsTorch(track: MediaStreamTrack): boolean {
  const caps = track.getCapabilities?.() as { torch?: boolean } | undefined;
  return Boolean(caps?.torch);
}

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
  const onCodeRef = useRef(onCode);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  onCodeRef.current = onCode;
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("Point the camera at the code.");
  const [manual, setManual] = useState("");
  const [torch, setTorch] = useState<boolean | null>(null);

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
    let timer = 0;
    const detector = nativeDetector();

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
      try {
        view.srcObject = stream;
        await view.play();
      } catch {
        if (!stopped) setError("Camera is not available. Type the code instead.");
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      if (stopped) return;

      if (detector) {
        const tick = async () => {
          if (stopped) return;
          try {
            const codes = await detector.detect(view);
            const value = codes[0]?.rawValue?.trim();
            if (value) {
              onCodeRef.current(value);
              return;
            }
          } catch {
            // The next frame retries.
          }
          frame = window.requestAnimationFrame(() => void tick());
        };
        frame = window.requestAnimationFrame(() => void tick());
        return;
      }

      const track = stream.getVideoTracks()[0] ?? null;
      trackRef.current = track;
      if (track && supportsTorch(track)) setTorch(false);
      setStatus("Opening the reader…");
      let decodeFrame: (source: HTMLVideoElement) => Promise<string | null>;
      try {
        ({ decodeVideoFrame: decodeFrame } = await import("@/lib/barcodeReader"));
      } catch {
        if (!stopped) setError("The camera is on. The reader did not start. Type the code.");
        return;
      }
      if (stopped) return;
      setStatus("Point the camera at the code.");
      const loop = async () => {
        if (stopped) return;
        try {
          const value = await decodeFrame(view);
          if (value) {
            onCodeRef.current(value);
            return;
          }
        } catch {
          // The next frame retries.
        }
        timer = window.setTimeout(() => void loop(), 90);
      };
      void loop();
    }
    void run();
    return () => {
      stopped = true;
      if (frame) window.cancelAnimationFrame(frame);
      if (timer) window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [streamRequest]);

  async function toggleTorch() {
    const track = trackRef.current;
    if (!track || torch === null) return;
    const next = !torch;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorch(next);
    } catch {
      setTorch(null);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-black pt-[env(safe-area-inset-top)] text-white" data-testid="camera-scan">
      <video ref={videoRef} className="min-h-0 flex-1 object-cover" autoPlay muted playsInline />
      <div className="grid gap-3 bg-black/80 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <p className="text-sm" data-testid="camera-status">{error ?? status}</p>
        {torch === null ? null : (
          <Button
            type="button"
            variant="outline"
            className="h-11 bg-white text-[#1c3144]"
            aria-pressed={torch}
            data-testid="torch-toggle"
            onClick={() => void toggleTorch()}
          >
            {torch ? "Light on" : "Light"}
          </Button>
        )}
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
