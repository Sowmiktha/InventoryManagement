"use client";

import { useEffect, useState, type FormEvent } from "react";
import RequireAuth from "@/components/RequireAuth";
import type { Role } from "@/lib/permissions";

type User = {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  lastLoginAt: string | null;
};

const ROLES: Role[] = ["STAFF", "SUPERVISOR", "ADMIN"];

async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const data = (await response.json()) as { error?: unknown };
    return typeof data.error === "string" && data.error ? data.error : fallback;
  } catch {
    return fallback;
  }
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

async function fetchUsers(): Promise<User[]> {
  const response = await fetch("/api/users", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(await readError(response, "Could not load users"));
  }
  return (await response.json()) as User[];
}

// This component is only mounted by RequireAuth after authorization succeeds,
// so its data fetching never runs for a signed-out or unauthorized visitor.
function UsersContent() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [newRole, setNewRole] = useState<Role>("STAFF");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createSuccess, setCreateSuccess] = useState("");

  const [busyIds, setBusyIds] = useState<Set<number>>(new Set());
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        setUsers(await fetchUsers());
        setListError("");
      } catch (error) {
        setListError(errorMessage(error, "Could not load users"));
      } finally {
        setLoading(false);
      }
    })();
  }, [reloadKey]);

  function retry() {
    setListError("");
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setCreateError("");
    setCreateSuccess("");

    try {
      const response = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          fullName: fullName.trim(),
          password,
          role: newRole,
        }),
      });

      if (!response.ok) {
        throw new Error(await readError(response, "Could not create user"));
      }

      setCreateSuccess(`Created account for ${fullName.trim()}.`);
      setEmail("");
      setFullName("");
      setPassword("");
      setNewRole("STAFF");
      setReloadKey((key) => key + 1);
    } catch (error) {
      setCreateError(errorMessage(error, "Could not create user"));
    } finally {
      setCreating(false);
    }
  }

  async function updateUser(
    id: number,
    patch: Partial<Pick<User, "role" | "isActive">>
  ) {
    if (busyIds.has(id)) return;

    setBusyIds((current) => new Set(current).add(id));
    setActionError("");
    setActionSuccess("");

    try {
      const response = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...patch }),
      });

      if (!response.ok) {
        throw new Error(await readError(response, "Could not update user"));
      }

      setUsers((current) =>
        current.map((item) => (item.id === id ? { ...item, ...patch } : item))
      );
      setActionSuccess("User updated.");
    } catch (error) {
      setActionError(errorMessage(error, "Could not update user"));
    } finally {
      setBusyIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <div>
        <h1 className="text-3xl font-bold">Users</h1>
        <p className="mt-2 text-slate-500">
          Manage staff accounts, roles and access to StockPilot.
        </p>
      </div>

      {actionError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {actionError}
        </p>
      )}
      {actionSuccess && (
        <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          {actionSuccess}
        </p>
      )}

      <section className="rounded-2xl border bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Add a user</h2>
        <p className="mt-1 text-sm text-slate-500">
          New accounts are active immediately. Share the temporary password
          securely.
        </p>

        {createError && (
          <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {createError}
          </p>
        )}
        {createSuccess && (
          <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
            {createSuccess}
          </p>
        )}

        <form className="mt-4 grid gap-4 md:grid-cols-2" onSubmit={createUser}>
          <label className="block text-sm font-medium text-slate-700">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 block w-full rounded-lg border p-3 outline-none focus:border-indigo-500"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Full name
            <input
              type="text"
              required
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              className="mt-1 block w-full rounded-lg border p-3 outline-none focus:border-indigo-500"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Temporary password
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 block w-full rounded-lg border p-3 outline-none focus:border-indigo-500"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Role
            <select
              value={newRole}
              onChange={(event) => setNewRole(event.target.value as Role)}
              className="mt-1 block w-full rounded-lg border bg-white p-3 outline-none focus:border-indigo-500"
            >
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={creating}
            className="rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 md:col-span-2"
          >
            {creating ? "Creating..." : "Create user"}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">User accounts</h2>
          {loading && (
            <p role="status" className="text-sm text-slate-500">
              Loading users...
            </p>
          )}
        </div>

        {listError && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {listError}
            </p>
            <button
              type="button"
              onClick={retry}
              className="rounded-lg border px-3 py-2 text-sm font-medium hover:bg-slate-50"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !listError && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="pb-3 pr-4">Name</th>
                  <th className="pb-3 pr-4">Email</th>
                  <th className="pb-3 pr-4">Role</th>
                  <th className="pb-3 pr-4">Status</th>
                  <th className="pb-3">Last login</th>
                </tr>
              </thead>
              <tbody>
                {users.map((item) => {
                  const busy = busyIds.has(item.id);
                  return (
                    <tr key={item.id} className="border-t align-middle">
                      <td className="py-3 pr-4 font-medium">{item.fullName}</td>
                      <td className="py-3 pr-4 text-slate-500">{item.email}</td>
                      <td className="py-3 pr-4">
                        <select
                          aria-label={`Role for ${item.email}`}
                          value={item.role}
                          disabled={busy}
                          onChange={(event) =>
                            void updateUser(item.id, {
                              role: event.target.value as Role,
                            })
                          }
                          className="rounded-lg border bg-white px-2 py-1 text-sm outline-none focus:border-indigo-500 disabled:opacity-50"
                        >
                          {ROLES.map((role) => (
                            <option key={role} value={role}>
                              {role}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          aria-label={`${item.isActive ? "Deactivate" : "Activate"} ${item.email}`}
                          disabled={busy}
                          onClick={() =>
                            void updateUser(item.id, { isActive: !item.isActive })
                          }
                          className={`rounded-full px-3 py-1 text-xs font-medium disabled:opacity-50 ${
                            item.isActive
                              ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          {busy ? "Saving..." : item.isActive ? "Active" : "Inactive"}
                        </button>
                      </td>
                      <td className="py-3 text-slate-500">
                        {item.lastLoginAt
                          ? new Date(item.lastLoginAt).toLocaleString()
                          : "Never"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {users.length === 0 && (
              <p className="py-6 text-center text-sm text-slate-500">
                No users found.
              </p>
            )}
          </div>
        )}
      </section>
    </main>
  );
}

export default function UsersPage() {
  return (
    <RequireAuth permission="users:read">
      <UsersContent />
    </RequireAuth>
  );
}
