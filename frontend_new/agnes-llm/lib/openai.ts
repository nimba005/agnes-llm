// lib/openai.ts
export const OPENAI_BASE_URL =
  process.env.OPENAI_BASE_URL || "https://api.openai.com";

export function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var: ${name}`);
  return v;
}

export async function createEmbedding(input: string) {
  const apiKey = requireEnv("OPENAI_API_KEY");
  const resp = await fetch(`${OPENAI_BASE_URL}/v1/embeddings`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "text-embedding-3-large",
      input,
    }),
  });
  if (!resp.ok) throw new Error(await resp.text());
  const data = await resp.json();
  return data.data[0].embedding as number[];
}

export async function chatJSON<T>(messages: { role: "system"|"user"|"assistant"; content: string }[], schemaName: string) {
  const apiKey = requireEnv("OPENAI_API_KEY");
  const resp = await fetch(`${OPENAI_BASE_URL}/v1/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages,
    }),
  });
  if (!resp.ok) throw new Error(await resp.text());
  const data = await resp.json();
  const text: string = data.choices?.[0]?.message?.content ?? "{}";
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`${schemaName} parse error: ${text}`);
  }
}
