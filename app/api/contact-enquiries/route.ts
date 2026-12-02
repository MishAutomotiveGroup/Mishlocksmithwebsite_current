import { getDb } from "@/db";
import { contactEnquiries } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const input = await request.json() as Record<string, unknown>;
    if (String(input.website ?? "")) return Response.json({ submitted: true });
    const name = String(input.name ?? "").trim();
    const email = String(input.email ?? "").trim().toLowerCase();
    const phone = String(input.phone ?? "").trim();
    const message = String(input.message ?? "").trim();
    const quoteReference = Number(input.quoteReference);
    if (!name || name.length > 100) throw new Error("Enter your name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error("Enter a valid email address.");
    if (!message || message.length > 3000) throw new Error("Enter your enquiry.");
    await getDb().insert(contactEnquiries).values({
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      name,
      email,
      phone: phone || null,
      message,
      quoteReference: Number.isInteger(quoteReference) && quoteReference > 0 ? quoteReference : null,
      sourcePage: String(input.sourcePage ?? "website").slice(0, 100),
      status: "new",
    });
    return Response.json({ submitted: true }, { status: 201 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Unable to send your enquiry." }, { status: 400 });
  }
}
