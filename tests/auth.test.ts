import { describe, expect, it } from "vitest";
import {
  can,
  createSessionToken,
  hashPassword,
  readSessionToken,
  verifyPassword,
} from "../lib/auth";

describe("password hashing", () => {
  it("verifies the correct password and rejects changes", () => {
    const stored = hashPassword("StockPilot@2026!");

    expect(verifyPassword("StockPilot@2026!", stored)).toBe(true);
    expect(verifyPassword("wrong-password", stored)).toBe(false);
    expect(stored).not.toContain("StockPilot@2026!");
  });
});

describe("session tokens", () => {
  it("round-trips a signed session", () => {
    const token = createSessionToken({
      id: 7,
      email: "staff@stockpilot.local",
      name: "Store Staff",
      role: "STAFF",
    });

    expect(readSessionToken(token)).toEqual({
      id: 7,
      email: "staff@stockpilot.local",
      name: "Store Staff",
      role: "STAFF",
    });
  });

  it("rejects tampered tokens", () => {
    const token = createSessionToken({
      id: 7,
      email: "staff@stockpilot.local",
      name: "Store Staff",
      role: "STAFF",
    });
    const [payload, signature] = token.split(".");
    const tampered = `${payload}.${signature.slice(0, -1)}x`;

    expect(readSessionToken(tampered)).toBeNull();
  });
});

describe("role permissions", () => {
  it("gives staff sales, reports and read-only catalog access", () => {
    expect(can("STAFF", "sales:write")).toBe(true);
    expect(can("STAFF", "products:read")).toBe(true);
    expect(can("STAFF", "reports:read")).toBe(true);
    expect(can("STAFF", "products:write")).toBe(false);
    expect(can("STAFF", "users:read")).toBe(false);
  });

  it("gives supervisors operational access but not user management", () => {
    expect(can("SUPERVISOR", "stock:write")).toBe(true);
    expect(can("SUPERVISOR", "reports:read")).toBe(true);
    expect(can("SUPERVISOR", "users:write")).toBe(false);
  });

  it("gives admins full access", () => {
    expect(can("ADMIN", "users:write")).toBe(true);
    expect(can("ADMIN", "integrations:write")).toBe(true);
  });
});
