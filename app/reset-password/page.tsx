import { requireRecoverySession } from "@/lib/recovery-session";
import { ResetForm } from "./reset-form";

export default async function ResetPasswordPage() {
  await requireRecoverySession();
  return <main className="flex min-h-dvh items-center justify-center bg-[#09090B] px-5 text-white">
    <section className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111113] p-7">
      <h1 className="font-display text-3xl font-bold">Reset your password</h1>
      <p className="mt-2 text-sm text-zinc-400">Choose a new password for your DraftEdge account.</p>
      <ResetForm />
    </section>
  </main>;
}
