import { NextResponse } from "next/server";
import { AuthzError } from "@/lib/authz/errors";
import { buildAccountCsv } from "@/lib/reports/summary";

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

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "The request was rejected." }, { status: 403 });
  }
  try {
    const csv = await buildAccountCsv();
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=\"instaops-accounts.csv\"",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const status = error instanceof AuthzError ? error.status : 500;
    const message = error instanceof AuthzError ? error.message : "The export could not be prepared.";
    return NextResponse.json({ error: message }, { status });
  }
}
