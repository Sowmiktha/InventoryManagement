"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { BarcodeLineParser } from "@/lib/serialBarcode";

type SerialPortLike = {
  readable: ReadableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
};

type SerialLike = {
  requestPort(): Promise<SerialPortLike>;
};

type SerialNavigator = Navigator & { serial?: SerialLike };

type ScannerStatus = "idle" | "connecting" | "listening";

const BAUD_RATES = [9600, 19200, 38400, 57600, 115200];
const IDLE_FLUSH_MS = 150;

type Props = {
  onDetected: (barcode: string) => void;
  buttonLabel?: string;
};

export default function SerialBarcodeScanner({
  onDetected,
  buttonLabel = "Connect serial scanner",
}: Props) {
  const [status, setStatus] = useState<ScannerStatus>("idle");
  const [error, setError] = useState("");
  const [baudRate, setBaudRate] = useState(9600);
  const baudId = useId();

  const portRef = useRef<SerialPortLike | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const parserRef = useRef(new BarcodeLineParser());
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const onDetectedRef = useRef(onDetected);
  const readLoopRef = useRef<() => Promise<void>>(async () => {});
  const disconnectRef = useRef<() => void>(() => {});

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  const emitBarcodes = useCallback((barcodes: string[]) => {
    for (const barcode of barcodes) {
      if (barcode) onDetectedRef.current(barcode);
    }
  }, []);

  const clearIdleTimer = useCallback(() => {
    if (idleTimerRef.current !== null) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  }, []);

  const scheduleIdleFlush = useCallback(() => {
    clearIdleTimer();
    idleTimerRef.current = setTimeout(() => {
      idleTimerRef.current = null;
      emitBarcodes(parserRef.current.flush());
    }, IDLE_FLUSH_MS);
  }, [clearIdleTimer, emitBarcodes]);

  const stopScanner = useCallback(
    async (message = "") => {
      clearIdleTimer();

      const reader = readerRef.current;
      readerRef.current = null;
      if (reader) {
        try {
          await reader.cancel();
        } catch {
          // The stream may already be closed.
        }
        try {
          reader.releaseLock();
        } catch {
          // The lock may already be released after cancellation.
        }
      }

      const port = portRef.current;
      portRef.current = null;
      if (port) {
        port.removeEventListener?.("disconnect", disconnectRef.current);
        try {
          await port.close();
        } catch {
          // The port may already be closed by the device.
        }
      }

      parserRef.current.reset();
      disconnectRef.current = () => {};

      if (mountedRef.current) {
        setStatus("idle");
        setError(message);
      }
    },
    [clearIdleTimer]
  );

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      void stopScanner();
    };
  }, [stopScanner]);

  useEffect(() => {
    readLoopRef.current = async () => {
      const reader = readerRef.current;
      if (!reader) return;

      const decoder = new TextDecoder();
      let ended = false;

      try {
        while (reader === readerRef.current) {
          const { value, done } = await reader.read();
          if (done) {
            ended = true;
            break;
          }
          if (!value) continue;

          emitBarcodes(parserRef.current.push(decoder.decode(value, { stream: true })));
          scheduleIdleFlush();
        }
      } catch (readError) {
        if (reader === readerRef.current) {
          await stopScanner(
            readError instanceof DOMException && readError.name === "NotFoundError"
              ? "Serial scanner disconnected."
              : "Serial scanning stopped unexpectedly. Reconnect the scanner to try again."
          );
        }
      }

      if (ended && reader === readerRef.current) {
        await stopScanner("Serial scanner disconnected.");
      }
    };
  }, [emitBarcodes, scheduleIdleFlush, stopScanner]);

  async function startScanner() {
    setError("");

    const serialNavigator = navigator as SerialNavigator;
    if (!serialNavigator.serial?.requestPort) {
      setError(
        "Serial scanning is not supported in this browser. Use Chrome or Edge on HTTPS/localhost, or type the barcode manually."
      );
      return;
    }

    setStatus("connecting");

    try {
      const port = await serialNavigator.serial.requestPort();
      portRef.current = port;
      await port.open({ baudRate });

      if (!port.readable) {
        throw new Error("The selected device has no readable serial stream");
      }

      disconnectRef.current = () => {
        void stopScanner("Serial scanner disconnected.");
      };
      port.addEventListener?.("disconnect", disconnectRef.current);

      readerRef.current = await port.readable.getReader();
      parserRef.current.reset();

      if (!mountedRef.current) {
        await stopScanner();
        return;
      }

      setStatus("listening");
      void readLoopRef.current();
    } catch (startError) {
      await stopScanner();

      if (!mountedRef.current) return;

      setError(
        startError instanceof DOMException && startError.name === "NotFoundError"
          ? "No serial port was selected. You can type the barcode or use the keyboard scanner instead."
          : "Could not connect to the serial scanner. Check the cable, baud rate and browser permission, then try again."
      );
    }
  }

  const active = status !== "idle";

  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => (active ? void stopScanner() : void startScanner())}
          disabled={status === "connecting"}
          className="rounded-lg border border-indigo-200 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
        >
          {status === "connecting"
            ? "Connecting..."
            : active
              ? "Disconnect serial scanner"
              : buttonLabel}
        </button>

        <label className="text-xs text-slate-500" htmlFor={baudId}>
          Baud
          <select
            id={baudId}
            aria-label="Serial baud rate"
            value={baudRate}
            onChange={(event) => setBaudRate(Number(event.target.value))}
            disabled={active}
            className="ml-1 rounded border bg-white px-1.5 py-1 text-xs disabled:opacity-50"
          >
            {BAUD_RATES.map((rate) => (
              <option key={rate} value={rate}>
                {rate}
              </option>
            ))}
          </select>
        </label>
      </div>

      {status === "listening" && (
        <p role="status" className="mt-1 text-xs text-slate-500">
          Serial scanner connected. Scans stay active, so scan the same barcode again to add another item.
        </p>
      )}

      {!active && !error && (
        <p className="mt-1 text-xs text-slate-500">
          USB/RS-232 barcode scanners that appear as a serial port can be read directly in Chrome or Edge. Keyboard scanners and manual entry still work everywhere.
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
