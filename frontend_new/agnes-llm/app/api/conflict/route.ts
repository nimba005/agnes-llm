export const runtime = "nodejs";        // use Node, not Edge
export const dynamic = "force-dynamic"; // never try to pre-render
export const revalidate = 0;            // no ISR for an API route

import { NextResponse } from "next/server";
import { z } from "zod";
import { fetchAndExtract } from "@/lib/fetchPage";
import { createEmbedding, chatJSON } from "@/lib/openai";
import { chunkText } from "@/lib/chunk";
import { cosine } from "@/lib/cosine";

const BodySchema = z.object({
  urls: z.array(z.string().url()).min(2).max(8),
});

type DocSummary = {
  url: string;
  title: string;
  summary: string;
  key_points: string[];
  embedding: number[];
};

type PairAnalysis = {
  a_url: string;
  b_url: string;
  relation: "aligned" | "partial_conflict" | "conflict" | "unclear";
  confidence: number; // 0..1
  rationale: string;
  conflicting_statements?: { from_a: string; from_b: string }[];
  similarity: number; // cosine similarity of embeddings
};

export async function POST(req: Request) {
  try {
    const { urls } = BodySchema.parse(await req.json());

    const raw = await Promise.all(urls.map(async (u) => {
      const { title, text } = await fetchAndExtract(u);
      return { url: u, title, text };
    }));

    const docs: DocSummary[] = [];
    for (const item of raw) {
      const chunks = chunkText(item.text, 3500);
      const merged = chunks.length === 1 ? chunks[0] : chunks.map((c, i) => `Section ${i+1}:\n${c}`).join("\n\n");

      const sum = await chatJSON<{ summary: string; key_points: string[] }>([
        {
          role: "system",
          content: "You are an analyst. Return concise JSON only.",
        },
        {
          role: "user",
          content: `Summarize the following document in 6-10 sentences and extract 6-12 key points that can be compared with other staff documents. Respond as JSON with fields { "summary": string, "key_points": string[] }.\n\nTitle: ${item.title}\nURL: ${item.url}\n\nContent:\n${merged}`,
        }
      ], "DocSummary");

      const embedding = await createEmbedding(sum.key_points.join("\n"));
      docs.push({
        url: item.url,
        title: item.title,
        summary: sum.summary,
        key_points: sum.key_points,
        embedding,
      });
    }

    const pairs: PairAnalysis[] = [];
    for (let i = 0; i < docs.length; i++) {
      for (let j = i + 1; j < docs.length; j++) {
        const A = docs[i], B = docs[j];
        const sim = cosine(A.embedding, B.embedding);

        const analysis = await chatJSON<{
          relation: "aligned"|"partial_conflict"|"conflict"|"unclear";
          confidence: number;
          rationale: string;
          conflicting_statements?: { from_a: string; from_b: string }[];
        }>([
          { role: "system", content: "You judge agreement vs contradiction between two staff documents. Output JSON only." },
          {
            role: "user",
            content: `
              Compare two staff documents and decide if they are aligned, in partial conflict, or in conflict.
              Return JSON with:
              {
                "relation": "aligned"|"partial_conflict"|"conflict"|"unclear",
                "confidence": 0..1,
                "rationale": string,
                "conflicting_statements": [{"from_a": string, "from_b": string}]
              }

              DOC A (title: ${A.title}, url: ${A.url})
              - Key points:
              ${A.key_points.map(p=>`• ${p}`).join("\n")}

              DOC B (title: ${B.title}, url: ${B.url})
              - Key points:
              ${B.key_points.map(p=>`• ${p}`).join("\n")}

              Be specific and evidence-based.
            `
          }
        ], "PairAnalysis");

        pairs.push({
          a_url: A.url,
          b_url: B.url,
          relation: analysis.relation,
          confidence: Math.max(0, Math.min(1, analysis.confidence)),
          rationale: analysis.rationale,
          conflicting_statements: analysis.conflicting_statements,
          similarity: sim,
        });
      }
    }

    const counts = {
      aligned: pairs.filter(p=>p.relation==="aligned").length,
      partial_conflict: pairs.filter(p=>p.relation==="partial_conflict").length,
      conflict: pairs.filter(p=>p.relation==="conflict").length,
      unclear: pairs.filter(p=>p.relation==="unclear").length,
    };

    return NextResponse.json({
      docs: docs.map(d => ({
        url: d.url,
        title: d.title,
        summary: d.summary,
        key_points: d.key_points,
      })),
      pairs,
      overview: counts,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "Unknown error" }, { status: 400 });
  }
}
