import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy — MCPort",
  description: "How this self-hosted MCPort deployment handles your data.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Privacy Policy"
      updated="December 16, 2026"
      intro="MCPort is self-hosted. This policy describes the data handled by this deployment and the choices available to the people who use it."
      sections={[
        {
          heading: "Data stored by this deployment",
          body: (
            <>
              <p>
                MCPort stores the information needed to run the gateway:
                account name and email, authentication sessions, hub and team
                membership, server configuration, API-key metadata, and gateway,
                discovery, and Playground history.
              </p>
              <p>
                Remote-server headers, environment variables, and OAuth tokens
                are encrypted before storage. API keys are stored as hashes, and
                the secret is shown only once when a key is created.
              </p>
            </>
          ),
        },
        {
          heading: "Where data lives",
          body: (
            <p>
              Data is kept in the deployment&apos;s local SQLite database on the
              host operated by your deployment administrator. This build does
              not include third-party analytics, advertising trackers, or a
              managed cloud service.
            </p>
          ),
        },
        {
          heading: "How data is used",
          body: (
            <ul className="list-disc space-y-2 pl-5">
              <li>Authenticate users and enforce hub and team roles.</li>
              <li>Route MCP requests and expose the tools you enable.</li>
              <li>Show gateway, discovery, and Playground history.</li>
              <li>Operate API keys, share links, ratings, and notifications.</li>
            </ul>
          ),
        },
        {
          heading: "When data is shared",
          body: (
            <>
              <p>
                Data is shared only when you choose to invite a teammate, create
                a read-only share link, or connect a remote MCP server or model
                provider. Those third parties receive the requests you send and
                apply their own policies.
              </p>
              <p>
                This deployment does not sell personal data or share it for
                advertising.
              </p>
            </>
          ),
        },
        {
          heading: "Retention and deletion",
          body: (
            <p>
              Your deployment administrator controls retention and backups. You
              can delete servers, API keys, and share links from the app. To
              delete an account or hub, contact your administrator through the{" "}
              <Link href="/contact" className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200">
                contact page
              </Link>
              .
            </p>
          ),
        },
        {
          heading: "Security",
          body: (
            <p>
              MCPort encrypts stored credentials, hashes API keys, and checks
              sessions on every application route. No system is completely
              secure, so protect your account credentials and review connected
              servers regularly.
            </p>
          ),
        },
        {
          heading: "Changes to this policy",
          body: (
            <p>
              This page may be updated when the deployment changes. The date at
              the top shows the latest revision.
            </p>
          ),
        },
      ]}
      footer={
        <p>
          Questions about this policy? Visit the{" "}
          <Link href="/contact" className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200">
            contact page
          </Link>{" "}
          for the right path to your deployment administrator.
        </p>
      }
    />
  );
}
