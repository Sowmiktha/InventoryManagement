import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { ROLE_PERMISSIONS } from "@/lib/permissions";

export async function GET(request: Request) {
  const user = getSessionUser(request);
  if (!user) {
    return NextResponse.json({ user: null, permissions: [] }, { status: 401 });
  }

  return NextResponse.json({
    user,
    permissions: ROLE_PERMISSIONS[user.role],
  });
}
