import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { useRouter } from "next/navigation";
import { useAuth } from "../components/AuthProvider";
import RequireAuth from "../components/RequireAuth";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));
vi.mock("../components/AuthProvider", () => ({ useAuth: vi.fn() }));

let replaceMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  replaceMock = vi.fn();
  vi.mocked(useRouter).mockReturnValue({
    replace: replaceMock,
    push: vi.fn(),
  } as unknown as ReturnType<typeof useRouter>);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("RequireAuth", () => {
  it("shows a loading state without redirecting while auth is loading", () => {
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      permissions: [],
      loading: true,
      refresh: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <RequireAuth>
        <p>Protected content</p>
      </RequireAuth>
    );

    expect(screen.getByText("Loading...")).toBeTruthy();
    expect(screen.queryByText("Protected content")).toBeNull();
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it("redirects signed-out visitors to login", () => {
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      permissions: [],
      loading: false,
      refresh: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <RequireAuth>
        <p>Protected content</p>
      </RequireAuth>
    );

    expect(replaceMock).toHaveBeenCalledWith("/login");
    expect(screen.queryByText("Protected content")).toBeNull();
  });

  it("redirects visitors who lack the required permission", () => {
    vi.mocked(useAuth).mockReturnValue({
      user: {
        id: 2,
        email: "staff@example.com",
        name: "Sam Staff",
        role: "STAFF",
      },
      permissions: ["products:read"],
      loading: false,
      refresh: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <RequireAuth permission="users:read">
        <p>Protected content</p>
      </RequireAuth>
    );

    expect(replaceMock).toHaveBeenCalledWith("/");
    expect(screen.queryByText("Protected content")).toBeNull();
  });

  it("renders children for an authorized user", () => {
    vi.mocked(useAuth).mockReturnValue({
      user: {
        id: 3,
        email: "admin@example.com",
        name: "Alex Admin",
        role: "ADMIN",
      },
      permissions: ["users:read"],
      loading: false,
      refresh: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <RequireAuth permission="users:read">
        <p>Protected content</p>
      </RequireAuth>
    );

    expect(screen.getByText("Protected content")).toBeTruthy();
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
