import { describe, expect, it } from "vitest";
import { BarcodeLineParser } from "../lib/serialBarcode";

describe("BarcodeLineParser", () => {
  it("parses LF and CRLF terminated scans from separate chunks", () => {
    const parser = new BarcodeLineParser();

    expect(parser.push("FIRST\r")).toEqual(["FIRST"]);
    expect(parser.push("\nSECOND\n")).toEqual(["SECOND"]);
    expect(parser.push("THIRD\n")).toEqual(["THIRD"]);
  });

  it("parses carriage-return-only terminators", () => {
    const parser = new BarcodeLineParser();

    expect(parser.push("AA\rBB\rCC\r")).toEqual(["AA", "BB", "CC"]);
  });

  it("removes scanner control characters and ignores empty scans", () => {
    const parser = new BarcodeLineParser();

    expect(parser.push("\u0002SCAN-1\u000D\n\n  \n")).toEqual(["SCAN-1"]);
  });

  it("flushes a trailing barcode when the device omits a terminator", () => {
    const parser = new BarcodeLineParser();

    expect(parser.push("DONE-9")).toEqual([]);
    expect(parser.flush()).toEqual(["DONE-9"]);
    expect(parser.flush()).toEqual([]);
  });

  it("can be reset after a partial scan", () => {
    const parser = new BarcodeLineParser();

    parser.push("PARTIAL");
    parser.reset();

    expect(parser.flush()).toEqual([]);
  });
});
