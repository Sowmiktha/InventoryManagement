import crypto from "node:crypto";
import { can, type Permission, type Role } from "@/lib/permissions";

export const SESSION_COOKIE = "stockpilot_session";

export type { Permission, Role } from "@/lib/permissions";
export { can };

export type SessionUser = {
  id: number;
  email: string;
  name: string;
  role: Role;
};

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

function authSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret) return secret;

  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET must be set in production");
  }

  return "stockpilot-local-dev-secret";
}

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function decodeBase64Url(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(payload: string): string {
  return crypto
    .createHmac("sha256", authSecret())
    .update(payload)
    .digest("base64url");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  return `${salt.toString("hex")}:${derived.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;

  try {
    const expected = Buffer.from(hashHex, "hex");
    const actual = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function createSessionToken(user: SessionUser): string {
  const payload = encodeBase64Url(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
    })
  );
  return `${payload}.${sign(payload)}`;
}

export function readSessionToken(token: string | undefined): SessionUser | null {
  if (!token) return null;

  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;

  const expected = sign(payload);
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    actualBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const decoded = JSON.parse(decodeBase64Url(payload)) as {
      sub?: unknown;
      email?: unknown;
      name?: unknown;
      role?: unknown;
      exp?: unknown;
    };

    if (
      typeof decoded.sub !== "number" ||
      typeof decoded.email !== "string" ||
      typeof decoded.name !== "string" ||
      (decoded.role !== "STAFF" &&
        decoded.role !== "SUPERVISOR" &&
        decoded.role !== "ADMIN") ||
      typeof decoded.exp !== "number" ||
      decoded.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return {
      id: decoded.sub,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role,
    };
  } catch {
    return null;
  }
}

function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) return undefined;

  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

export function getSessionUser(request: Request): SessionUser | null {
  return readSessionToken(readCookie(request, SESSION_COOKIE));
}

export function authorize(request: Request, permission: Permission): SessionUser {
  const user = getSessionUser(request);
  if (!user) throw new AuthError("Please sign in to continue", 401);
  if (!can(user.role, permission)) {
    throw new AuthError("You do not have permission for this action", 403);
  }
  return user;
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_MAX_AGE_SECONDS,
};
