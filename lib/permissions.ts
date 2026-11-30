export type Role = "STAFF" | "SUPERVISOR" | "ADMIN";

export type Permission =
  | "products:read"
  | "products:write"
  | "stock:write"
  | "sales:read"
  | "sales:write"
  | "reports:read"
  | "batches:read"
  | "batches:write"
  | "users:read"
  | "users:write"
  | "integrations:write"
  | "settings:write";

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  STAFF: [
    "products:read",
    "sales:read",
    "sales:write",
    "reports:read",
    "batches:read",
  ],
  SUPERVISOR: [
    "products:read",
    "products:write",
    "stock:write",
    "sales:read",
    "sales:write",
    "reports:read",
    "batches:read",
    "batches:write",
    "settings:write",
  ],
  ADMIN: [
    "products:read",
    "products:write",
    "stock:write",
    "sales:read",
    "sales:write",
    "reports:read",
    "batches:read",
    "batches:write",
    "users:read",
    "users:write",
    "integrations:write",
    "settings:write",
  ],
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
