import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { gemini, MODEL_NAME, tools, buildSystemPrompt } from "@/lib/gemini/client";
import { getMonthRange, getDayRange } from "@/lib/utils";
import {
  loadMemoryContext,
  saveMemory,
  shouldExtractMemories,
  extractAndSaveMemories,
} from "@/lib/memory";
import {
  loadConversationContext,
  shouldUpdateSummary,
  updateConversationSummary,
} from "@/lib/memory/conversation-summary";
import type { MemoryCategory } from "@/types";

export const runtime = "nodejs";
export const maxDuration = 60;

interface ChatRequest {
  message: string;
  conversation_id?: string;
}

// ============================================================
// POST /api/chat - streaming
// ============================================================
export async function POST(req: NextRequest) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body: ChatRequest;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Body inválido" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const message = body.message?.trim();
  if (!message) {
    return new Response(JSON.stringify({ error: "Mensaje vacío" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 1) Conversación activa (la última con actividad <24h, o nueva)
  let conversationId = body.conversation_id;
  if (!conversationId) {
    const { data: convId, error: convErr } = await supabase.rpc(
      "get_or_create_active_conversation",
      { p_user_id: user.id }
    );
    if (convErr || !convId) {
      console.error("Error creando conversación:", convErr);
      return new Response(JSON.stringify({ error: "No pude iniciar la conversación" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
    conversationId = convId as string;
  }

  // 2) Guardar mensaje del usuario
  await supabase.from("chat_messages").insert({
    user_id: user.id,
    conversation_id: conversationId,
    role: "user",
    content: message,
  });

  // 3) Cargar perfil + memorias + contexto de la conversación
  const [{ data: profile }, memoryBlock, convContext, { data: categories }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("currency, full_name, timezone, monthly_salary")
        .eq("id", user.id)
        .single(),
      loadMemoryContext(supabase, user.id),
      loadConversationContext(supabase, conversationId),
      supabase
        .from("categories")
        .select("id, name, type")
        .eq("user_id", user.id),
    ]);

  const now = new Date();
  const tz = profile?.timezone || "America/Bogota";
  const todayIso = now.toLocaleString("es-CO", { timeZone: tz, dateStyle: "full", timeStyle: "short" });
  const monthLabel = now.toLocaleString("es-CO", { timeZone: tz, month: "long", year: "numeric" });

  const systemPrompt = buildSystemPrompt({
    fullName: profile?.full_name || null,
    currency: profile?.currency || "COP",
    timezone: tz,
    monthlySalary: profile?.monthly_salary || 0,
    memoryBlock,
    todayIso,
    monthLabel,
  });

  // Sumar el resumen de la conversación si existe
  let extraContext = "";
  if (convContext.summary) {
    extraContext += `\n\nRESUMEN DE LO QUE LLEVAMOS HABLANDO EN ESTA CONVERSACIÓN:\n${convContext.summary}`;
  }
  if (categories && categories.length > 0) {
    const expCats = categories.filter((c) => c.type === "expense").map((c) => c.name).join(", ");
    const incCats = categories.filter((c) => c.type === "income").map((c) => c.name).join(", ");
    extraContext += `\n\nCATEGORÍAS QUE YA EXISTEN:\n  Gastos: ${expCats}\n  Ingresos: ${incCats}`;
  }

  // 4) Crear el modelo con system instruction (incluye memoria fresca)
  const model = gemini.getGenerativeModel({
    model: MODEL_NAME,
    tools: [{ functionDeclarations: tools }],
    systemInstruction: systemPrompt + extraContext,
  });
  const chat = model.startChat({
    history: convContext.recentMessages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    })),
  });

  // 5) Stream con manejo de function calls
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: Record<string, unknown>) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      // Helper para guardar la respuesta final
      let fullReply = "";
      const toolsUsed: Array<{ name: string; result: unknown }> = [];

      try {
        send("meta", { conversation_id: conversationId });

        // Vuelta 1: mandamos el mensaje del usuario
        let result = await chat.sendMessage(message);

        // Loop de function calls (máx 5 vueltas para evitar bucles)
        for (let i = 0; i < 5; i++) {
          const calls = result.response.functionCalls();
          if (!calls || calls.length === 0) break;

          // Ejecutar todas las funciones en paralelo
          const fnResponses = await Promise.all(
            calls.map(async (call) => {
              const fnResult = await executeFn(
                call.name,
                (call.args as Record<string, unknown>) || {},
                user.id,
                supabase
              );
              toolsUsed.push({ name: call.name, result: fnResult });
              send("tool", { name: call.name, args: call.args, result: fnResult });
              return {
                functionResponse: {
                  name: call.name,
                  response: fnResult as object,
                },
              };
            })
          );

          // Mandar respuestas de función a Gemini para que continúe
          result = await chat.sendMessage(fnResponses);
        }

        // 6) Streaming final del texto de respuesta
        // Como ya tenemos la respuesta final del loop, la simulamos en chunks
        // pero es la única manera limpia con function calling.
        // Si quieres true streaming, puede hacerse con sendMessageStream una vez
        // ya no haya function calls; lo dejamos como mejora futura.
        const finalText = result.response.text() || "Listo.";
        fullReply = finalText;

        // Streamear en chunks pequeños para feel responsivo
        const words = finalText.split(/(\s+)/);
        for (const w of words) {
          send("delta", { text: w });
          await new Promise((r) => setTimeout(r, 12));
        }

        send("done", { reply: finalText });

        // 7) Guardar respuesta del asistente
        await supabase.from("chat_messages").insert({
          user_id: user.id,
          conversation_id: conversationId,
          role: "assistant",
          content: fullReply,
          metadata: toolsUsed.length > 0 ? { tools: toolsUsed } : null,
        });

        // 8) Tareas en background: extraer memorias y actualizar resumen
        // No bloqueamos la respuesta al usuario
        Promise.resolve().then(async () => {
          try {
            // Recargar contexto fresco para incluir el último intercambio
            const fresh = await loadConversationContext(supabase, conversationId!);

            if (shouldExtractMemories(fresh.totalMessages)) {
              const recent = fresh.recentMessages.map((m) => ({
                role: m.role,
                content: m.content,
              }));
              await extractAndSaveMemories(supabase, user.id, recent);
            }

            if (shouldUpdateSummary(fresh.totalMessages)) {
              await updateConversationSummary(supabase, conversationId!);
            }
          } catch (err) {
            console.error("Background tasks error:", err);
          }
        });
      } catch (err) {
        console.error("Error en /api/chat:", err);
        send("error", {
          message:
            err instanceof Error ? err.message : "Error procesando el mensaje",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

// ============================================================
// EJECUTORES DE LAS HERRAMIENTAS
// ============================================================
type SBClient = ReturnType<typeof createClient>;

async function executeFn(
  name: string,
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
): Promise<Record<string, unknown>> {
  try {
    switch (name) {
      case "registrar_gasto":
        return await registrarTransaccion("expense", args, userId, supabase);
      case "registrar_ingreso":
        return await registrarTransaccion("income", args, userId, supabase);
      case "actualizar_transaccion":
        return await actualizarTransaccion(args, userId, supabase);
      case "eliminar_transaccion":
        return await eliminarTransaccion(args, userId, supabase);
      case "buscar_transacciones":
        return await buscarTransacciones(args, userId, supabase);
      case "crear_tarea":
        return await crearTarea(args, userId, supabase);
      case "completar_tarea":
        return await completarTarea(args, userId, supabase);
      case "crear_evento":
        return await crearEvento(args, userId, supabase);
      case "crear_meta":
        return await crearMeta(args, userId, supabase);
      case "consultar_finanzas":
        return await consultarFinanzas(args, userId, supabase);
      case "consultar_agenda":
        return await consultarAgenda(args, userId, supabase);
      case "registrar_memoria":
        return await registrarMemoria(args, userId, supabase);
      default:
        return { ok: false, error: `Función desconocida: ${name}` };
    }
  } catch (err) {
    console.error(`Error ejecutando ${name}:`, err);
    return { ok: false, error: (err as Error).message };
  }
}

// ----- Categorías: helper para crear si no existe -----
async function ensureCategory(
  supabase: SBClient,
  userId: string,
  categoryName: string,
  type: "expense" | "income"
): Promise<{ id: string; name: string; created: boolean } | null> {
  if (!categoryName?.trim()) return null;

  const cleanName = categoryName.trim();

  // Buscar existente (case-insensitive)
  const { data: existing } = await supabase
    .from("categories")
    .select("id, name")
    .eq("user_id", userId)
    .eq("type", type)
    .ilike("name", cleanName)
    .limit(1)
    .maybeSingle();

  if (existing) return { id: existing.id, name: existing.name, created: false };

  // Crear nueva con icono y color basados en el nombre
  const { icon, color } = guessCategoryStyle(cleanName, type);
  const { data: created, error } = await supabase
    .from("categories")
    .insert({
      user_id: userId,
      name: cleanName,
      type,
      icon,
      color,
    })
    .select("id, name")
    .single();

  if (error || !created) {
    console.error("No pude crear categoría:", error);
    return null;
  }

  return { id: created.id, name: created.name, created: true };
}

function guessCategoryStyle(
  name: string,
  type: "expense" | "income"
): { icon: string; color: string } {
  const n = name.toLowerCase();
  // Mapeo común
  const map: Array<{ keys: string[]; icon: string; color: string }> = [
    { keys: ["mercado", "super", "supermercado", "compras"], icon: "🛒", color: "#3ecf8e" },
    { keys: ["comida", "restaurante", "almuerzo", "cena", "desayuno", "café"], icon: "🍔", color: "#f5a623" },
    { keys: ["transporte", "uber", "gasolina", "taxi", "bus", "metro"], icon: "🚗", color: "#3ecf8e" },
    { keys: ["hogar", "casa", "arriendo", "renta", "servicios"], icon: "🏠", color: "#7c5cff" },
    { keys: ["salud", "medicina", "doctor", "farmacia"], icon: "💊", color: "#06b6d4" },
    { keys: ["educación", "estudio", "curso", "libro"], icon: "📚", color: "#8b5cf6" },
    { keys: ["entretenimiento", "cine", "netflix", "spotify", "juego"], icon: "🎬", color: "#ef4444" },
    { keys: ["mascota", "perro", "gato", "veterinario"], icon: "🐶", color: "#f59e0b" },
    { keys: ["ropa", "vestuario", "zapatos"], icon: "👕", color: "#ec4899" },
    { keys: ["diezmo", "iglesia", "ofrenda"], icon: "⛪", color: "#c4a574" },
    { keys: ["regalo", "cumpleaños"], icon: "🎁", color: "#ec4899" },
    { keys: ["viaje", "vacaciones", "vuelo"], icon: "✈️", color: "#06b6d4" },
    { keys: ["salario", "sueldo", "nómina"], icon: "💼", color: "#3ecf8e" },
    { keys: ["freelance", "extra", "proyecto"], icon: "💻", color: "#7c5cff" },
  ];

  for (const m of map) {
    if (m.keys.some((k) => n.includes(k))) return { icon: m.icon, color: m.color };
  }
  return type === "income"
    ? { icon: "✨", color: "#3ecf8e" }
    : { icon: "💸", color: "#7c5cff" };
}

// ----- registrar transacción -----
async function registrarTransaccion(
  type: "expense" | "income",
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  const amount = Number(args.amount);
  if (!amount || amount <= 0) {
    return { ok: false, error: "Monto inválido" };
  }
  const description = (args.description as string) || "";
  const categoryName =
    (args.category as string) ||
    (type === "expense" ? "Otros gastos" : "Otros ingresos");
  const date = parseDate(args.date as string | undefined);

  const cat = await ensureCategory(supabase, userId, categoryName, type);

  const { data, error } = await supabase
    .from("transactions")
    .insert({
      user_id: userId,
      category_id: cat?.id || null,
      type,
      amount,
      description,
      date: date.toISOString(),
      source: "chat",
    })
    .select()
    .single();

  if (error) return { ok: false, error: error.message };
  return {
    ok: true,
    transaction_id: data.id,
    amount,
    category: cat?.name || categoryName,
    category_created: cat?.created || false,
  };
}

// ----- actualizar transacción -----
async function actualizarTransaccion(
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  const id = args.transaction_id as string;
  if (!id) return { ok: false, error: "Falta transaction_id" };

  const updates: Record<string, unknown> = {};
  if (args.amount !== undefined) updates.amount = Number(args.amount);
  if (args.description !== undefined) updates.description = args.description;
  if (args.date !== undefined) updates.date = parseDate(args.date as string).toISOString();

  // Si cambian categoría, hay que resolverla
  if (args.category) {
    const { data: tx } = await supabase
      .from("transactions")
      .select("type")
      .eq("id", id)
      .eq("user_id", userId)
      .single();
    if (tx) {
      const cat = await ensureCategory(
        supabase,
        userId,
        args.category as string,
        tx.type as "expense" | "income"
      );
      if (cat) updates.category_id = cat.id;
    }
  }

  const { data, error } = await supabase
    .from("transactions")
    .update(updates)
    .eq("id", id)
    .eq("user_id", userId)
    .select()
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, transaction_id: data.id, updated: Object.keys(updates) };
}

// ----- eliminar transacción -----
async function eliminarTransaccion(
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  const id = args.transaction_id as string;
  if (!id) return { ok: false, error: "Falta transaction_id" };

  const { data, error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .select()
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, deleted: data };
}

// ----- buscar transacciones -----
async function buscarTransacciones(
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  const q = (args.query as string) || "";
  const cat = (args.category as string) || "";
  const type = (args.type as string) || "";
  const daysBack = Number(args.days_back) || 30;
  const limit = Math.min(Number(args.limit) || 5, 20);

  const since = new Date();
  since.setDate(since.getDate() - daysBack);

  let query = supabase
    .from("transactions")
    .select("id, type, amount, description, date, category:categories(name)")
    .eq("user_id", userId)
    .gte("date", since.toISOString())
    .order("date", { ascending: false })
    .limit(limit);

  if (q) query = query.ilike("description", `%${q}%`);
  if (type === "expense" || type === "income") query = query.eq("type", type);

  const { data, error } = await query;
  if (error) return { ok: false, error: error.message };

  let results = data || [];
  if (cat) {
    results = results.filter((r: { category?: { name?: string } | { name?: string }[] | null }) => {
      const c = r.category;
      const name = Array.isArray(c) ? c[0]?.name : c?.name;
      return name?.toLowerCase().includes(cat.toLowerCase());
    });
  }

  return {
    ok: true,
    count: results.length,
    transactions: results.map((r) => ({
      id: r.id,
      type: r.type,
      amount: r.amount,
      description: r.description,
      date: r.date,
      category: Array.isArray(r.category) ? r.category[0]?.name : (r.category as { name?: string } | null)?.name,
    })),
  };
}

// ----- crear tarea -----
async function crearTarea(
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  const { data, error } = await supabase
    .from("tasks")
    .insert({
      user_id: userId,
      title: args.title,
      description: args.description || null,
      due_date: args.due_date ? parseDate(args.due_date as string).toISOString() : null,
      priority: (args.priority as string) || "medium",
      estimated_minutes: args.estimated_minutes || null,
      source: "chat",
    })
    .select()
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, task_id: data.id, title: data.title };
}

// ----- completar tarea -----
async function completarTarea(
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  let id = args.task_id as string | undefined;

  if (!id && args.title_search) {
    const { data: found } = await supabase
      .from("tasks")
      .select("id")
      .eq("user_id", userId)
      .neq("status", "completed")
      .ilike("title", `%${args.title_search}%`)
      .order("due_date", { ascending: true })
      .limit(1)
      .maybeSingle();
    id = found?.id;
  }

  if (!id) return { ok: false, error: "No encontré la tarea" };

  const { data, error } = await supabase
    .from("tasks")
    .update({ status: "completed", completed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId)
    .select()
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, task_id: data.id, title: data.title };
}

// ----- crear evento -----
async function crearEvento(
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  const start = parseDate(args.start_time as string);
  const end = parseDate(args.end_time as string);

  const { data, error } = await supabase
    .from("events")
    .insert({
      user_id: userId,
      title: args.title,
      description: args.description || null,
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      type: (args.type as string) || "event",
      location: args.location || null,
      source: "chat",
    })
    .select()
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, event_id: data.id, title: data.title };
}

// ----- crear meta -----
async function crearMeta(
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  const { data, error } = await supabase
    .from("goals")
    .insert({
      user_id: userId,
      name: args.name,
      target_amount: Number(args.target_amount),
      deadline: args.deadline || null,
      description: args.description || null,
    })
    .select()
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, goal_id: data.id, name: data.name };
}

// ----- consultar finanzas -----
async function consultarFinanzas(
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  const period = (args.period as string) || "month";
  const type = (args.type as string) || "all";
  const filterCategory = args.category as string | undefined;

  const now = new Date();
  let start: Date;
  let end: Date;

  switch (period) {
    case "today":
      ({ start, end } = getDayRange(now));
      break;
    case "yesterday": {
      const yesterday = new Date(now);
      yesterday.setDate(now.getDate() - 1);
      ({ start, end } = getDayRange(yesterday));
      break;
    }
    case "week":
      start = new Date(now);
      start.setDate(now.getDate() - 7);
      end = now;
      break;
    case "last_30_days":
      start = new Date(now);
      start.setDate(now.getDate() - 30);
      end = now;
      break;
    case "last_month": {
      const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      ({ start, end } = getMonthRange(lastMonth));
      break;
    }
    case "year":
      start = new Date(now.getFullYear(), 0, 1);
      end = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
      break;
    case "month":
    default:
      ({ start, end } = getMonthRange(now));
  }

  let query = supabase
    .from("transactions")
    .select("type, amount, description, date, category:categories(name)")
    .eq("user_id", userId)
    .gte("date", start.toISOString())
    .lte("date", end.toISOString())
    .order("date", { ascending: false });

  const { data: txs } = await query;
  let transactions = txs || [];

  if (filterCategory) {
    transactions = transactions.filter((t: { category?: { name?: string } | { name?: string }[] | null }) => {
      const c = t.category;
      const name = Array.isArray(c) ? c[0]?.name : c?.name;
      return name?.toLowerCase().includes(filterCategory.toLowerCase());
    });
  }

  const incomes = transactions.filter((t) => t.type === "income");
  const expenses = transactions.filter((t) => t.type === "expense");
  const totalIncome = incomes.reduce((s, t) => s + Number(t.amount), 0);
  const totalExpense = expenses.reduce((s, t) => s + Number(t.amount), 0);

  const byCategory: Record<string, number> = {};
  for (const t of expenses) {
    type CatRel = { name?: string } | { name?: string }[] | null | undefined;
    const catRaw = (t as { category?: CatRel }).category;
    const catName = Array.isArray(catRaw)
      ? catRaw[0]?.name || "Sin categoría"
      : catRaw?.name || "Sin categoría";
    byCategory[catName] = (byCategory[catName] || 0) + Number(t.amount);
  }

  // Días transcurridos del periodo (útil para "vas en X% del mes")
  const daysElapsed = Math.max(
    1,
    Math.ceil((Math.min(now.getTime(), end.getTime()) - start.getTime()) / 86400000)
  );
  const daysTotal = Math.max(
    1,
    Math.ceil((end.getTime() - start.getTime()) / 86400000)
  );

  return {
    ok: true,
    period,
    period_start: start.toISOString(),
    period_end: end.toISOString(),
    days_elapsed: daysElapsed,
    days_total: daysTotal,
    type,
    total_income: totalIncome,
    total_expense: totalExpense,
    balance: totalIncome - totalExpense,
    transaction_count: transactions.length,
    by_category: byCategory,
    recent: transactions.slice(0, 5).map((t) => ({
      type: t.type,
      amount: t.amount,
      description: t.description,
      date: t.date,
    })),
  };
}

// ----- consultar agenda -----
async function consultarAgenda(
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  const period = (args.period as string) || "today";
  const include = (args.include as string) || "all";

  const now = new Date();
  let start: Date;
  let end: Date;

  if (period === "tomorrow") {
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    ({ start, end } = getDayRange(tomorrow));
  } else if (period === "week") {
    start = now;
    end = new Date(now);
    end.setDate(now.getDate() + 7);
  } else {
    ({ start, end } = getDayRange(now));
  }

  const result: Record<string, unknown> = { ok: true, period };

  if (include === "tasks" || include === "all") {
    const { data: tasks } = await supabase
      .from("tasks")
      .select("id, title, due_date, priority, status")
      .eq("user_id", userId)
      .neq("status", "completed")
      .order("due_date", { ascending: true })
      .limit(10);
    result.tasks = tasks || [];
  }

  if (include === "events" || include === "all") {
    const { data: events } = await supabase
      .from("events")
      .select("id, title, start_time, end_time, type, location")
      .eq("user_id", userId)
      .gte("start_time", start.toISOString())
      .lte("start_time", end.toISOString())
      .order("start_time", { ascending: true });
    result.events = events || [];
  }

  return result;
}

// ----- registrar memoria -----
async function registrarMemoria(
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  const category = args.category as MemoryCategory;
  const fact = args.fact as string;

  const validCategories: MemoryCategory[] = [
    "identity",
    "financial",
    "preferences",
    "goals",
    "context",
    "relationships",
    "faith",
  ];

  if (!validCategories.includes(category)) {
    return { ok: false, error: `Categoría inválida: ${category}` };
  }
  if (!fact || fact.length < 5) {
    return { ok: false, error: "Hecho muy corto" };
  }

  const result = await saveMemory(supabase, userId, category, fact, "user_set");
  return result;
}

function parseDate(input: string | undefined): Date {
  if (!input || input === "now") return new Date();
  const d = new Date(input);
  if (isNaN(d.getTime())) return new Date();
  return d;
}
