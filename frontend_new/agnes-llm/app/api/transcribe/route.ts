// app/api/transcribe/route.ts
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

import { NextResponse } from "next/server";
import OpenAI from "openai";

export async function POST(req: Request) {
  try {
    // 1) Ensure API key exists at runtime (not at module load)
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Missing OPENAI_API_KEY in environment." },
        { status: 500 }
      );
    }

    // 2) Read multipart/form-data exactly once
    const formData = await req.formData();

    // Accept the file under "file" (common) or "audio" (fallback)
    let file = formData.get("file") as File | null;
    if (!file) file = formData.get("audio") as File | null;
    if (!file) {
      return NextResponse.json(
        { error: "No audio file found in form-data. Use field name 'file' (or 'audio')." },
        { status: 400 }
      );
    }

    // Optional params
    const language = (formData.get("language") as string) || undefined; // e.g. "en"
    const prompt = (formData.get("prompt") as string) || undefined;

    // 3) Create the OpenAI client inside the handler
    const openai = new OpenAI({ apiKey });

    // 4) Call Whisper (or switch to a newer transcribe model if you prefer)
    //    Note: SDK accepts a Node File/Blob directly.
    const resp = await openai.audio.transcriptions.create({
      file,                       // the uploaded file from form-data
      model: "whisper-1",         // you can change to another model if desired
      response_format: "json",    // "json" | "verbose_json" | "text" | "srt" | "vtt"
      temperature: 0,             // optional
      language,                   // optional user-specified language
      prompt,                     // optional biasing prompt
    });

    // 5) Return normalized output
    // resp typically includes { text: string, ... } for "json" format
    return NextResponse.json(
      {
        ok: true,
        text: (resp as any).text ?? "",
        raw: resp, // keep for debugging; remove if you want a slimmer payload
      },
      { status: 200 }
    );
  } catch (e: any) {
    // Surface a clear error
    return NextResponse.json(
      { error: e?.message ?? "Unknown error in /api/transcribe" },
      { status: 500 }
    );
  }
}
