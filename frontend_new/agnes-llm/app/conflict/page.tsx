// app/conflict/page.tsx
"use client";

import { useState } from "react";

type DocOut = { url: string; title: string; summary: string; key_points: string[]; };
type PairOut = {
  a_url: string; b_url: string;
  relation: "aligned" | "partial_conflict" | "conflict" | "unclear";
  confidence: number; similarity: number;
  rationale: string;
  conflicting_statements?: { from_a: string; from_b: string }[];
};

export default function ConflictAnalyzerPage() {
  const [urls, setUrls] = useState<string>("https://example.com/a\nhttps://example.com/b");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<{
    docs: DocOut[];
    pairs: PairOut[];
    overview: Record<string, number>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setLoading(true); setError(null); setData(null);
    try {
      const lines = urls.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      const resp = await fetch("/api/conflict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ urls: lines }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || "Request failed");
      setData(json);
    } catch (e:any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const tagColor = (r: PairOut["relation"]) =>
    r==="aligned" ? "bg-green-100 text-green-800" :
    r==="partial_conflict" ? "bg-yellow-100 text-yellow-800" :
    r==="conflict" ? "bg-red-100 text-red-800" : "bg-gray-100 text-gray-800";

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      <h1 className="text-2xl font-bold">Conflict & Alignment Analyzer</h1>
      <p className="text-sm opacity-80">
        Paste 2–8 URLs (one per line). The tool will fetch the content, summarize each, and analyze pairwise alignment vs conflict.
      </p>

      <textarea
        className="w-full h-32 p-3 border rounded"
        value={urls}
        onChange={e=>setUrls(e.target.value)}
        placeholder="https://platform.hume.ai/evi/configs/doc1&#10;https://platform.hume.ai/evi/configs/doc2"
      />

      <button
        onClick={run}
        disabled={loading}
        className="px-4 py-2 rounded bg-black text-white disabled:opacity-60"
      >
        {loading ? "Analyzing..." : "Analyze"}
      </button>

      {error && <div className="p-3 rounded bg-red-50 text-red-700">{error}</div>}

      {data && (
        <div className="space-y-8">
          {/* Overview */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {Object.entries(data.overview).map(([k,v]) => (
              <div key={k} className="border rounded p-3">
                <div className="text-xs uppercase opacity-60">{k.replace("_"," ")}</div>
                <div className="text-2xl font-bold">{v}</div>
              </div>
            ))}
          </div>

          {/* Documents */}
          <section className="space-y-4">
            <h2 className="text-xl font-semibold">Documents</h2>
            {data.docs.map(d => (
              <div key={d.url} className="border rounded p-4 space-y-2">
                <a className="font-semibold underline" href={d.url} target="_blank" rel="noreferrer">{d.title}</a>
                <p className="text-sm">{d.summary}</p>
                <details>
                  <summary className="text-sm cursor-pointer">Key points</summary>
                  <ul className="list-disc pl-6 text-sm">
                    {d.key_points.map((p,i)=><li key={i}>{p}</li>)}
                  </ul>
                </details>
              </div>
            ))}
          </section>

          {/* Pairwise status view */}
          <section className="space-y-4">
            <h2 className="text-xl font-semibold">Pairwise Relations</h2>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left border-b">
                    <th className="p-2">Doc A</th>
                    <th className="p-2">Doc B</th>
                    <th className="p-2">Relation</th>
                    <th className="p-2">Confidence</th>
                    <th className="p-2">Similarity</th>
                    <th className="p-2">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {data.pairs.map((p, idx) => (
                    <tr key={idx} className="border-b align-top">
                      <td className="p-2"><a className="underline" href={p.a_url} target="_blank">{p.a_url}</a></td>
                      <td className="p-2"><a className="underline" href={p.b_url} target="_blank">{p.b_url}</a></td>
                      <td className="p-2">
                        <span className={`px-2 py-1 rounded text-xs ${tagColor(p.relation)}`}>
                          {p.relation.replace("_"," ")}
                        </span>
                      </td>
                      <td className="p-2">{(p.confidence*100).toFixed(0)}%</td>
                      <td className="p-2">{p.similarity.toFixed(2)}</td>
                      <td className="p-2">
                        <details>
                          <summary className="cursor-pointer">View rationale</summary>
                          <p className="mt-2">{p.rationale}</p>
                          {p.conflicting_statements && p.conflicting_statements.length > 0 && (
                            <>
                              <div className="mt-2 font-semibold">Conflicting statements</div>
                              <ul className="list-disc pl-6">
                                {p.conflicting_statements.map((c, i) => (
                                  <li key={i}><span className="font-semibold">A:</span> {c.from_a}<br/><span className="font-semibold">B:</span> {c.from_b}</li>
                                ))}
                              </ul>
                            </>
                          )}
                        </details>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
