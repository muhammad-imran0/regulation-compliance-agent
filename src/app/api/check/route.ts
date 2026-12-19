import { NextResponse } from "next/server";
import { z } from "zod";
import { OpenAiClient } from "@/lib/llm";
import { runCheck } from "@/pipeline";

export const runtime = "nodejs";

const BodySchema = z.object({ material: z.string().trim().min(1).max(5000) });

/** POST { material } -> CheckReport */
export async function POST(req: Request) {
  const body = BodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Send { material: string } (1 to 5000 characters)." }, { status: 400 });

  try {
    return NextResponse.json(await runCheck(new OpenAiClient(), body.data.material));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
