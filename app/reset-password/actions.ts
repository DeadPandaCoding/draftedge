"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { recoveryCookie, requireRecoverySession } from "@/lib/recovery-session";

export async function resetPassword(_previous: string, form: FormData): Promise<string> {
  const db = await requireRecoverySession();
  const password = form.get("password");
  if (typeof password !== "string" || password.length < 6 || password.length > 128)
    return "Use a password between 6 and 128 characters.";
  if (password !== form.get("confirm")) return "The passwords do not match.";
  try {
    const { error } = await db.auth.updateUser({ password });
    if (error) return "Could not update your password. Try a different password or request a new reset link.";
  } catch {
    return "Could not update your password. Please try again.";
  }
  (await cookies()).set(recoveryCookie, "", { path: "/reset-password", maxAge: 0 });
  redirect("/home");
}
