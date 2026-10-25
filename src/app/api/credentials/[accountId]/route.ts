import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthzError, RateLimitError, ValidationError } from "@/lib/authz/errors";
import { vaultFieldSchema } from "@/lib/domain/validation";
import { revealCredential } from "@/lib/vault/service";

const bodySchema = z.object({
  field: vaultFieldSchema,
  action: z.enum(["view", "copy"]),
});

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ accountId: string }> },
) {
  const headers = { "Cache-Control": "no-store" };
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "The request was rejected." }, { status: 403, headers });
  }
  const { accountId } = await context.params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose a credential field." }, { status: 400, headers });
  }

  try {
    const revealed = await revealCredential(accountId, parsed.data.field, parsed.data.action);
    return NextResponse.json(revealed, { headers });
  } catch (error) {
    const status =
      error instanceof AuthzError
        ? error.status
        : error instanceof RateLimitError
          ? 429
          : error instanceof ValidationError
            ? 400
            : 500;
    const message =
      status === 500 ? "The credential could not be opened." : error instanceof Error ? error.message : "The credential could not be opened.";
    return NextResponse.json({ error: message }, { status, headers });
  }
}
