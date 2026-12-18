import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Terms of Service — MCPort",
  description: "Terms for using this self-hosted MCPort deployment.",
};

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Terms of Service"
      updated="December 18, 2026"
      intro="These terms apply to your use of this MCPort deployment. The deployment administrator controls access and may update these terms."
      sections={[
        {
          heading: "Acceptance",
          body: (
            <p>
              By accessing or using this deployment, you agree to these terms.
              If you do not agree, do not use the service.
            </p>
          ),
        },
        {
          heading: "The service",
          body: (
            <p>
              MCPort is self-hosted software for managing MCP servers, tools,
              API keys, and related configuration. The deployment administrator
              operates the host, controls availability, and decides who may use
              it.
            </p>
          ),
        },
        {
          heading: "License and commercial use",
          body: (
            <p>
              MCPort is proprietary software licensed under the{" "}
              <a
                href="https://github.com/M0-AR/mcport/blob/main/LICENSE"
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
              >
                MCPort Commercial License
              </a>
              . It is free for evaluation, testing, and personal non-commercial
              use. Production or commercial use requires a paid commercial
              license. If these terms conflict with the MCPort Commercial
              License, the license governs your use of the software.
            </p>
          ),
        },
        {
          heading: "Accounts and security",
          body: (
            <p>
              Provide accurate account information, keep your credentials
              private, and notify your administrator if you believe your account
              or an API key has been compromised. You are responsible for
              activity performed through your account and keys.
            </p>
          ),
        },
        {
          heading: "Acceptable use",
          body: (
            <ul className="list-disc space-y-2 pl-5">
              <li>Do not use the service for unlawful activity.</li>
              <li>
                Do not attempt to access hubs, servers, or data you are not
                authorized to use.
              </li>
              <li>
                Do not disrupt the service, overload the host, or distribute
                malware.
              </li>
              <li>
                Follow the terms of every third-party MCP server, OAuth
                provider, and model provider you connect.
              </li>
            </ul>
          ),
        },
        {
          heading: "Third-party services",
          body: (
            <p>
              Remote MCP servers, OAuth providers, and model providers are not
              operated by MCPort. Their availability, content, and data
              practices are governed by their own terms and policies.
            </p>
          ),
        },
        {
          heading: "Your configuration and content",
          body: (
            <p>
              You keep ownership of the server configuration and content you
              add. You allow the deployment to store and process that
              information as needed to operate the gateway, logs, and sharing
              features you use.
            </p>
          ),
        },
        {
          heading: "Availability and warranty",
          body: (
            <p>
              This deployment is provided on an as-is and as-available basis.
              The administrator may suspend, upgrade, or remove the service, and
              no uptime or fitness guarantee is made.
            </p>
          ),
        },
        {
          heading: "Limitation of liability",
          body: (
            <p>
              To the extent permitted by applicable law, the deployment
              administrator and M0-AR are not liable for indirect, incidental,
              or consequential damages arising from use of the service.
            </p>
          ),
        },
        {
          heading: "Changes",
          body: (
            <p>
              These terms may change when the deployment changes. The date at
              the top shows the latest revision, and continued use means you
              accept the updated terms.
            </p>
          ),
        },
      ]}
      footer={
        <p>
          Questions about these terms? Visit the{" "}
          <Link href="/contact" className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200">
            contact page
          </Link>{" "}
          to reach your deployment administrator.
        </p>
      }
    />
  );
}
