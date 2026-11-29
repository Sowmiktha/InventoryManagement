import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import BarcodeScanner from "../components/BarcodeScanner";

const originalPlay = Object.getOwnPropertyDescriptor(
  HTMLMediaElement.prototype,
  "play"
);
const originalReadyState = Object.getOwnPropertyDescriptor(
  HTMLMediaElement.prototype,
  "readyState"
);
const originalMediaDevices = Object.getOwnPropertyDescriptor(
  navigator,
  "mediaDevices"
);
const originalDetector = Object.getOwnPropertyDescriptor(
  window,
  "BarcodeDetector"
);
const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;

function restore(
  target: object,
  key: string,
  descriptor: PropertyDescriptor | undefined
) {
  if (descriptor) {
    Object.defineProperty(target, key, descriptor);
  } else {
    Reflect.deleteProperty(target, key);
  }
}

function mockCamera(barcodes: { rawValue: string }[]) {
  const stop = vi.fn();
  const getUserMedia = vi.fn(async () => ({
    getTracks: () => [{ stop }],
  }));

  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
  Object.defineProperty(window, "BarcodeDetector", {
    configurable: true,
    value: class {
      detect = vi.fn(async () => barcodes);
    },
  });
  Object.defineProperty(HTMLMediaElement.prototype, "play", {
    configurable: true,
    value: vi.fn(async () => {}),
  });
  Object.defineProperty(HTMLMediaElement.prototype, "readyState", {
    configurable: true,
    value: 2,
  });

  return { stop, getUserMedia };
}

afterEach(() => {
  cleanup();
  restore(HTMLMediaElement.prototype, "play", originalPlay);
  restore(HTMLMediaElement.prototype, "readyState", originalReadyState);
  restore(navigator, "mediaDevices", originalMediaDevices);
  restore(window, "BarcodeDetector", originalDetector);
  globalThis.requestAnimationFrame = originalRequestAnimationFrame;
  globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
});

describe("BarcodeScanner", () => {
  it("explains when camera scanning is unavailable", () => {
    Reflect.deleteProperty(navigator, "mediaDevices");
    Reflect.deleteProperty(window, "BarcodeDetector");

    render(<BarcodeScanner onDetected={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Scan with camera" }));

    expect(
      screen.getByRole("alert").textContent
    ).toMatch(/Camera scanning is not supported in this browser/i);
  });

  it("starts the camera and reports a detected barcode once", async () => {
    const { stop, getUserMedia } = mockCamera([{ rawValue: " SCAN-123 " }]);
    const onDetected = vi.fn();

    render(<BarcodeScanner onDetected={onDetected} />);
    fireEvent.click(screen.getByRole("button", { name: "Scan with camera" }));

    await waitFor(() => expect(onDetected).toHaveBeenCalledWith("SCAN-123"));
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: { facingMode: { ideal: "environment" } },
    });
    expect(stop).toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Scan with camera" })
    ).toBeDefined();
  });

  it("stops the camera and releases tracks when Stop camera is clicked", async () => {
    const { stop } = mockCamera([]);
    const frame = vi.fn(() => 1);
    globalThis.requestAnimationFrame = frame as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = vi.fn() as typeof cancelAnimationFrame;

    render(<BarcodeScanner onDetected={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Scan with camera" }));

    await waitFor(() =>
      expect(
        screen.getByText(/Point the camera at a barcode/i)
      ).toBeDefined()
    );

    fireEvent.click(screen.getByRole("button", { name: "Stop camera" }));

    expect(stop).toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Scan with camera" })
    ).toBeDefined();
  });
});
