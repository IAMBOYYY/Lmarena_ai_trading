import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveServerKeys } from "@/lib/key-headers";

export const dynamic = "force-dynamic";

const schema = z.object({
  provider: z.enum(["gemini", "groq", "openrouter", "openai"]),
  key: z.string().optional(),
});

const FALLBACK_MODELS: Record<"gemini" | "groq" | "openrouter" | "openai", { id: string; label: string }[]> = {
  gemini: [
    { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash (Free Tier)" },
    { id: "gemini-2.0-flash-lite", label: "Gemini 2.0 Flash Lite (Fast)" },
    { id: "gemini-1.5-flash", label: "Gemini 1.5 Flash" },
    { id: "gemini-1.5-pro", label: "Gemini 1.5 Pro" },
  ],
  groq: [
    { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B Versatile (Free)" },
    { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant (Ultra Fast)" },
    { id: "mixtral-8x7b-32768", label: "Mixtral 8x7B 32K" },
    { id: "gemma2-9b-it", label: "Gemma 2 9B IT" },
  ],
  openrouter: [
    { id: "meta-llama/llama-3.3-70b-instruct:free", label: "Llama 3.3 70B Instruct (Free)" },
    { id: "google/gemini-2.0-flash-exp:free", label: "Gemini 2.0 Flash Exp (Free)" },
    { id: "deepseek/deepseek-r1:free", label: "DeepSeek R1 (Free)" },
    { id: "qwen/qwen-2.5-72b-instruct:free", label: "Qwen 2.5 72B Instruct (Free)" },
  ],
  openai: [
    { id: "gpt-4o-mini", label: "GPT-4o Mini (Fast & Low Cost)" },
    { id: "gpt-4o", label: "GPT-4o" },
    { id: "o3-mini", label: "o3-mini (Reasoning)" },
  ],
};

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, models: [], message: "Invalid provider." }, { status: 400 });
    }

    const { provider, key: overrideKey } = parsed.data;
    const serverKeys = resolveServerKeys(req);
    const keyMap = {
      gemini: overrideKey?.trim() || serverKeys.geminiApiKey,
      groq: overrideKey?.trim() || serverKeys.groqApiKey,
      openrouter: overrideKey?.trim() || serverKeys.openrouterApiKey,
      openai: overrideKey?.trim() || serverKeys.openaiApiKey,
    };
    const apiKey = keyMap[provider];

    if (!apiKey) {
      return NextResponse.json({
        ok: false,
        source: "fallback",
        models: FALLBACK_MODELS[provider],
        message: "No API key provided — showing popular default models.",
      });
    }

    try {
      if (provider === "gemini") {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
          { signal: AbortSignal.timeout(5500), cache: "no-store" }
        );
        if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
        const data = (await res.json()) as {
          models?: { name: string; displayName?: string; supportedGenerationMethods?: string[] }[];
        };
        const models = (data.models ?? [])
          .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
          .map((m) => ({
            id: m.name.replace(/^models\//, ""),
            label: m.displayName || m.name.replace(/^models\//, ""),
          }))
          .slice(0, 40);
        if (models.length > 0) {
          return NextResponse.json({ ok: true, source: "live", models, message: `Fetched ${models.length} Gemini models.` });
        }
      } else {
        const url =
          provider === "groq"
            ? "https://api.groq.com/openai/v1/models"
            : provider === "openrouter"
            ? "https://openrouter.ai/api/v1/models"
            : "https://api.openai.com/v1/models";

        const res = await fetch(url, {
          signal: AbortSignal.timeout(5500),
          cache: "no-store",
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { data?: { id: string; name?: string }[] };
        let list = (data.data ?? []).map((m) => ({ id: m.id, label: m.name || m.id }));

        // Prioritize free models for OpenRouter & chat models for OpenAI
        if (provider === "openrouter") {
          const free = list.filter((m) => m.id.includes(":free"));
          const paid = list.filter((m) => !m.id.includes(":free")).slice(0, 25);
          list = [...free.slice(0, 35), ...paid];
        } else if (provider === "openai") {
          list = list.filter((m) => /^(gpt-|o1|o3|o4)/.test(m.id)).slice(0, 30);
        } else {
          list = list.slice(0, 35);
        }

        if (list.length > 0) {
          return NextResponse.json({ ok: true, source: "live", models: list, message: `Fetched ${list.length} models from ${provider}.` });
        }
      }
    } catch (err) {
      return NextResponse.json({
        ok: false,
        source: "fallback",
        models: FALLBACK_MODELS[provider],
        message: `Live model fetch failed (${err instanceof Error ? err.message : "network restricted"}) — showing curated models you can still select manually.`,
      });
    }

    return NextResponse.json({
      ok: false,
      source: "fallback",
      models: FALLBACK_MODELS[provider],
      message: "Showing curated default models.",
    });
  } catch {
    return NextResponse.json({ ok: false, models: [], message: "Request failed." }, { status: 500 });
  }
}
