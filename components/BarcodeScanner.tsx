"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  BrowserMultiFormatReader,
  IScannerControls,
} from "@zxing/browser";

type ScannerStatus = "idle" | "starting" | "scanning";

type Props = {
  onDetected: (barcode: string) => void;
  buttonLabel?: string;
};

const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: { facingMode: { ideal: "environment" } },
};

export default function BarcodeScanner({
  onDetected,
  buttonLabel = "Scan with camera",
}: Props) {
  const [status, setStatus] = useState<ScannerStatus>("idle");
  const [error, setError] = useState("");

  const videoRef = useRef<HTMLVideoElement>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const scanningRef = useRef(false);
  const mountedRef = useRef(true);
  const onDetectedRef = useRef(onDetected);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      scanningRef.current = false;
      controlsRef.current?.stop();
      controlsRef.current = null;
      readerRef.current = null;
    };
  }, []);

  const stopScanner = useCallback(
    (message = "", activeControls?: IScannerControls) => {
      scanningRef.current = false;

      const controls = activeControls ?? controlsRef.current;
      controlsRef.current = null;
      readerRef.current = null;

      if (controls) {
        try {
          controls.stop();
        } catch {
          // The stream may already have been released by the decoder.
        }
      }

      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }

      if (mountedRef.current) {
        setStatus("idle");
        setError(message);
      }
    },
    []
  );

  async function startScanner() {
    setError("");

    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        "Camera scanning is not supported in this browser. Type the barcode or use a keyboard scanner instead."
      );
      return;
    }

    setStatus("starting");
    scanningRef.current = true;

    try {
      const { BarcodeFormat, BrowserMultiFormatReader } = await import(
        "@zxing/browser"
      );
      const reader = new BrowserMultiFormatReader();
      reader.possibleFormats = [
        BarcodeFormat.EAN_13,
        BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A,
        BarcodeFormat.UPC_E,
        BarcodeFormat.CODE_128,
        BarcodeFormat.CODE_39,
        BarcodeFormat.ITF,
        BarcodeFormat.QR_CODE,
      ];
      readerRef.current = reader;

      const controls = await reader.decodeFromConstraints(
        CAMERA_CONSTRAINTS,
        videoRef.current ?? undefined,
        (result, _error, activeControls) => {
          if (!mountedRef.current || !scanningRef.current) return;

          const barcode = result?.getText().trim();
          if (!barcode) return;

          onDetectedRef.current(barcode);
          stopScanner("", activeControls);
        }
      );

      if (!mountedRef.current) {
        controls.stop();
        return;
      }

      if (!scanningRef.current) {
        // A barcode was detected before the controls were assigned.
        return;
      }

      controlsRef.current = controls;
      setStatus("scanning");
    } catch (startError) {
      controlsRef.current?.stop();
      controlsRef.current = null;
      readerRef.current = null;
      scanningRef.current = false;

      if (!mountedRef.current) return;

      setStatus("idle");
      const denied =
        startError instanceof DOMException &&
        startError.name === "NotAllowedError";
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
          Camera scanning works in modern browsers with camera permission. Keyboard scanners and manual entry always work.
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
