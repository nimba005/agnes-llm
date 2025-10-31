// lib/fetchPage.ts
import "server-only";

export async function fetchAndExtract(url: string): Promise<{ title: string; text: string; }> {
  // dynamic imports so build never evaluates these in Edge/SSG
  const { JSDOM } = await import("jsdom");
  const { Readability } = await import("@mozilla/readability");

  const res = await fetch(url, { headers: { "User-Agent": "AGNES-LLM-Analyzer/1.0" }});
  if (!res.ok) throw new Error(`Fetch failed ${res.status} ${url}`);
  const html = await res.text();

  const dom = new JSDOM(html, { url });
  const doc = dom.window.document;
  const reader = new Readability(doc);
  const article = reader.parse();

  const title = article?.title || (doc.querySelector("title")?.textContent ?? url);
  const text = (article?.textContent ?? doc.body?.textContent ?? "").trim();

  if (!text) throw new Error(`No readable text at ${url}`);
  return { title, text };
}
