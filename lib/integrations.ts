import crypto from "node:crypto";
import pool from "@/lib/db";

type IntegrationRow = {
  id: number;
  name: string;
  webhook_url: string;
};

export type StockChangeEvent = {
  event: "stock.updated";
  productId: number;
  productName: string;
  quantity: number;
  occurredAt: string;
};

function signPayload(payload: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET must be set in production");
  }

  return crypto
    .createHmac("sha256", secret || "stockpilot-local-dev-secret")
    .update(payload)
    .digest("hex");
}

export async function notifyStockChange(
  productId: number,
  productName: string,
  quantity: number
): Promise<void> {
  let integrations: IntegrationRow[];

  try {
    const result = await pool.query<IntegrationRow>(
      `SELECT id, name, webhook_url
       FROM integrations
       WHERE enabled = TRUE AND webhook_url IS NOT NULL AND btrim(webhook_url) <> ''`
    );
    integrations = result.rows;
  } catch (error) {
    console.error("Could not load integration webhooks:", error);
    return;
  }

  if (integrations.length === 0) return;

  const event: StockChangeEvent = {
    event: "stock.updated",
    productId,
    productName,
    quantity,
    occurredAt: new Date().toISOString(),
  };
  const body = JSON.stringify(event);

  await Promise.allSettled(
    integrations.map(async (integration) => {
      let status = "SUCCESS";
      try {
        const response = await fetch(integration.webhook_url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-StockPilot-Signature": signPayload(body),
          },
          body,
          signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) status = `HTTP_${response.status}`;
      } catch {
        status = "FAILED";
      }

      try {
        await pool.query(
          `INSERT INTO integration_events (integration_id, event_type, payload, status)
           VALUES ($1, $2, $3::jsonb, $4)`,
          [integration.id, event.event, body, status]
        );
        await pool.query(
          `UPDATE integrations SET last_sync_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
          [integration.id]
        );
      } catch (error) {
        console.error("Could not record integration event:", error);
      }
    })
  );
}
