import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Commercial Disclosure — MCPort",
  description:
    "Commercial licensing and payment information for this self-hosted MCPort build.",
};

export default function CommercialDisclosurePage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Commercial Disclosure"
      updated="December 18, 2026"
      intro="This page explains the commercial licensing status of MCPort. It is provided for transparency and does not itself create a paid offer."
      sections={[
        {
          heading: "About this service",
          body: (
            <p>
              MCPort is a self-hosted MCP gateway. It helps a team register MCP
              servers, control exposed tools, issue API keys, and monitor usage
              from one hub.
            </p>
          ),
        },
        {
          heading: "License",
          body: (
            <>
              <p>
                MCPort is proprietary software available under the MCPort
                Commercial License. It is free for evaluation, testing, and
                personal non-commercial use. Production or commercial use
                requires a paid commercial license.
              </p>
              <p>
                The full terms are in the LICENSE file in the MCPort repository.
              </p>
            </>
          ),
        },
        {
          heading: "Pricing and payments",
          body: (
            <>
              <p>
                Online checkout, subscriptions, and automated license delivery
                are not enabled in this build. No payment details are collected
                through the application.
              </p>
              <p>
                Commercial licenses are requested through the contact page.
                License pricing, taxes, payment methods, and delivery terms are
                provided before any purchase.
              </p>
            </>
          ),
        },
        {
          heading: "Operator",
          body: (
            <p>
              This deployment is operated by its administrator. Operator
              identity, address, and contact details are available from that
              administrator through the{" "}
              <Link href="/contact" className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200">
                contact page
              </Link>
              .
            </p>
          ),
        },
        {
          heading: "Refunds and cancellation",
          body: (
            <p>
              Because this build does not process payments, there is nothing to
              cancel or refund through the application. Refund and cancellation
              terms for a paid commercial license are provided with the
              applicable license offer before purchase.
            </p>
          ),
        },
        {
          heading: "Related policies",
          body: (
            <p>
              See the{" "}
              <Link href="/terms" className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200">
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200">
                Privacy Policy
              </Link>{" "}
              for the rules and data practices that apply to this deployment.
            </p>
          ),
        },
      ]}
      footer={
        <p>
          Commercial questions should go to your deployment administrator
          through the{" "}
          <Link href="/contact" className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200">
            contact page
          </Link>
          .
        </p>
      }
    />
  );
}
