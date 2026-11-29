"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/components/AuthProvider";
import type { Permission } from "@/lib/permissions";

type Props = {
  children: ReactNode;
  permission?: Permission;
};

export default function RequireAuth({ children, permission }: Props) {
  const { user, permissions, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (permission && !permissions.includes(permission)) {
      router.replace("/");
    }
  }, [loading, user, permissions, permission, router]);

  if (loading) {
    return <main className="p-10 text-center text-sm text-slate-500">Loading...</main>;
  }

  if (!user || (permission && !permissions.includes(permission))) {
    return null;
  }

  return <>{children}</>;
}
