import type { ReactNode } from "react";
import { PublicFooter } from "@/components/public-footer";
import { PublicHeader } from "@/components/public-header";
import { surfaceClass } from "@/components/ui";
import { getSessionUser } from "@/lib/session";

export type LegalSection = {
  heading: string;
  body: ReactNode;
};

export async function LegalPage({
  eyebrow,
  title,
  updated,
  intro,
  sections,
  footer,
}: {
  eyebrow: string;
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
  footer?: ReactNode;
}) {
  const user = await getSessionUser();
  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <PublicHeader signedIn={Boolean(user)} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-16 md:px-8">
        <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-emerald-400">
          {eyebrow}
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-50 sm:text-4xl">
          {title}
        </h1>
        <p className="mt-3 text-xs text-zinc-500">Last updated {updated}</p>
        <p className="mt-6 text-sm leading-relaxed text-zinc-400">{intro}</p>

        <div className="mt-10 space-y-8">
          {sections.map((section) => (
            <section key={section.heading}>
              <h2 className="text-lg font-semibold text-zinc-100">
                {section.heading}
              </h2>
              <div className="mt-3 space-y-3 text-sm leading-relaxed text-zinc-400">
                {section.body}
              </div>
            </section>
          ))}
        </div>

        {footer ? (
          <div className={`${surfaceClass} mt-12 p-5 text-sm text-zinc-400`}>
            {footer}
          </div>
        ) : null}
      </main>
      <PublicFooter />
    </div>
  );
}
