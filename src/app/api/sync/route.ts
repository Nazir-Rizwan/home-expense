/**
 * POST /api/sync
 * Body: { since: number, ops: SyncOp[] }  ->  SyncResponse
 * See src/server/sync.ts for how it works.
 */
import { isAuthenticated } from "@/server/auth";
import { InvalidRowError, runSync } from "@/server/sync";
import { syncRequestSchema } from "@/lib/validation";

export async function POST(request: Request) {
  if (!(await isAuthenticated())) {
    return Response.json({ error: "Not logged in" }, { status: 401 });
  }

  const parsed = syncRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request", issues: parsed.error.issues.slice(0, 5) }, { status: 400 });
  }

  try {
    const result = await runSync(parsed.data.since, parsed.data.ops);
    return Response.json(result);
  } catch (error) {
    if (error instanceof InvalidRowError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    console.error("Sync failed", error);
    return Response.json({ error: "Server could not save your changes. Please try again." }, { status: 500 });
  }
}
