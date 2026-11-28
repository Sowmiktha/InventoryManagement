
"use client";

import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import AssignSuppliers from "./AssignSuppliers";

type Supplier = {
  id: number;
  name: string;
  companyName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  productCount: number;
};

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadSuppliers() {
    try {
      const response = await fetch("/api/suppliers", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      setSuppliers(data);

    } catch {
      setError("Could not load suppliers.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSuppliers();
  }, []);

  async function addSupplier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/suppliers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          companyName,
          phone,
          email,
          address,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      setName("");
      setCompanyName("");
      setPhone("");
      setEmail("");
      setAddress("");
      setShowForm(false);

      setMessage("Supplier registered successfully.");

      await loadSuppliers();

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not register supplier."
      );
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-slate-300 p-3 text-slate-900";

  return (
    <main className="min-h-screen bg-slate-100 p-6 text-slate-900">

      <div className="mx-auto max-w-6xl">

        <Link
          href="/"
          className="text-indigo-600 hover:underline"
        >
          ← Back to Dashboard
        </Link>

        <div className="my-6 flex flex-wrap items-center justify-between gap-4">

          <div>
            <h1 className="text-3xl font-bold">
              Supplier Management
            </h1>

            <p className="mt-1 text-slate-500">
              Manage suppliers and restocking contacts.
            </p>
          </div>

          <button
            onClick={() => setShowForm(!showForm)}
            className="rounded-lg bg-indigo-600 px-5 py-3 text-white"
          >
            {showForm ? "Cancel" : "+ Add Supplier"}
          </button>

        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-2">

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-slate-500">
              Total Suppliers
            </p>

            <p className="mt-2 text-3xl font-bold">
              {suppliers.length}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-slate-500">
              Linked Products
            </p>

            <p className="mt-2 text-3xl font-bold">
              {suppliers.reduce(
                (total, supplier) =>
                  total + supplier.productCount,
                0
              )}
            </p>
          </div>

        </div>

        {message && (
          <div className="mb-4 rounded-lg bg-green-100 p-3 text-green-700">
            {message}
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-lg bg-red-100 p-3 text-red-700">
            {error}
          </div>
        )}

        {showForm && (
          <form
            onSubmit={addSupplier}
            className="mb-6 space-y-4 rounded-xl bg-white p-6 shadow-sm"
          >

            <h2 className="text-xl font-bold">
              Register New Supplier
            </h2>

            <input
              className={inputClass}
              placeholder="Supplier / Contact Person Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={150}
              required
            />

            <input
              className={inputClass}
              placeholder="Company Name"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              maxLength={150}
            />

            <input
              className={inputClass}
              type="tel"
              placeholder="Phone Number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={20}
            />

            <input
              className={inputClass}
              type="email"
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={150}
            />

            <textarea
              className={inputClass}
              placeholder="Supplier Address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              maxLength={2000}
              rows={3}
            />

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-green-600 px-5 py-3 text-white disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Supplier"}
            </button>

          </form>
        )}

        {loading ? (
          <p>Loading suppliers...</p>
        ) : suppliers.length === 0 ? (
          <div className="rounded-xl bg-white p-10 text-center text-slate-500">
            No suppliers registered yet.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">

            {suppliers.map((supplier) => (
              <div
                key={supplier.id}
                className="rounded-xl bg-white p-6 shadow-sm"
              >

                <h2 className="text-xl font-bold">
                  {supplier.name}
                </h2>

                <p className="mb-4 text-slate-500">
                  {supplier.companyName || "Independent Supplier"}
                </p>

                <div className="space-y-2 text-sm">

                  <p>
                    <strong>Phone:</strong>{" "}
                    {supplier.phone || "Not provided"}
                  </p>

                  <p>
                    <strong>Email:</strong>{" "}
                    {supplier.email || "Not provided"}
                  </p>

                  <p>
                    <strong>Address:</strong>{" "}
                    {supplier.address || "Not provided"}
                  </p>

                  <p>
                    <strong>Linked Products:</strong>{" "}
                    {supplier.productCount}
                  </p>

                </div>

                <div className="mt-4 flex flex-wrap gap-3">

                  {supplier.email && (
                    <a
                      href={`mailto:${supplier.email}`}
                      className="rounded-lg bg-indigo-50 px-4 py-2 text-indigo-700"
                    >
                      Email Supplier
                    </a>
                  )}

                  {supplier.phone && (
                    <a
                      href={`tel:${supplier.phone}`}
                      className="rounded-lg bg-green-50 px-4 py-2 text-green-700"
                    >
                      Call Supplier
                    </a>
                  )}

                </div>

              </div>
            ))}

          </div>
        )}

             <AssignSuppliers
          suppliers={suppliers}
          onAssigned={loadSuppliers}
        />

      </div>

    </main>
  );
}