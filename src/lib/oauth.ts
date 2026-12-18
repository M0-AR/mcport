import type {
  OAuthClientMetadata,
  OAuthClientProvider,
  StoredOAuthClientInformation,
  StoredOAuthTokens,
} from "@modelcontextprotocol/client";
import { decryptJson, encryptJson, randomId } from "./crypto";
import { getDb, type ServerRow } from "./db";

function readServer(serverId: string): ServerRow | undefined {
  return getDb()
    .prepare("SELECT * FROM servers WHERE id = ?")
    .get(serverId) as ServerRow | undefined;
}

function updateServer(serverId: string, values: Partial<ServerRow>): void {
  const entries = Object.entries(values);
  if (entries.length === 0) return;
  const assignments = entries.map(([key]) => `${key} = @${key}`).join(", ");
  getDb()
    .prepare(`UPDATE servers SET ${assignments}, updatedAt = @updatedAt WHERE id = @id`)
    .run({ ...values, updatedAt: Date.now(), id: serverId });
}

export class DbOAuthProvider implements OAuthClientProvider {
  private readonly hubId: string;
  private readonly serverId: string;
  private readonly origin: string;
  private authorizationUrl: URL | null = null;
  private flowState: string | null;

  constructor(hubId: string, serverId: string, origin: string, state?: string) {
    this.hubId = hubId;
    this.serverId = serverId;
    this.origin = origin;
    this.flowState = state ?? null;
  }

  get redirectUrl(): string {
    return `${this.origin}/api/oauth/callback`;
  }

  get clientMetadata(): OAuthClientMetadata {
    const row = readServer(this.serverId);
    const secret = row ? decryptJson<string | null>(row.oauthClientSecretEnc, null) : null;
    return {
      client_name: "MCPort",
      redirect_uris: [this.redirectUrl],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: secret ? "client_secret_basic" : "none",
      scope: row?.oauthScopes ?? undefined,
    };
  }

  async state(): Promise<string> {
    const state = randomId();
    this.flowState = state;
    getDb()
      .prepare(
        "INSERT INTO oauth_flows (state, hubId, serverId, verifierEnc, createdAt) VALUES (?, ?, ?, NULL, ?)",
      )
      .run(state, this.hubId, this.serverId, Date.now());
    return state;
  }

  clientInformation(): StoredOAuthClientInformation | undefined {
    const row = readServer(this.serverId);
    if (!row) return undefined;
    if (row.oauthClientId) {
      return {
        client_id: row.oauthClientId,
        client_secret: decryptJson<string | null>(row.oauthClientSecretEnc, null) ?? undefined,
      } as StoredOAuthClientInformation;
    }
    const stored = decryptJson<StoredOAuthClientInformation | null>(
      row.oauthClientInfoEnc,
      null,
    );
    return stored ?? undefined;
  }

  saveClientInformation(clientInformation: StoredOAuthClientInformation): void {
    updateServer(this.serverId, {
      oauthClientInfoEnc: encryptJson(clientInformation),
    });
  }

  tokens(): StoredOAuthTokens | undefined {
    const row = readServer(this.serverId);
    return decryptJson<StoredOAuthTokens | null>(row?.oauthTokenEnc ?? null, null) ?? undefined;
  }

  saveTokens(tokens: StoredOAuthTokens): void {
    updateServer(this.serverId, { oauthTokenEnc: encryptJson(tokens) });
  }

  redirectToAuthorization(authorizationUrl: URL): void {
    this.authorizationUrl = authorizationUrl;
  }

  saveCodeVerifier(codeVerifier: string): void {
    if (!this.flowState) throw new Error("OAuth state was not created");
    getDb()
      .prepare("UPDATE oauth_flows SET verifierEnc = ? WHERE state = ?")
      .run(encryptJson(codeVerifier), this.flowState);
  }

  codeVerifier(): string {
    if (!this.flowState) throw new Error("OAuth state was not created");
    const row = getDb()
      .prepare("SELECT verifierEnc FROM oauth_flows WHERE state = ?")
      .get(this.flowState) as { verifierEnc: string | null } | undefined;
    const verifier = decryptJson<string | null>(row?.verifierEnc ?? null, null);
    if (!verifier) throw new Error("OAuth verifier not found");
    return verifier;
  }

  invalidateCredentials(scope: "all" | "client" | "tokens"): void {
    if (scope === "tokens") {
      updateServer(this.serverId, { oauthTokenEnc: null });
    } else if (scope === "client") {
      updateServer(this.serverId, {
        oauthClientInfoEnc: null,
        oauthTokenEnc: null,
      });
    } else {
      updateServer(this.serverId, {
        oauthClientInfoEnc: null,
        oauthTokenEnc: null,
      });
    }
  }

  getAuthorizationUrl(): URL | null {
    return this.authorizationUrl;
  }
}

export function deleteOAuthFlow(state: string): void {
  getDb().prepare("DELETE FROM oauth_flows WHERE state = ?").run(state);
}

export function clearOAuthFlowsForServer(serverId: string): void {
  getDb().prepare("DELETE FROM oauth_flows WHERE serverId = ?").run(serverId);
}
