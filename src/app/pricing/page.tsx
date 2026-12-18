import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { PublicFooter } from "@/components/public-footer";
import { PublicHeader } from "@/components/public-header";
import { btn, surfaceClass } from "@/components/ui";
import { getSessionUser } from "@/lib/session";

const PLANS = [
  {
    name: "Evaluation",
    price: "$0",
    cadence: "for evaluation and personal use",
    description:
      "Run MCPort locally for evaluation, testing, and personal non-commercial projects.",
    features: [
      "Unlimited hubs and servers",
      "Remote HTTP and local STDIO",
      "Tool discovery and drift detection",
      "MCP Playground",
      "API keys, logs, and sharing",
    ],
    cta: "Start evaluating",
    href: "/register",
  },
  {
    name: "Commercial",
    price: "Contact us",
    cadence: "for pricing",
    description:
      "Run MCPort in production or for business use with a paid self-hosted commercial license.",
    features: [
      "Production and commercial use",
      "Self-hosted license key",
      "Team hubs, roles, and invites",
      "Everything in evaluation",
    ],
    cta: "Request a license",
    href: "/contact",
  },
  {
    name: "Hosted cloud",
    price: "Coming soon",
    cadence: "",
    description:
      "A managed MCPort deployment without running your own server.",
    features: [
      "Managed hosting",
      "Automatic upgrades",
      "Billing not enabled yet",
    ],
    cta: "Read documentation",
    href: "/documentation",
  },
];

export default async function PricingPage() {
  const user = await getSessionUser();
  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <PublicHeader signedIn={Boolean(user)} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-16 md:px-8">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-50 sm:text-4xl">
            Simple pricing for every stage
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-zinc-400">
            MCPort is free for evaluation, testing, and personal non-commercial
            use. Production or commercial use requires a paid commercial
            license for self-hosted deployments. Contact us to request a
            license; online checkout is not enabled in this build.
          </p>
        </div>
        <div className="mt-10 grid gap-5 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <div key={plan.name} className={`${surfaceClass} flex flex-col p-6`}>
              <h2 className="text-lg font-semibold text-zinc-100">{plan.name}</h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                {plan.description}
              </p>
              <div className="mt-6 flex items-baseline gap-2">
                <span className="text-3xl font-semibold tracking-tight text-zinc-50">
                  {plan.price}
                </span>
                {plan.cadence ? (
                  <span className="text-xs text-zinc-500">{plan.cadence}</span>
                ) : null}
              </div>
              <ul className="mt-6 flex-1 space-y-2.5">
                {plan.features.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-2 text-sm text-zinc-300"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link
                href={plan.href}
                className={`${btn.primary} mt-7 w-full`}
              >
                {plan.cta}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ))}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
