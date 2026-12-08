import { requestIsSameOrigin } from "@/lib/admin-auth";
import { LOCKOUT_COVERAGE_UNAVAILABLE } from "@/lib/lockout-coverage";
import { checkLockoutCoverage, LockoutCoverageError } from "@/lib/lockout-coverage-server";

export async function POST(request: Request) {
  if (!requestIsSameOrigin(request)) {
    return Response.json({ error: "Invalid request." }, { status: 403 });
  }
  const body: { placeId?: unknown; sessionToken?: unknown } | null = await request.json().catch(() => null);
  const sessionToken = typeof body?.sessionToken === "string" && /^[A-Za-z0-9-]{16,128}$/.test(body.sessionToken)
    ? body.sessionToken
    : undefined;
  try {
    const result = await checkLockoutCoverage(body?.placeId, sessionToken);
    const coverage = result.covered ? { covered: true, location: result.location, driveSeconds: result.driveSeconds } : result;
    return Response.json(coverage, { headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) {
    if (cause instanceof LockoutCoverageError) return Response.json({ error: cause.message }, { status: cause.status });
    return Response.json({ error: LOCKOUT_COVERAGE_UNAVAILABLE }, { status: 502 });
  }
}
