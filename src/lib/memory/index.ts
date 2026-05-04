import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { UserMemory, MemoryCategory } from "@/types";

const apiKey = process.env.GEMINI_API_KEY || "";
const MEMORY_MODEL = process.env.GEMINI_MEMORY_MODEL || "gemini-2.5-flash-lite";

/**
 * Categorías de memoria con descripciones para el extractor.
 */
const CATEGORY_GUIDE: Record<MemoryCategory, string> = {
  identity: "Quién es la persona: nombre, edad, ocupación, ciudad, estado civil",
  financial: "Plata: salario, deudas, ahorros, ingresos extra, día de pago",
  preferences: "Cómo le gusta que le hablen, tono, formato, intereses, gustos",
  goals: "Lo que quiere lograr a futuro (financiero, personal, profesional)",
  context: "Situación actual: estudios, salud, proyectos en curso",
  relationships: "Familia, pareja, amigos cercanos, mascotas",
  faith: "Vida espiritual: religión, iglesia, prácticas, diezmo, fe",
};

/**
 * Cargar memorias relevantes del usuario para inyectar en el system prompt.
 * Retorna un texto formateado listo para pegar en el prompt.
 */
export async function loadMemoryContext(
  supabase: SupabaseClient,
  userId: string,
  maxItems = 25
): Promise<string> {
  const { data: memories } = await supabase
    .from("user_memories")
    .select("*")
    .eq("user_id", userId)
    .order("is_pinned", { ascending: false })
    .order("last_used_at", { ascending: false })
    .limit(maxItems);

  if (!memories || memories.length === 0) {
    return "(Aún no conozco al usuario. Cuando aprenda cosas relevantes, las recordaré.)";
  }

  // Agrupar por categoría
  const grouped: Partial<Record<MemoryCategory, string[]>> = {};
  for (const mem of memories as UserMemory[]) {
    if (!grouped[mem.category]) grouped[mem.category] = [];
    grouped[mem.category]!.push(mem.fact);
  }

  const labels: Record<MemoryCategory, string> = {
    identity: "Quién es",
    financial: "Plata",
    preferences: "Preferencias",
    goals: "Metas",
    context: "Contexto actual",
    relationships: "Relaciones",
    faith: "Fe",
  };

  const sections: string[] = [];
  for (const [cat, facts] of Object.entries(grouped)) {
    if (!facts || facts.length === 0) continue;
    const label = labels[cat as MemoryCategory] || cat;
    sections.push(`${label}:\n` + facts.map((f) => `  • ${f}`).join("\n"));
  }

  return sections.join("\n\n");
}

/**
 * Marcar memorias como recientemente usadas (para ranking de recencia).
 */
export async function touchMemories(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  await supabase
    .from("user_memories")
    .update({ last_used_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("is_pinned", true);
}

/**
 * Insertar una memoria explícita (desde tool call de la IA o desde UI).
 */
export async function saveMemory(
  supabase: SupabaseClient,
  userId: string,
  category: MemoryCategory,
  fact: string,
  source: "extracted" | "user_set" | "inferred" = "user_set"
): Promise<{ ok: boolean; id?: string; error?: string }> {
  // Evitar duplicados aproximados: si ya hay una memoria con texto muy similar, no insertar
  const { data: existing } = await supabase
    .from("user_memories")
    .select("id, fact")
    .eq("user_id", userId)
    .eq("category", category);

  if (existing) {
    const normalized = fact.toLowerCase().trim();
    for (const e of existing) {
      const en = (e.fact as string).toLowerCase().trim();
      if (en === normalized || (en.length > 10 && normalized.includes(en)) || (normalized.length > 10 && en.includes(normalized))) {
        // Es muy parecida, actualizar last_used_at en lugar de duplicar
        await supabase
          .from("user_memories")
          .update({ last_used_at: new Date().toISOString() })
          .eq("id", e.id);
        return { ok: true, id: e.id };
      }
    }
  }

  const { data, error } = await supabase
    .from("user_memories")
    .insert({ user_id: userId, category, fact, source })
    .select("id")
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, id: data.id };
}

/**
 * EXTRACTOR DE MEMORIAS
 *
 * Toma los últimos N mensajes de una conversación y le pide a Gemini-Flash-Lite
 * que extraiga hechos nuevos sobre el usuario que valga la pena recordar.
 *
 * Diseño:
 *  - Solo se llama cada 8-10 mensajes (no en cada turno) para ahorrar cuota.
 *  - Usa el modelo más barato (Flash-Lite).
 *  - Devuelve solo hechos NUEVOS y específicos, no resúmenes vagos.
 */
export async function extractAndSaveMemories(
  supabase: SupabaseClient,
  userId: string,
  recentMessages: { role: string; content: string }[]
): Promise<{ extracted: number }> {
  if (!apiKey) return { extracted: 0 };
  if (recentMessages.length < 4) return { extracted: 0 };

  // Cargar memorias actuales para que no extraiga duplicados
  const { data: currentMemories } = await supabase
    .from("user_memories")
    .select("category, fact")
    .eq("user_id", userId)
    .limit(50);

  const knownFacts = (currentMemories || [])
    .map((m: { category: string; fact: string }) => `[${m.category}] ${m.fact}`)
    .join("\n");

  const conversation = recentMessages
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join("\n");

  const prompt = `Tu trabajo es extraer hechos NUEVOS y ESPECÍFICOS sobre el usuario, basándote en su conversación reciente con un asistente.

CATEGORÍAS DISPONIBLES:
${Object.entries(CATEGORY_GUIDE).map(([k, v]) => `- ${k}: ${v}`).join("\n")}

LO QUE YA SÉ DEL USUARIO (NO repitas estos hechos):
${knownFacts || "(nada todavía)"}

CONVERSACIÓN RECIENTE:
${conversation}

REGLAS:
1. Extrae solo hechos del USUARIO mismo, no del asistente.
2. Cada hecho debe ser específico y útil para personalizar futuras respuestas.
3. Hechos genéricos como "le gusta gastar" NO sirven. "Gasta ~400k al mes en restaurantes" SÍ sirve.
4. Máximo 5 hechos. Si no hay nada nuevo importante, devuelve array vacío.
5. Escribe los hechos en tercera persona, en español, naturales.

Devuelve SOLO un JSON válido con la forma:
{ "memories": [ { "category": "...", "fact": "..." } ] }`;

  try {
    const genai = new GoogleGenerativeAI(apiKey);
    const model = genai.getGenerativeModel({
      model: MEMORY_MODEL,
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          type: SchemaType.OBJECT,
          properties: {
            memories: {
              type: SchemaType.ARRAY,
              items: {
                type: SchemaType.OBJECT,
                properties: {
                  category: { type: SchemaType.STRING },
                  fact: { type: SchemaType.STRING },
                },
                required: ["category", "fact"],
              },
            },
          },
          required: ["memories"],
        },
        temperature: 0.3,
      },
    });

    const result = await model.generateContent(prompt);
    const text = result.response.text();
    const parsed = JSON.parse(text) as { memories: Array<{ category: string; fact: string }> };

    let extracted = 0;
    for (const m of parsed.memories || []) {
      if (!m.category || !m.fact) continue;
      if (!Object.keys(CATEGORY_GUIDE).includes(m.category)) continue;

      const r = await saveMemory(
        supabase,
        userId,
        m.category as MemoryCategory,
        m.fact,
        "extracted"
      );
      if (r.ok) extracted++;
    }
    return { extracted };
  } catch (err) {
    console.error("Error extrayendo memorias:", err);
    return { extracted: 0 };
  }
}

/**
 * Decidir si se debe correr la extracción de memorias en este turno.
 * Para no consumir cuota gratis, solo cada 6 mensajes nuevos.
 */
export function shouldExtractMemories(messageCountInConversation: number): boolean {
  if (messageCountInConversation < 4) return false;
  return messageCountInConversation % 6 === 0;
}
