const API = "https://api.elevenlabs.io/v1";
const DEFAULT_VOICE = process.env.ELEVENLABS_VOICE_ID ?? "JBFqnCBsd6RMkjVDRZzb"; // "George" - calm narrator
const MODEL = process.env.ELEVENLABS_MODEL_ID ?? "eleven_turbo_v2_5";

export function elevenlabsConfigured() {
  return !!process.env.ELEVENLABS_API_KEY;
}

export async function synthesizeVoice(
  text: string
): Promise<{ audioBase64: string; mime: string } | null> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return null;

  const resp = await fetch(`${API}/text-to-speech/${DEFAULT_VOICE}`, {
    method: "POST",
    headers: {
      "xi-api-key": key,
      "content-type": "application/json",
      accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id: MODEL,
      voice_settings: { stability: 0.45, similarity_boost: 0.75 },
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`ElevenLabs ${resp.status}: ${errText.slice(0, 200)}`);
  }

  const buf = Buffer.from(await resp.arrayBuffer());
  return { audioBase64: buf.toString("base64"), mime: "audio/mpeg" };
}
