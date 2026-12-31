/** POST /api/auth/login  Body: { password } */
import { isCorrectPassword, startSession } from "@/server/auth";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  const password = typeof body?.password === "string" ? body.password : "";

  if (!password || !isCorrectPassword(password)) {
    // Slow down password guessing.
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return Response.json({ error: "Wrong password" }, { status: 401 });
  }

  await startSession();
  return Response.json({ ok: true });
}
