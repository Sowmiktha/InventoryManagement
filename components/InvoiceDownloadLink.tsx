"use client";

import { useState, type MouseEvent } from "react";

type Props = {
  id: number;
  format: "csv" | "json";
  label: string;
  ariaLabel: string;
  className?: string;
};

function safeFileName(value: string | null, fallback: string): string {
  if (!value) return fallback;
  const match = value.match(/filename="?([^";]+)"?/i);
  const name = (match?.[1] ?? fallback).trim();
  return name.replace(/[^a-zA-Z0-9._-]/g, "_") || fallback;
}

export default function InvoiceDownloadLink({
  id,
  format,
  label,
  ariaLabel,
  className,
}: Props) {
  const [error, setError] = useState("");
  const href = `/api/invoices?id=${id}&format=${format}`;

  async function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    setError("");

    try {
      const response = await fetch(href, { cache: "no-store" });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(
          payload.error || `Could not download the ${format.toUpperCase()} invoice.`
        );
      }

      const blob = await response.blob();
      const fileName = safeFileName(
        response.headers.get("content-disposition"),
        `invoice-${id}.${format}`
      );
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (downloadError) {
      setError(
        downloadError instanceof Error
          ? downloadError.message
          : "Could not download the invoice."
      );
    }
  }

  return (
    <span className="inline-flex flex-col items-start">
      <a
        href={href}
        download
        aria-label={ariaLabel}
        onClick={(event) => void handleClick(event)}
        className={className}
      >
        {label}
      </a>
      {error && (
        <span role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </span>
      )}
    </span>
  );
}
