import Link from "next/link";

const topics = [
  {
    title: "Inventory & stock",
    href: "/",
    description: "Add products, adjust quantities and review low-stock items.",
  },
  {
    title: "Sales & receipts",
    href: "/sales-history",
    description: "Find past sales and reprint receipts from the sales history.",
  },
  {
    title: "Reports",
    href: "/reports",
    description: "Check revenue, payment methods and best-selling products.",
  },
  {
    title: "Account settings",
    href: "/profile",
    description: "Review your role and permissions or change your password.",
  },
];

const faqs = [
  {
    question: "I cannot sign in. What should I check?",
    answer:
      "Confirm you are using the email address on your staff account and the current password. Accounts must be active to sign in. If you are unsure, ask an administrator to check your account status and role.",
  },
  {
    question: "How do I change my password?",
    answer:
      "Open the Profile control in the header, choose My profile, then use the change-password form. Your new password needs at least 8 characters.",
  },
  {
    question: "Where do I find an older sale or receipt?",
    answer:
      "Open Sales History in the main navigation. You can search past transactions and open the receipt view, which is designed to print cleanly in a new tab.",
  },
  {
    question: "What does a low-stock warning mean?",
    answer:
      "A product's remaining quantity has reached its minimum stock level. Update the product quantity from Inventory, or use Reports to see all low-stock alerts at once.",
  },
  {
    question: "Who can manage users and integrations?",
    answer:
      "Only users with the ADMIN role can open Manage users or Integrations from the Profile menu. Supervisors can manage products, stock and reports, but not accounts or integrations.",
  },
  {
    question: "Are integrations connected to live providers?",
    answer:
      "Not yet. Integrations are webhook/config-only records until provider credentials are supplied. StockPilot stores a webhook URL and an optional API key hint; full secret values are never stored or displayed.",
  },
];

export default function SupportPage() {
  return (
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-10">
      <section className="rounded-2xl border bg-white p-8 shadow-sm">
        <div className="flex items-start gap-4">
          <span
            aria-hidden="true"
            className="rounded-xl bg-indigo-50 p-4 text-3xl"
          >
            🛟
          </span>
          <div>
            <h1 className="text-3xl font-bold">StockPilot support</h1>
            <p className="mt-2 text-slate-500">
              Help for common tasks in this workspace. The lifebuoy Support icon
              in the header always brings you back to this page.
            </p>
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold">Help topics</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {topics.map((topic) => (
            <Link
              key={topic.href}
              href={topic.href}
              className="rounded-xl border bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <p className="font-semibold text-indigo-700">{topic.title}</p>
              <p className="mt-1 text-sm text-slate-500">{topic.description}</p>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold">Frequently asked questions</h2>
        <div className="mt-4 space-y-3">
          {faqs.map((faq) => (
            <details
              key={faq.question}
              className="rounded-xl border bg-white p-4 shadow-sm"
            >
              <summary className="cursor-pointer font-medium text-slate-800">
                {faq.question}
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                {faq.answer}
              </p>
            </details>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold">Contact &amp; escalation</h2>
        <p className="mt-2 text-sm text-slate-600">
          No external ticket service is connected in this deployment. For help
          with your account or permissions, contact your supervisor or the
          ADMIN user for your store.
        </p>
        <p className="mt-4 text-sm text-slate-600">
          Before you ask, note the page you were on, the action you attempted,
          and the exact error message shown. That makes it much easier to trace
          the problem.
        </p>
      </section>
    </main>
  );
}
