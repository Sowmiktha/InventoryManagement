import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { AuthProvider, useAuth, useCan } from "../components/AuthProvider";
import type { Permission } from "../lib/permissions";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AuthProvider", () => {
  it("loads the session and exposes user, permissions and useCan", async () => {
    const user = {
      id: 7,
      email: "olivia@example.com",
      name: "Olivia Operator",
      role: "SUPERVISOR" as const,
    };
    const permissions: Permission[] = ["products:read", "sales:write"];
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ user, permissions }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(
      () => ({ auth: useAuth(), can: useCan() }),
      { wrapper: AuthProvider }
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/api/auth/me", {
        cache: "no-store",
      });
    });
    await waitFor(() => {
      expect(result.current.auth.user).toEqual(user);
    });

    expect(result.current.auth.loading).toBe(false);
    expect(result.current.auth.permissions).toEqual(permissions);
    expect(result.current.can("sales:write")).toBe(true);
    expect(result.current.can("users:read")).toBe(false);
  });

  it("treats a 401 session response as signed out", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ user: null, permissions: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/api/auth/me", {
        cache: "no-store",
      });
    });
    await waitFor(() => {
      expect(result.current.user).toBeNull();
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.permissions).toEqual([]);
  });

  it("clears the local session on logout", async () => {
    const user = {
      id: 9,
      email: "nina@example.com",
      name: "Nina Admin",
      role: "ADMIN" as const,
    };
    const fetchMock = vi.fn(async (input: string) => {
      if (input === "/api/auth/me") {
        return { ok: true, json: async () => ({ user, permissions: [] }) };
      }
      return { ok: true };
    });
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });

    await waitFor(() => {
      expect(result.current.user).toEqual(user);
    });
    await act(async () => {
      await result.current.logout();
    });

    expect(fetchMock).toHaveBeenCalledWith("/api/auth/logout", {
      method: "POST",
    });
    expect(result.current.user).toBeNull();
    expect(result.current.permissions).toEqual([]);
  });
});
