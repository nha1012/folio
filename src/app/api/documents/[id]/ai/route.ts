import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { aiSettings, documents, workspaces } from "@/db/schema";
import { requireAuth } from "@/lib/api-helpers";

const aiRequestSchema = z.object({
  mode: z.enum(["ask", "edit"]).default("ask"),
  useWebSearch: z.boolean().default(false),
  currentHtml: z.string().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(20000),
      })
    )
    .min(1)
    .max(20),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const owned = await db
    .select({ doc: documents })
    .from(documents)
    .innerJoin(workspaces, eq(documents.workspaceId, workspaces.id))
    .where(and(eq(documents.id, id), eq(workspaces.userId, user.id)))
    .get();

  if (!owned) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const settings = await db
    .select()
    .from(aiSettings)
    .where(eq(aiSettings.userId, user.id))
    .get();

  const apiKey = settings?.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
  const model = settings?.geminiModel || "gemini-3.5-flash-lite";

  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Chưa cấu hình Gemini API Key. Vào Settings → AI để thêm key (miễn phí tại aistudio.google.com/apikey).",
        code: "MISSING_API_KEY",
      },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = aiRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid AI request payload." },
      { status: 400 }
    );
  }

  const { mode, useWebSearch, messages } = parsed.data;
  const htmlSource = parsed.data.currentHtml ?? owned.doc.htmlContent;
  const plainText = owned.doc.plainText || "";

  const systemInstruction =
    mode === "edit"
      ? `You are Folio's built-in HTML Document Editor AI.
The user is editing an HTML document titled "${owned.doc.title}".

CURRENT HTML SOURCE:
\`\`\`html
${htmlSource.slice(0, 90000)}
\`\`\`

INSTRUCTIONS:
- Apply the user's requested edit cleanly while preserving existing design quality, interactivity, Tailwind/Chart.js/CSS, and original content unless asked to change it.
- Return a concise 1–2 sentence summary of what you changed (in the user's language), followed by the COMPLETE updated HTML document inside a single \`\`\`html ... \`\`\` fenced code block starting with <!DOCTYPE html> and ending with </html>.
- Never omit unchanged sections with placeholders like "<!-- rest of code -->". Always output the complete working HTML.`
      : `You are Folio's built-in AI Knowledge Assistant.
The user is viewing an HTML document titled "${owned.doc.title}".

DOCUMENT CONTENT (extracted text):
${plainText.slice(0, 50000)}

INSTRUCTIONS:
- Answer concisely, practically, and directly based on this document (and Google Search if enabled).
- Reply in the same language as the user's message (default Vietnamese if the document is in Vietnamese).
- Use clean bullet points and short paragraphs for high scannability.`;

  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const geminiPayload: Record<string, unknown> = {
    system_instruction: {
      parts: [{ text: systemInstruction }],
    },
    contents,
    generationConfig: {
      temperature: mode === "edit" ? 0.35 : 0.65,
      maxOutputTokens: mode === "edit" ? 16384 : 4096,
    },
  };

  if (useWebSearch) {
    geminiPayload.tools = [{ google_search: {} }];
  }

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(geminiPayload),
      }
    );

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg =
        data?.error?.message || `Gemini API returned HTTP ${res.status}`;
      return NextResponse.json({ error: msg }, { status: res.status >= 400 && res.status < 500 ? res.status : 502 });
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const fullText = parts
      .map((p: { text?: string }) => p.text || "")
      .join("\n")
      .trim();

    if (!fullText) {
      return NextResponse.json(
        { error: "Gemini returned an empty response." },
        { status: 502 }
      );
    }

    let proposedHtml: string | null = null;
    let reply = fullText;

    if (mode === "edit") {
      const htmlBlockMatch = fullText.match(/```html\s*([\s\S]*?)```/i);
      if (htmlBlockMatch && htmlBlockMatch[1]) {
        proposedHtml = htmlBlockMatch[1].trim();
        reply = fullText.replace(/```html\s*[\s\S]*?```/i, "").trim() || "Đã tạo bản HTML cập nhật — bấm Apply to Document để áp dụng.";
      } else if (/<!doctype html>/i.test(fullText) && /<\/html>/i.test(fullText)) {
        const start = fullText.search(/<!doctype html>/i);
        const end = fullText.toLowerCase().lastIndexOf("</html>") + 7;
        proposedHtml = fullText.slice(start, end).trim();
        reply = "Đã tạo bản HTML cập nhật — bấm Apply to Document để áp dụng.";
      }
    }

    return NextResponse.json({
      reply,
      proposedHtml,
      model,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to reach Gemini API." },
      { status: 502 }
    );
  }
}
