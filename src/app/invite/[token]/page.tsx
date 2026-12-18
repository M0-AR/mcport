import { Cable } from "lucide-react";
import Link from "next/link";
import { AcceptInvite } from "@/components/accept-invite";
import { getSessionUser } from "@/lib/session";
import { surfaceClass, btn } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const user = await getSessionUser();
  return (
    <div className="flex min-h-screen flex-1 items-center justify-center px-5 py-12">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-8 flex items-center justify-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950">
            <Cable className="h-5 w-5" strokeWidth={2.4} />
          </span>
          <span className="text-lg font-semibold tracking-tight">MCPort</span>
        </Link>
        <div className={`${surfaceClass} p-6`}>
          <h1 className="text-xl font-semibold tracking-tight">
            Join a team hub
          </h1>
          {user ? (
            <>
              <p className="mt-1 mb-6 text-sm text-zinc-400">
                Signed in as {user.email}. Accept this invite to share the
                hub&apos;s servers, keys, and logs.
              </p>
              <AcceptInvite token={token} />
            </>
          ) : (
            <>
              <p className="mt-1 mb-6 text-sm text-zinc-400">
                Sign in with the email address that was invited, then open this
                link again.
              </p>
              <Link href="/login" className={btn.primary}>
                Sign in
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
