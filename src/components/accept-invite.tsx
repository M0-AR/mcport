"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Notice, btn } from "@/components/ui";
import { apiFetch } from "@/lib/client";

export function AcceptInvite({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/api/team/accept", {
        method: "POST",
        body: JSON.stringify({ token }),
      });
      router.push("/hubs");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not accept invite");
      setBusy(false);
    }
  }

  return (
    <div>
      {error ? <Notice tone="red">{error}</Notice> : null}
      <button
        type="button"
        onClick={accept}
        disabled={busy}
        className={btn.primary}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Accept invite
      </button>
    </div>
  );
}
