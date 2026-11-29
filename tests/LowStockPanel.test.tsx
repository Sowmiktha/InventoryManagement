import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import LowStockPanel from "../components/LowStockPanel";
import { LOW_STOCK_MUTE_KEY } from "../lib/lowStockSound";

type Forecast = {
  id: number;
  name: string;
  quantity: number;
  minimumStock: number;
  reorderPoint: number;
  maxStock: number;
  leadTimeDays: number;
  averageDailySales: number;
  daysOfCover: number | null;
  reorderQuantity: number;
  status: "LOW" | "WATCH" | "OK";
};

function forecast(
  id: number,
  status: "LOW" | "WATCH" | "OK",
  overrides: Partial<Forecast> = {}
): Forecast {
  return {
    id,
    name: `Product ${id}`,
    quantity: 5,
    minimumStock: 8,
    reorderPoint: 10,
    maxStock: 50,
    leadTimeDays: 7,
    averageDailySales: 1,
    daysOfCover: 5,
    reorderQuantity: 12,
    status,
    ...overrides,
  };
}

function alerts(forecasts: Forecast[]) {
  return {
    generatedAt: "2026-11-30T10:00:00.000Z",
    lowStockCount: forecasts.filter((item) => item.status === "LOW").length,
    watchCount: forecasts.filter((item) => item.status === "WATCH").length,
    forecasts,
  };
}

function paragraphContaining(text: string): HTMLElement {
  return screen.getByText(
    (content, element) =>
      element?.tagName === "P" && element.textContent?.includes(text) === true
  );
}

class FakeAudioParam {
  setValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
}

class FakeGainNode {
  gain = new FakeAudioParam();
  connect = vi.fn();
}

class FakeOscillatorNode {
  frequency = new FakeAudioParam();
  type = "sine";
  connect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
  onended: (() => void) | null = null;
}

const contexts: FakeAudioContext[] = [];

class FakeAudioContext {
  state = "running";
  currentTime = 0;
  destination = {};
  createGain = vi.fn(() => new FakeGainNode());
  createOscillator = vi.fn(() => new FakeOscillatorNode());
  resume = vi.fn(async () => {});
  close = vi.fn(async () => {});

  constructor() {
    contexts.push(this);
  }
}

beforeEach(() => {
  localStorage.clear();
  contexts.length = 0;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("LowStockPanel", () => {
  it("shows forecasts and retries after a failed load", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, json: async () => ({}) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () =>
          alerts([
            forecast(1, "LOW"),
            forecast(2, "WATCH", { reorderQuantity: 3 }),
          ]),
      });
    vi.stubGlobal("fetch", fetchMock);

    render(<LowStockPanel />);

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("Could not load")
    );

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      const summary = paragraphContaining("Updated");
      expect(summary.textContent).toContain("1 LOW");
      expect(summary.textContent).toContain("1 WATCH");
    });
    expect(screen.getByText("Product 1")).toBeDefined();
    expect(screen.getByText("Product 2")).toBeDefined();
    expect(screen.getByText("12")).toBeDefined();
    expect(screen.getAllByText("5.0 days").length).toBeGreaterThan(0);
  });

  it("plays a three-tone chime from the Web Audio API on demand", async () => {
    vi.stubGlobal("AudioContext", FakeAudioContext);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => alerts([]) })
    );

    render(<LowStockPanel />);
    await waitFor(() =>
      expect(screen.getByText("All stock levels are healthy.")).toBeDefined()
    );

    fireEvent.click(screen.getByRole("button", { name: "Play alert sound" }));

    await waitFor(() => expect(contexts).toHaveLength(1));
    expect(contexts[0].createOscillator).toHaveBeenCalledTimes(3);
  });

  it("only autoplays for newly LOW items and remembers mute preference", async () => {
    vi.stubGlobal("AudioContext", FakeAudioContext);

    const payloads = [
      alerts([]),
      alerts([forecast(1, "LOW")]),
      alerts([forecast(1, "LOW"), forecast(2, "LOW"), forecast(3, "WATCH")]),
    ];
    let call = 0;
    const fetchMock = vi.fn(async () => {
      const payload = payloads[Math.min(call, payloads.length - 1)];
      call += 1;
      return { ok: true, json: async () => payload };
    });
    vi.stubGlobal("fetch", fetchMock);

    const { rerender } = render(<LowStockPanel refreshToken={0} />);
    await waitFor(() =>
      expect(screen.getByText("All stock levels are healthy.")).toBeDefined()
    );
    expect(contexts).toHaveLength(0);

    rerender(<LowStockPanel refreshToken={1} />);
    await waitFor(() => expect(contexts).toHaveLength(1));
    expect(contexts[0].createOscillator).toHaveBeenCalledTimes(3);

    fireEvent.click(screen.getByRole("button", { name: "Mute alerts" }));
    expect(localStorage.getItem(LOW_STOCK_MUTE_KEY)).toBe("true");

    rerender(<LowStockPanel refreshToken={2} />);
    await waitFor(() => {
      const summary = paragraphContaining("Updated");
      expect(summary.textContent).toContain("2 LOW");
      expect(summary.textContent).toContain("1 WATCH");
    });
    expect(contexts).toHaveLength(1);
  });
});
