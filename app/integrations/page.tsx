"use client";

import { useEffect, useState, type FormEvent } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import RequireAuth from "@/components/RequireAuth";

const KINDS = [
  "STOREFRONT",
  "MARKETPLACE",
  "POS",
  "COURIER",
  "ACCOUNTING",
] as const;
const STATUSES = ["CONFIGURED", "ACTIVE", "PAUSED", "ERROR"] as const;

type IntegrationKind = (typeof KINDS)[number];
type IntegrationStatus = (typeof STATUSES)[number];

type Integration = {
  id: number;
  name: string;
  kind: IntegrationKind;
  webhookUrl: string | null;
  apiKeyHint: string | null;
  enabled: boolean;
  status: IntegrationStatus;
  lastSyncAt: string | null;
};

type Draft = {
  webhookUrl: string;
  apiKeyHint: string;
  enabled: boolean;
  status: IntegrationStatus;
};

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

async function fetchIntegrations(): Promise<Integration[]> {
  const response = await fetch("/api/integrations", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(await readError(response, "Could not load integrations"));
  }
  return (await response.json()) as Integration[];
}

function draftFor(integration: Integration, drafts: Record<number, Draft>): Draft {
  return (
    drafts[integration.id] ?? {
      webhookUrl: integration.webhookUrl ?? "",
      apiKeyHint: integration.apiKeyHint ?? "",
      enabled: integration.enabled,
      status: integration.status,
    }
  );
}

// Mounted only after RequireAuth confirms the integrations permission, so no
// integration request is made while auth is loading or for a denied visitor.
function IntegrationsContent() {
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [name, setName] = useState("");
  const [kind, setKind] = useState<IntegrationKind>("STOREFRONT");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [apiKeyHint, setApiKeyHint] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createSuccess, setCreateSuccess] = useState("");

  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<Integration | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        setIntegrations(await fetchIntegrations());
        setListError("");
      } catch (error) {
        setListError(errorMessage(error, "Could not load integrations"));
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

  async function createIntegration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setCreateError("");
    setCreateSuccess("");

    try {
      const response = await fetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          kind,
          webhookUrl: webhookUrl.trim(),
          apiKeyHint: apiKeyHint.trim(),
          enabled,
        }),
      });

      if (!response.ok) {
        throw new Error(await readError(response, "Could not create integration"));
      }

      setCreateSuccess(`Added ${name.trim()}.`);
      setName("");
      setKind("STOREFRONT");
      setWebhookUrl("");
      setApiKeyHint("");
      setEnabled(false);
      setReloadKey((key) => key + 1);
    } catch (error) {
      setCreateError(errorMessage(error, "Could not create integration"));
    } finally {
      setCreating(false);
    }
  }

  function updateDraft(integration: Integration, patch: Partial<Draft>) {
    setDrafts((current) => ({
      ...current,
      [integration.id]: { ...draftFor(integration, current), ...patch },
    }));
  }

  async function saveIntegration(integration: Integration) {
    const draft = draftFor(integration, drafts);
    setSavingId(integration.id);
    setActionError("");
    setActionSuccess("");

    try {
      const response = await fetch("/api/integrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: integration.id,
          webhookUrl: draft.webhookUrl.trim(),
          apiKeyHint: draft.apiKeyHint.trim(),
          enabled: draft.enabled,
          status: draft.status,
        }),
      });

      if (!response.ok) {
        throw new Error(await readError(response, "Could not update integration"));
      }

      setIntegrations((current) =>
        current.map((item) =>
          item.id === integration.id
            ? {
                ...item,
                webhookUrl: draft.webhookUrl.trim() || null,
                apiKeyHint: draft.apiKeyHint.trim() || null,
                enabled: draft.enabled,
                status: draft.status,
              }
            : item
        )
      );
      setDrafts((current) => {
        const next = { ...current };
        delete next[integration.id];
        return next;
      });
      setActionSuccess(`${integration.name} updated.`);
    } catch (error) {
      setActionError(errorMessage(error, "Could not update integration"));
    } finally {
      setSavingId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;

    setDeleting(true);
    setDeleteError("");

    try {
      const response = await fetch("/api/integrations", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: deleteTarget.id }),
      });

      if (!response.ok) {
        throw new Error(await readError(response, "Could not delete integration"));
      }

      const deletedId = deleteTarget.id;
      const deletedName = deleteTarget.name;
      setIntegrations((current) =>
        current.filter((item) => item.id !== deletedId)
      );
      setDrafts((current) => {
        const next = { ...current };
        delete next[deletedId];
        return next;
      });
      setDeleteTarget(null);
      setActionSuccess(`${deletedName} deleted.`);
    } catch (error) {
      setDeleteError(errorMessage(error, "Could not delete integration"));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <div>
        <h1 className="text-3xl font-bold">Integrations</h1>
        <p className="mt-2 text-slate-500">
          Configure webhook destinations and integration status for this
          workspace.
        </p>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-semibold">Webhook/config-only integrations</p>
        <p className="mt-1">
          These records do not connect to live provider APIs yet. StockPilot
          only stores the webhook URL and an API key hint you provide; full
          secret values are never stored or displayed. Supply provider
          credentials before treating an integration as live.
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
        <h2 className="text-lg font-semibold">Add an integration</h2>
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

        <form className="mt-4 grid gap-4 md:grid-cols-2" onSubmit={createIntegration}>
          <label className="block text-sm font-medium text-slate-700">
            Name
            <input
              type="text"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 block w-full rounded-lg border p-3 outline-none focus:border-indigo-500"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Type
            <select
              value={kind}
              onChange={(event) =>
                setKind(event.target.value as IntegrationKind)
              }
              className="mt-1 block w-full rounded-lg border bg-white p-3 outline-none focus:border-indigo-500"
            >
              {KINDS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Webhook URL
            <input
              type="url"
              value={webhookUrl}
              onChange={(event) => setWebhookUrl(event.target.value)}
              placeholder="https://example.com/webhook"
              className="mt-1 block w-full rounded-lg border p-3 outline-none focus:border-indigo-500"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            API key hint
            <input
              type="text"
              value={apiKeyHint}
              onChange={(event) => setApiKeyHint(event.target.value)}
              placeholder="e.g. last 4 characters only"
              className="mt-1 block w-full rounded-lg border p-3 outline-none focus:border-indigo-500"
            />
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700 md:col-span-2">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
              className="h-4 w-4"
            />
            Enabled
          </label>
          <button
            type="submit"
            disabled={creating}
            className="rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 md:col-span-2"
          >
            {creating ? "Adding..." : "Add integration"}
          </button>
        </form>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Configured integrations</h2>
          {loading && (
            <p role="status" className="text-sm text-slate-500">
              Loading integrations...
            </p>
          )}
        </div>

        {listError && (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {listError}
            </p>
            <button
              type="button"
              onClick={retry}
              className="rounded-lg border bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !listError && integrations.length === 0 && (
          <p className="rounded-xl border bg-white p-6 text-center text-sm text-slate-500">
            No integrations configured yet.
          </p>
        )}

        {!loading &&
          !listError &&
          integrations.map((integration) => {
            const draft = draftFor(integration, drafts);
            const busy = savingId === integration.id;

            return (
              <article key={integration.id} className="rounded-2xl border bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{integration.name}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {integration.kind} · Last sync:{" "}
                      {integration.lastSyncAt
                        ? new Date(integration.lastSyncAt).toLocaleString()
                        : "Never"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        integration.enabled
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {integration.enabled ? "Enabled" : "Disabled"}
                    </span>
                    <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
                      {integration.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteTarget(integration);
                        setDeleteError("");
                      }}
                      className="rounded-lg border px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <label className="block text-sm font-medium text-slate-700">
                    Webhook URL
                    <input
                      type="url"
                      value={draft.webhookUrl}
                      onChange={(event) =>
                        updateDraft(integration, {
                          webhookUrl: event.target.value,
                        })
                      }
                      placeholder="https://example.com/webhook"
                      className="mt-1 block w-full rounded-lg border p-3 outline-none focus:border-indigo-500"
                    />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">
                    API key hint (never a full secret)
                    <input
                      type="text"
                      value={draft.apiKeyHint}
                      onChange={(event) =>
                        updateDraft(integration, {
                          apiKeyHint: event.target.value,
                        })
                      }
                      placeholder="e.g. last 4 characters only"
                      className="mt-1 block w-full rounded-lg border p-3 outline-none focus:border-indigo-500"
                    />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">
                    Status
                    <select
                      value={draft.status}
                      onChange={(event) =>
                        updateDraft(integration, {
                          status: event.target.value as IntegrationStatus,
                        })
                      }
                      className="mt-1 block w-full rounded-lg border bg-white p-3 outline-none focus:border-indigo-500"
                    >
                      {STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={draft.enabled}
                      onChange={(event) =>
                        updateDraft(integration, {
                          enabled: event.target.checked,
                        })
                      }
                      className="h-4 w-4"
                    />
                    Enabled
                  </label>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void saveIntegration(integration)}
                  className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {busy ? "Saving..." : "Save changes"}
                </button>
              </article>
            );
          })}
      </section>

      {deleteError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {deleteError}
        </p>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete integration?"
          message={`Remove ${deleteTarget.name}? This cannot be undone.`}
          confirmLabel={deleting ? "Deleting..." : "Delete"}
          busy={deleting}
          onConfirm={() => void confirmDelete()}
          onCancel={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        />
      )}
    </main>
  );
}

export default function IntegrationsPage() {
  return (
    <RequireAuth permission="integrations:write">
      <IntegrationsContent />
    </RequireAuth>
  );
}
