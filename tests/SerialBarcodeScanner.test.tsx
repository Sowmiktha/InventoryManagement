import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import SerialBarcodeScanner from "../components/SerialBarcodeScanner";

const originalSerial = Object.getOwnPropertyDescriptor(navigator, "serial");

afterEach(() => {
  cleanup();
  if (originalSerial) {
    Object.defineProperty(navigator, "serial", originalSerial);
  } else {
    Reflect.deleteProperty(navigator, "serial");
  }
});

function mockSerial(chunks: string[]) {
  const encoder = new TextEncoder();
  const cancel = vi.fn(async () => {});
  const releaseLock = vi.fn();
  let index = 0;

  const read = vi.fn(() => {
    if (index < chunks.length) {
      return Promise.resolve({
        done: false,
        value: encoder.encode(chunks[index++]),
      });
    }
    return new Promise<{ done: boolean; value?: Uint8Array }>(() => {});
  });

  const reader = { read, cancel, releaseLock };
  const port = {
    readable: { getReader: vi.fn(() => reader) },
    open: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  const requestPort = vi.fn(async () => port);

  Object.defineProperty(navigator, "serial", {
    configurable: true,
    value: { requestPort },
  });

  return { port, requestPort, cancel, releaseLock };
}

describe("SerialBarcodeScanner", () => {
  it("explains when Web Serial is unavailable", () => {
    Reflect.deleteProperty(navigator, "serial");

    render(<SerialBarcodeScanner onDetected={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Connect serial scanner" }));

    expect(screen.getByRole("alert").textContent).toMatch(
      /Serial scanning is not supported/i
    );
  });

  it("opens the selected port at the chosen baud rate and reports scans", async () => {
    const { port, requestPort } = mockSerial(["SER-123\r\n"]);
    const onDetected = vi.fn();

    render(<SerialBarcodeScanner onDetected={onDetected} />);
    fireEvent.change(screen.getByLabelText("Serial baud rate"), {
      target: { value: "115200" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Connect serial scanner" }));

    await waitFor(() => expect(onDetected).toHaveBeenCalledWith("SER-123"));
    expect(requestPort).toHaveBeenCalledTimes(1);
    expect(port.open).toHaveBeenCalledWith({ baudRate: 115200 });
    expect(
      screen.getByRole("button", { name: "Disconnect serial scanner" })
    ).toBeDefined();
  });

  it("keeps the port open for multiple scans", async () => {
    mockSerial(["ONE\n", "TWO\n"]);
    const onDetected = vi.fn();

    render(<SerialBarcodeScanner onDetected={onDetected} />);
    fireEvent.click(screen.getByRole("button", { name: "Connect serial scanner" }));

    await waitFor(() =>
      expect(onDetected).toHaveBeenCalledTimes(2)
    );
    expect(onDetected).toHaveBeenNthCalledWith(1, "ONE");
    expect(onDetected).toHaveBeenNthCalledWith(2, "TWO");
  });

  it("closes the port and releases the reader when disconnected", async () => {
    const { port, cancel, releaseLock } = mockSerial([]);

    render(<SerialBarcodeScanner onDetected={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Connect serial scanner" }));

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Disconnect serial scanner" })
      ).toBeDefined()
    );

    fireEvent.click(screen.getByRole("button", { name: "Disconnect serial scanner" }));

    await waitFor(() => expect(port.close).toHaveBeenCalled());
    expect(cancel).toHaveBeenCalled();
    expect(releaseLock).toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Connect serial scanner" })
    ).toBeDefined();
  });
});
