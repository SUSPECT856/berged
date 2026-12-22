import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const { messages } = await req.json();
    if (!Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json({ error: "Mesaj bulunamadı." }, { status: 400 });
    }

    const endpoint = process.env.PLUSON_MODEL_URL;
    if (!endpoint) {
      return NextResponse.json(
        { error: "Model bağlantısı henüz ayarlanmamış. PLUSON_MODEL_URL ortam değişkeni gerekli." },
        { status: 503 }
      );
    }

    const baseUrl = endpoint.replace(/\/$/, "");
    const response = await fetch(baseUrl + "/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.PLUSON_MODEL_TOKEN
          ? { Authorization: "Bearer " + process.env.PLUSON_MODEL_TOKEN }
          : {}),
      },
      body: JSON.stringify({ messages }),
      signal: AbortSignal.timeout(120000),
    });

    const data = await response.json();
    if (!response.ok) {
      return NextResponse.json(
        { error: data.error || data.detail || "Model yanıt veremedi." },
        { status: response.status }
      );
    }
    return NextResponse.json({ reply: data.reply });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Beklenmeyen sunucu hatası." },
      { status: 500 }
    );
  }
}
