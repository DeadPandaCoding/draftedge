import { redirect } from "next/navigation";
import { allowDemoAuth } from "@/lib/demo-auth";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export default function SignInLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured() && !allowDemoAuth()) redirect("/");
  return children;
}
