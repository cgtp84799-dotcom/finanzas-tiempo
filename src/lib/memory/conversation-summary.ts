import { GoogleGenerativeAI } from "@google/generative-ai";
import type { SupabaseClient } from "@supabase/supabase-js";

const apiKey = process.env.GEMINI_API_KEY || "";
const SUMMARY_MODEL = process.env.GEMINI_MEMORY_MODEL || "gemini-2.5-flash-lite";

/**
 * Cuántos mensajes recientes se mandan en bruto a Gemini.
 * Más allá de eso, se usa el resumen.
 */
export const ROLLING_WINDOW = 8;

/**
 * Cada cuántos mensajes nuevos se actualiza el resumen.
 */
export const SUMMARIZE_EVERY = 12;

/**
 * Cargar el contexto de la conversación para mandar a Gemini:
 *  - El resumen acumulado (si existe)
 *  - Los últimos N mensajes en bruto
 */
export async function loadConversationContext(
  supabase: SupabaseClient,
  conversationId: string
): Promise<{
  summary: string | null;
  recentMessages: { role: "user" | "assistant"; content: string }[];
  totalMessages: number;
}> {
  // Resumen actual
  const { data: conv } = await supabase
    .from("conversations")
    .select("summary, message_count")
    .eq("id", conversationId)
    .single();

  // Últimos mensajes (sin contar los de role='system' que son los resúmenes)
  const { data: msgs } = await supabase
    .from("chat_messages")
    .select("role, content, created_at")
    .eq("conversation_id", conversationId)
    .in("role", ["user", "assistant"])
    .order("created_at", { ascending: false })
    .limit(ROLLING_WINDOW);

  const recentMessages = ((msgs || []) as Array<{ role: string; content: string }>)
    .reverse()
    .map((m) => ({
      role: (m.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
      content: m.content,
    }));

  return {
    summary: conv?.summary || null,
    recentMessages,
    totalMessages: conv?.message_count || 0,
  };
}

/**
 * Generar/actualizar el resumen de una conversación.
 * Solo se llama cuando ya hay suficientes mensajes que comprimir.
 *
 * Estrategia: tomar el resumen previo + los mensajes que están JUSTO ANTES
 * de la ventana rodante, y comprimir todo en un nuevo resumen <= 250 tokens.
 */
export async function updateConversationSummary(
  supabase: SupabaseClient,
  conversationId: string
): Promise<{ updated: boolean }> {
  if (!apiKey) return { updated: false };

  // Cuántos mensajes hay
  const { count } = await supabase
    .from("chat_messages")
    .select("*", { count: "exact", head: true })
    .eq("conversation_id", conversationId)
    .in("role", ["user", "assistant"]);

  if (!count || count < ROLLING_WINDOW + 4) {
    // No hay suficiente para comprimir
    return { updated: false };
  }

  // Resumen previo
  const { data: conv } = await supabase
    .from("conversations")
    .select("summary")
    .eq("id", conversationId)
    .single();

  const previousSummary = conv?.summary || "";

  // Mensajes a comprimir = todos los que están ANTES de los últimos ROLLING_WINDOW
  const toCompressLimit = count - ROLLING_WINDOW;

  const { data: oldMsgs } = await supabase
    .from("chat_messages")
    .select("role, content")
    .eq("conversation_id", conversationId)
    .in("role", ["user", "assistant"])
    .order("created_at", { ascending: true })
    .limit(toCompressLimit);

  if (!oldMsgs || oldMsgs.length === 0) return { updated: false };

  const transcript = (oldMsgs as Array<{ role: string; content: string }>)
    .map((m) => `${m.role === "assistant" ? "Mayordomo" : "Usuario"}: ${m.content}`)
    .join("\n");

  const prompt = `Vas a actualizar el resumen de una conversación entre un usuario y su asistente personal de finanzas y tiempo (llamado Mayordomo).

RESUMEN PREVIO (lo que ya se sabía de turnos anteriores):
${previousSummary || "(no hay resumen previo, esta es la primera vez)"}

MENSAJES NUEVOS A INCORPORAR AL RESUMEN:
${transcript}

INSTRUCCIONES:
1. Escribe un resumen NUEVO en español que cubra lo importante del resumen previo + los mensajes nuevos.
2. Máximo 250 palabras. Mejor si son menos.
3. Enfócate en: temas hablados, decisiones tomadas, datos compartidos, problemas pendientes, hilos abiertos.
4. NO repitas hechos ya guardados como memorias del usuario (eso va por otro lado).
5. Escribe en tercera persona ("el usuario preguntó...", "Mayordomo registró...").
6. Tono neutral, sin adjetivos innecesarios.

Devuelve SOLO el texto del resumen nuevo, sin comillas ni etiquetas.`;

  try {
    const genai = new GoogleGenerativeAI(apiKey);
    const model = genai.getGenerativeModel({
      model: SUMMARY_MODEL,
      generationConfig: { temperature: 0.4, maxOutputTokens: 500 },
    });
    const result = await model.generateContent(prompt);
    const newSummary = result.response.text().trim();

    if (!newSummary || newSummary.length < 10) return { updated: false };

    await supabase
      .from("conversations")
      .update({ summary: newSummary })
      .eq("id", conversationId);

    return { updated: true };
  } catch (err) {
    console.error("Error generando resumen:", err);
    return { updated: false };
  }
}

/**
 * Decidir si se debe actualizar el resumen en este turno.
 */
export function shouldUpdateSummary(messageCount: number): boolean {
  if (messageCount < ROLLING_WINDOW + 4) return false;
  return messageCount % SUMMARIZE_EVERY === 0;
}
