import { NextRequest, NextResponse } from "next/server";
import { addAudit, bump, getStore } from "@/lib/store";
import { synthesizeVoice } from "@/lib/integrations/elevenlabs";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ briefId: string }> }
) {
  const { briefId } = await params;
  const s = getStore();
  const brief = s.briefs.find((b) => b.id === briefId);
  if (!brief) return NextResponse.json({ error: "brief not found" }, { status: 404 });

  if (brief.voiceAudioUrl) {
    return NextResponse.json({ audioUrl: brief.voiceAudioUrl, cached: true });
  }

  try {
    const result = await synthesizeVoice(brief.voiceScript);
    if (!result) {
      return NextResponse.json(
        { error: "ElevenLabs not configured" },
        { status: 503 }
      );
    }
    const dataUrl = `data:${result.mime};base64,${result.audioBase64}`;
    brief.voiceAudioUrl = dataUrl;
    addAudit({
      actor: "system",
      actorType: "system",
      action: "voice.synthesize",
      target: brief.id,
      scalekitVerified: false,
      metadata: { unitId: brief.unitId, chars: brief.voiceScript.length },
    });
    bump();
    return NextResponse.json({ audioUrl: dataUrl, cached: false });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
