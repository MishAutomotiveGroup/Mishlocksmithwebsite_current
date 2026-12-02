import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingBlocks } from "@/db/schema";
import { getAdminApiSession, requestIsSameOrigin } from "@/lib/admin-auth";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!requestIsSameOrigin(request)) return Response.json({ error: "Invalid request." }, { status: 403 });
  const auth = await getAdminApiSession(); if (auth.response) return auth.response;
  const { id } = await context.params;
  await getDb().delete(bookingBlocks).where(eq(bookingBlocks.id, id));
  return Response.json({ deleted: true });
}
