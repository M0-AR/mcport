"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { signIn, signUp } from "@/lib/auth-client";
import { btn, inputClass, labelClass } from "@/components/ui";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === "register";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = isRegister
        ? await signUp.email({
            email: email.trim(),
            password,
            name: name.trim(),
          })
        : await signIn.email({ email: email.trim(), password });
      if (result.error) {
        setError(result.error.message ?? "Something went wrong");
        setSubmitting(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error ? (
        <div className="rounded-lg border border-red-900/70 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          {error}
        </div>
      ) : null}

      {isRegister ? (
        <div>
          <label htmlFor="name" className={labelClass}>
            Name
          </label>
          <input
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ada Lovelace"
            className={inputClass}
          />
        </div>
      ) : null}

      <div>
        <label htmlFor="email" className={labelClass}>
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="password" className={labelClass}>
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={isRegister ? "new-password" : "current-password"}
          required
          minLength={isRegister ? 8 : undefined}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={isRegister ? "At least 8 characters" : "Your password"}
          className={inputClass}
        />
      </div>

      <button type="submit" disabled={submitting} className={`${btn.primary} w-full`}>
        {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {isRegister ? "Create account" : "Sign in"}
      </button>

      <p className="text-center text-sm text-zinc-500">
        {isRegister ? (
          <>
            Already have an account?{" "}
            <Link href="/login" className="text-emerald-400 underline underline-offset-2 hover:text-emerald-300">
              Sign in
            </Link>
          </>
        ) : (
          <>
            New here?{" "}
            <Link
              href="/register"
              className="text-emerald-400 underline underline-offset-2 hover:text-emerald-300"
            >
              Create an account
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
