export type SupportedLanguage = "en" | "te" | "hi-Latn";

export const SUPPORTED_LANGUAGES: Array<{
  code: SupportedLanguage;
  label: string;
  nativeLabel: string;
  example: string;
}> = [
  {
    code: "en",
    label: "English",
    nativeLabel: "English",
    example: "Two universes were approaching destruction.",
  },
  {
    code: "te",
    label: "Telugu",
    nativeLabel: "తెలుగు",
    example: "రెండు విశ్వాలు వినాశనం వైపు దూసుకెళ్తున్నాయి.",
  },
  {
    code: "hi-Latn",
    label: "Roman Hindi",
    nativeLabel: "Roman Hindi (Hinglish)",
    example: "Do universes tabahi ki taraf badh rahe the.",
  },
];

export function normalizeLanguage(raw?: string | null): SupportedLanguage {
  const val = (raw || "").trim();
  if (val === "te") return "te";
  if (val === "hi-Latn" || val.toLowerCase() === "roman hindi" || val.toLowerCase() === "hinglish") {
    return "hi-Latn";
  }
  return "en";
}

export function getLanguageLabel(raw?: string | null): string {
  const norm = normalizeLanguage(raw);
  return SUPPORTED_LANGUAGES.find((l) => l.code === norm)?.nativeLabel ?? "English";
}

export function buildLanguagePromptDirective(raw?: string | null): string {
  const lang = normalizeLanguage(raw);
  if (lang === "te") {
    return [
      "STRICT OUTPUT LANGUAGE: Telugu (తెలుగు లిపి).",
      "- Write EVERY story title, chapter heading, narration paragraph, character motivation, description, image caption, and comic dialogue strictly in natural Telugu Unicode script.",
      "- Preserve proper character names (e.g., Spider-Man, Wolverine, Arjun) and specific user-defined fictional terms cleanly without corrupting them.",
      "- NEVER output Chinese, Japanese, Korean, or Devanagari characters.",
    ].join("\n");
  }
  if (lang === "hi-Latn") {
    return [
      "STRICT OUTPUT LANGUAGE: Roman Hindi (Hinglish in Latin alphabet ONLY).",
      "- Write EVERY story title, chapter heading, narration paragraph, character description, image caption, and comic dialogue in natural conversational Roman Hindi (e.g. 'Do universes tabahi ki taraf badh rahe the.').",
      "- STRICTLY use the Latin script (A-Z, a-z). Do NOT switch to Devanagari Hindi script (हिंदी) anywhere.",
      "- Keep proper character names and fictional terms intact. NEVER output Chinese, Japanese, or Korean characters.",
    ].join("\n");
  }
  return [
    "STRICT OUTPUT LANGUAGE: Natural Editorial English.",
    "- Write ALL story prose, chapter headings, character roles, image captions, and comic dialogues in vivid, polished English.",
    "- Keep proper character names and user-supplied fictional terminology unchanged.",
    "- NEVER output Chinese, Japanese, or Korean characters.",
  ].join("\n");
}
