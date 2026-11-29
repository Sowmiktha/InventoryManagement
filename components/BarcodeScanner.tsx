"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type DetectedBarcode = { rawValue: string };

type BarcodeDetectorLike = {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
};

type BarcodeDetectorConstructor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorLike;

type ScannerWindow = Window & {
  BarcodeDetector?: BarcodeDetectorConstructor;
};

type ScannerNavigator = {
  mediaDevices?: {
    getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream>;
  };
};

type ScannerStatus = "idle" | "starting" | "scanning";

type Props = {
  onDetected: (barcode: string) => void;
  buttonLabel?: string;
};

const BARCODE_FORMATS = [
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "code_128",
  "code_39",
  "itf",
  "qr_code",
];

export default function BarcodeScanner({
  onDetected,
  buttonLabel = "Scan with camera",
}: Props) {
  const [status, setStatus] = useState<ScannerStatus>("idle");
  const [error, setError] = useState("");

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<BarcodeDetectorLike | null>(null);
  const frameRef = useRef<number | null>(null);
  const scanningRef = useRef(false);
  const mountedRef = useRef(true);
  const onDetectedRef = useRef(onDetected);
  const detectLoopRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      scanningRef.current = false;

      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }

      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  const stopScanner = useCallback((message = "") => {
    scanningRef.current = false;

    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    detectorRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    if (mountedRef.current) {
      setStatus("idle");
      setError(message);
    }
  }, []);

  useEffect(() => {
    detectLoopRef.current = async () => {
      const video = videoRef.current;
      const detector = detectorRef.current;

      if (!scanningRef.current || !video || !detector || !streamRef.current) {
        return;
      }

      try {
        if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          const barcodes = await detector.detect(video);
          const barcode = barcodes
            .map((item) => item.rawValue.trim())
            .find((value) => value.length > 0);

          if (barcode && scanningRef.current) {
            onDetectedRef.current(barcode);
            stopScanner();
            return;
          }
        }
      } catch {
        stopScanner("Camera scanning stopped unexpectedly. Try again.");
        return;
      }

      if (scanningRef.current) {
        frameRef.current = requestAnimationFrame(() => {
          void detectLoopRef.current();
        });
      }
    };
  }, [stopScanner]);

  async function startScanner() {
    setError("");
    const scannerWindow = window as ScannerWindow;
    const scannerNavigator = navigator as unknown as ScannerNavigator;

    if (!scannerNavigator.mediaDevices?.getUserMedia || !scannerWindow.BarcodeDetector) {
      setError(
        "Camera scanning is not supported in this browser. Type the barcode or use a keyboard barcode scanner instead."
      );
      return;
    }

    setStatus("starting");

    try {
      const stream = await scannerNavigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });
      const video = videoRef.current;

      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        throw new Error("Camera preview is unavailable");
      }

      streamRef.current = stream;
      video.srcObject = stream;
      await video.play();
      detectorRef.current = new scannerWindow.BarcodeDetector({
        formats: BARCODE_FORMATS,
      });
      scanningRef.current = true;
      setStatus("scanning");
      void detectLoopRef.current();
    } catch (startError) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setStatus("idle");

      const denied =
        startError instanceof DOMException && startError.name === "NotAllowedError";
      setError(
        denied
          ? "Camera permission was denied. Allow camera access or type the barcode manually."
          : "Could not start the camera. Type the barcode or use a keyboard scanner instead."
      );
    }
  }

  const scanning = status !== "idle";

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => (scanning ? stopScanner() : void startScanner())}
        disabled={status === "starting"}
        className="rounded-lg border border-indigo-200 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
      >
        {status === "starting"
          ? "Starting camera..."
          : scanning
            ? "Stop camera"
            : buttonLabel}
      </button>

      <video
        ref={videoRef}
        aria-label="Camera barcode preview"
        autoPlay
        playsInline
        muted
        className={`mt-2 w-full rounded-lg border bg-black ${scanning ? "" : "hidden"}`}
      />

      {status === "scanning" && (
        <p role="status" className="mt-1 text-xs text-slate-500">
          Point the camera at a barcode. Scanning stops automatically when one is found.
        </p>
      )}

      {!scanning && !error && (
        <p className="mt-1 text-xs text-slate-500">
          Needs a supported browser and camera permission. Keyboard scanners and manual entry always work.
        </p>
      )}

      {error && (
        <p role="alert" className="mt-1 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
