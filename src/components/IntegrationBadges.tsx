"use client";

type Props = {
  integrations:
    | {
        apify: boolean;
        openai: boolean;
        elevenlabs: boolean;
        scalekit: boolean;
      }
    | undefined;
};

const ITEMS: { key: keyof NonNullable<Props["integrations"]>; label: string }[] =
  [
    { key: "apify", label: "Apify" },
    { key: "openai", label: "OpenAI" },
    { key: "scalekit", label: "Scalekit" },
    { key: "elevenlabs", label: "ElevenLabs" },
  ];

export default function IntegrationBadges({ integrations }: Props) {
  return (
    <div className="flex gap-2 items-center flex-wrap">
      {ITEMS.map((it) => {
        const live = integrations?.[it.key];
        return (
          <span
            key={it.key}
            className={`chip ${live ? "chip-ok" : "chip-warn"}`}
            title={
              live
                ? `${it.label} is configured and live`
                : `${it.label} key missing — running on fallback data`
            }
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: live ? "#34d399" : "#fbbf24",
                display: "inline-block",
              }}
            />
            {it.label}
          </span>
        );
      })}
    </div>
  );
}
