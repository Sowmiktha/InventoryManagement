import { Suspense } from "react";
import RequireAuth from "@/components/RequireAuth";
import ReceiptView from "@/components/ReceiptView";

async function ReceiptPageContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <RequireAuth permission="sales:read">
      <ReceiptView id={id} />
    </RequireAuth>
  );
}

export default function ReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="p-10 text-center">
          Loading receipt...
        </div>
      }
    >
      <ReceiptPageContent params={params} />
    </Suspense>
  );
}
