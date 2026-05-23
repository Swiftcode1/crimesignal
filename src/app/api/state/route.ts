import { NextResponse } from "next/server";
import { snapshot } from "@/lib/store";
import { apifyConfigured } from "@/lib/integrations/apify";
import { openaiConfigured } from "@/lib/integrations/openai";
import { elevenlabsConfigured } from "@/lib/integrations/elevenlabs";
import { scalekitConfigured } from "@/lib/integrations/scalekit";

export async function GET() {
  return NextResponse.json({
    ...snapshot(),
    integrations: {
      apify: apifyConfigured(),
      openai: openaiConfigured(),
      elevenlabs: elevenlabsConfigured(),
      scalekit: await scalekitConfigured(),
    },
  });
}
