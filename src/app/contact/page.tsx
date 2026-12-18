import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Contact — MCPort",
  description: "How to reach the administrator of this MCPort deployment.",
};

export default function ContactPage() {
  return (
    <LegalPage
      eyebrow="Contact"
      title="Contact Us"
      updated="December 18, 2026"
      intro="MCPort is self-hosted, so support for this deployment comes from the administrator who runs it, not from a central support desk."
      sections={[
        {
          heading: "Commercial licensing",
          body: (
            <p>
              Production or commercial use of MCPort requires a paid commercial
              license. Evaluation, testing, and personal non-commercial use are
              free. To request a license or ask licensing questions, contact the
              maintainer{" "}
              <a
                href="https://github.com/M0-AR"
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
              >
                M0-AR on GitHub
              </a>
              .
            </p>
          ),
        },
        {
          heading: "Account and access help",
          body: (
            <p>
              Contact your deployment administrator for account access, team
              invitations, role changes, hub deletion, or help with a connected
              server.
            </p>
          ),
        },
        {
          heading: "Product documentation",
          body: (
            <p>
              The{" "}
              <Link
                href="/documentation"
                className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
              >
                documentation
              </Link>{" "}
              covers setup, adding servers, connecting clients, OAuth, and
              sharing. It is the fastest path for configuration questions.
            </p>
          ),
        },
        {
          heading: "Security reports",
          body: (
            <p>
              Report suspected vulnerabilities or credential exposure directly
              to your deployment administrator. Do not include API keys, OAuth
              tokens, or other secrets in a public issue or shared page.
            </p>
          ),
        },
        {
          heading: "Response times",
          body: (
            <p>
              Response times are set by the deployment administrator. This build
              does not provide a guaranteed support window.
            </p>
          ),
        },
      ]}
      footer={
        <p>
          You can also review the{" "}
          <Link href="/privacy" className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200">
            Privacy Policy
          </Link>{" "}
          and{" "}
          <Link href="/terms" className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200">
            Terms of Service
          </Link>{" "}
          for this deployment.
        </p>
      }
    />
  );
}
