import { requireApiSession } from "@/lib/api-auth";
import { InputError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { listProviderModels } from "@/lib/llm";
import { isProviderId } from "@/lib/provider-meta";
import { getProviderSecret } from "@/lib/providers";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { hub } = await requireApiSession();
    const provider = new URL(request.url).searchParams.get("provider");
    if (!isProviderId(provider)) throw new InputError("Unknown provider");
    const apiKey = getProviderSecret(hub.id, provider);
    if (!apiKey) {
      throw new InputError("Add an API key for this provider first");
    }
    const models = await listProviderModels(provider, apiKey);
    return Response.json({ models });
  } catch (error) {
    return jsonError(error);
  }
}
