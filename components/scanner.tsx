"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { isValidIsbn } from "@/lib/isbn";

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * ISBN scanner. Uses the browser's BarcodeDetector where it exists (Chrome, Android) and a WebAssembly
 * build of ZXing everywhere else (Safari, Firefox). Frames are decoded on the device.
 */
export function Scanner() {
  const video = useRef<HTMLVideoElement>(null);
  const router = useRouter();
  const [state, setState] = useState<"idle" | "starting" | "scanning" | "found" | "error">("idle");
  const [msg, setMsg] = useState("");
  const [manual, setManual] = useState("");
  const stop = useRef<() => void>(() => {});

  useEffect(() => () => stop.current(), []);

  async function start() {
    stop.current();
    let running = true;
    let stream: MediaStream | undefined;
    stop.current = () => {
      running = false;
      stream?.getTracks().forEach((track) => track.stop());
    };
    setState("starting");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } }, audio: false });
      const v = video.current;
      if (!running || !v) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      v.srcObject = stream;
      await v.play();
      if (!running) return;
      const Native = (globalThis as unknown as { BarcodeDetector?: new (o: object) => Detector }).BarcodeDetector;
      const detector: Detector = Native
        ? new Native({ formats: ["ean_13"] })
        : await (async () => {
            const mod = await import("barcode-detector/ponyfill");
            // Serve the decoder from our own origin instead of the package's default CDN.
            mod.setZXingModuleOverrides({ locateFile: (path: string) => (path.endsWith(".wasm") ? "/vendor/zxing_reader.wasm" : path) });
            return new mod.BarcodeDetector({ formats: ["ean_13"] }) as unknown as Detector;
          })();
      if (!running) return;
      setState("scanning");
      const tick = async () => {
        if (!running) return;
        try {
          const codes = await detector.detect(v);
          if (!running) return;
          const isbn = codes.map((c) => c.rawValue).find(isValidIsbn);
          if (isbn) {
            stop.current();
            setState("found");
            setMsg(`Found ISBN ${isbn}. Looking it up…`);
            navigator.vibrate?.(40);
            router.push(`/search?q=${isbn}`);
            return;
          }
        } catch {}
        setTimeout(tick, 120);
      };
      tick();
    } catch (e) {
      if (!running) return;
      stop.current();
      setState("error");
      setMsg((e as Error).name === "NotAllowedError" ? "Camera permission was denied. Allow it in your browser settings, or type the ISBN below." : "No camera is available here. Type the ISBN below.");
    }
  }

  return (
    <div>
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border-2 border-line bg-ink">
        <video ref={video} playsInline muted className="size-full object-cover" aria-label="Camera preview" />
        {state === "scanning" && <div aria-hidden className="pointer-events-none absolute inset-x-[12%] top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-accent shadow-[0_0_0_1px_var(--surface)]" />}
        {(state === "idle" || state === "error") && (
          <div className="absolute inset-0 grid place-items-center p-6">
            <button onClick={start} className="pill-primary">Start camera</button>
          </div>
        )}
      </div>
      <p role="status" className="mt-3 min-h-6 text-sm text-ink-2">{state === "scanning" ? "Hold the barcode inside the frame, about a hand's width away." : msg}</p>
      <form
        className="mt-8 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          stop.current();
          router.push(`/search?q=${encodeURIComponent(manual)}`);
        }}
      >
        <label htmlFor="isbn" className="sr-only">ISBN</label>
        <input id="isbn" inputMode="numeric" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Or type the ISBN" className="field" required />
        <button className="pill-ink shrink-0">Look up</button>
      </form>
    </div>
  );
}
