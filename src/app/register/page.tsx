import { Cable } from "lucide-react";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { surfaceClass } from "@/components/ui";

export const metadata = {
  title: "Create account — MCPort",
};

export default function RegisterPage() {
  return (
    <div className="flex min-h-screen flex-1 items-center justify-center px-5 py-12">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 flex items-center justify-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950">
            <Cable className="h-5 w-5" strokeWidth={2.4} />
          </span>
          <span className="text-lg font-semibold tracking-tight">MCPort</span>
        </Link>
        <div className={`${surfaceClass} p-6`}>
          <h1 className="text-xl font-semibold tracking-tight">Create your account</h1>
          <p className="mt-1 mb-6 text-sm text-zinc-400">
            One local gateway for all of your MCP servers.
          </p>
          <AuthForm mode="register" />
        </div>
      </div>
    </div>
  );
}
