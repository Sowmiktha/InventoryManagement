import Link from "next/link";

export const metadata = {
  title: "Forgot password · StockPilot",
  description: "Reset access to your StockPilot account",
};

export default function ForgotPasswordPage() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md items-center px-6 py-12">
      <div className="w-full rounded-2xl border bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold">Reset your password</h1>
        <p className="mt-2 text-sm text-slate-500">
          StockPilot staff accounts are managed by your workspace administrator.
          Contact your admin to reset your password or restore access.
        </p>

        <ul className="mt-5 space-y-2 text-sm text-slate-600">
          <li className="flex gap-2">
            <span aria-hidden className="mt-0.5 text-indigo-600">•</span>
            Ask an admin to reset your password for you.
          </li>
          <li className="flex gap-2">
            <span aria-hidden className="mt-0.5 text-indigo-600">•</span>
            Admins can manage users under <strong>Users &amp; Roles</strong>.
          </li>
        </ul>

        <div className="mt-6 flex flex-col gap-3">
          <Link
            href="/login"
            className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-center font-semibold text-white hover:bg-indigo-700"
          >
            Back to sign in
          </Link>
          <Link
            href="/support"
            className="w-full rounded-lg border px-4 py-3 text-center font-semibold text-slate-700 hover:bg-slate-50"
          >
            Contact support
          </Link>
        </div>

        <p className="mt-5 text-center text-xs text-slate-400">
          No automated password reset is configured yet.
        </p>
      </div>
    </main>
  );
}
