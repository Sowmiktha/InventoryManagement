import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import PrintButton from "../components/PrintButton";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("PrintButton", () => {
  it("opens the browser print dialog when clicked", () => {
    const print = vi.fn();
    Object.defineProperty(window, "print", {
      value: print,
      writable: true,
    });

    render(<PrintButton />);
    fireEvent.click(screen.getByRole("button", { name: "Print receipt" }));

    expect(print).toHaveBeenCalledTimes(1);
  });
});
