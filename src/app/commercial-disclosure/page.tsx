import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Commercial Disclosure — MCPort",
  description: "Commercial information for this self-hosted MCPort build.",
};

export default function CommercialDisclosurePage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Commercial Disclosure"
      updated="December 16, 2026"
      intro="This page explains the commercial status of this MCPort deployment. It is provided for transparency and does not create a paid offer."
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
          heading: "Pricing and payments",
          body: (
            <>
              <p>
                No paid plans, subscriptions, or payment flows are enabled in
                this build. No fee is charged through the application, and no
                payment details are collected.
              </p>
              <p>
                If a future deployment adds paid features, the operator must
                publish the applicable prices, taxes, payment methods, renewal
                terms, and cancellation rules before accepting payment.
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
              Because this build does not accept payments, there is nothing to
              cancel or refund. Access is controlled by the deployment
              administrator.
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
