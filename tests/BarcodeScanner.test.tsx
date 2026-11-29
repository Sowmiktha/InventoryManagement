import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import BarcodeScanner from "../components/BarcodeScanner";

const mocks = vi.hoisted(() => ({
  stop: vi.fn(),
  decodeFromConstraints: vi.fn(),
  readers: [] as unknown[],
}));

vi.mock("@zxing/browser", () => ({
  BarcodeFormat: {
    EAN_13: "ean_13",
    EAN_8: "ean_8",
    UPC_A: "upc_a",
    UPC_E: "upc_e",
    CODE_128: "code_128",
    CODE_39: "code_39",
    ITF: "itf",
    QR_CODE: "qr_code",
  },
  BrowserMultiFormatReader: class {
    possibleFormats: string[] = [];

    constructor() {
      mocks.readers.push(this);
    }

    decodeFromConstraints = mocks.decodeFromConstraints;
  },
}));

const originalMediaDevices = Object.getOwnPropertyDescriptor(
  navigator,
  "mediaDevices"
);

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

function mockCameraSupport() {
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: vi.fn(async () => ({
        getTracks: () => [{ stop: vi.fn() }],
      })),
    },
  });
}

beforeEach(() => {
  mocks.stop.mockReset();
  mocks.decodeFromConstraints.mockReset();
  mocks.readers.length = 0;
});

afterEach(() => {
  cleanup();
  restore(navigator, "mediaDevices", originalMediaDevices);
});

describe("BarcodeScanner", () => {
  it("explains when camera scanning is unavailable", () => {
    Reflect.deleteProperty(navigator, "mediaDevices");

    render(<BarcodeScanner onDetected={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Scan with camera" }));

    expect(screen.getByRole("alert").textContent).toMatch(
      /Camera scanning is not supported in this browser/i
    );
    expect(mocks.decodeFromConstraints).not.toHaveBeenCalled();
  });

  it("starts the camera and reports a detected barcode once", async () => {
    mockCameraSupport();
    mocks.decodeFromConstraints.mockImplementation(
      async (_constraints, _video, callback) => {
        await Promise.resolve();
        callback(
          { getText: () => " SCAN-123 " },
          undefined,
          { stop: mocks.stop }
        );
        return { stop: mocks.stop };
      }
    );
    const onDetected = vi.fn();

    render(<BarcodeScanner onDetected={onDetected} />);
    fireEvent.click(screen.getByRole("button", { name: "Scan with camera" }));

    await waitFor(() => expect(onDetected).toHaveBeenCalledWith("SCAN-123"));
    expect(mocks.decodeFromConstraints).toHaveBeenCalledWith(
      {
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      },
      expect.anything(),
      expect.any(Function)
    );
    expect(mocks.stop).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "Scan with camera" })
    ).toBeDefined();
  });

  it("stops the camera and releases the stream when Stop camera is clicked", async () => {
    mockCameraSupport();
    mocks.decodeFromConstraints.mockImplementation(
      async () => ({ stop: mocks.stop })
    );

    render(<BarcodeScanner onDetected={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Scan with camera" }));

    await waitFor(() =>
      expect(
        screen.getByText(/Point the camera at a barcode/i)
      ).toBeDefined()
    );

    fireEvent.click(screen.getByRole("button", { name: "Stop camera" }));

    expect(mocks.stop).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "Scan with camera" })
    ).toBeDefined();
  });

  it("explains when camera permission is denied", async () => {
    mockCameraSupport();
    mocks.decodeFromConstraints.mockRejectedValue(
      new DOMException("Permission denied", "NotAllowedError")
    );

    render(<BarcodeScanner onDetected={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Scan with camera" }));

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(
        /Camera permission was denied/i
      )
    );
    expect(
      screen.getByRole("button", { name: "Scan with camera" })
    ).toBeDefined();
  });
});
