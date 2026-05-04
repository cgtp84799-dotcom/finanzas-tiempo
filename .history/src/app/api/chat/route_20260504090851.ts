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
import { computeAllocationProgress } from "@/lib/budget/templates";
import { getCurrentMonthTithe, markTithePaid } from "@/lib/tithe";
import type { MemoryCategory, BudgetRule } from "@/types";

export const runtime = "nodejs";
export const maxDuration = 60;

interface ChatRequest {
  message: string;
  conversation_id?: string;
}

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

  let conversationId = body.conversation_id;
  if (!conversationId) {
    const { data: convId, error: convErr } = await supabase.rpc(
      "get_or_create_active_conversation",
      { p_user_id: user.id }
    );
    if (convErr || !convId) {
      return new Response(JSON.stringify({ error: "No pude iniciar la conversación" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
    conversationId = convId as string;
  }

  await supabase.from("chat_messages").insert({
    user_id: user.id,
    conversation_id: conversationId,
    role: "user",
    content: message,
  });

  const [
    { data: profile },
    memoryBlock,
    convContext,
    { data: categories },
    { data: activeRule },
    titheCurrent,
    { data: monthTxs },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "currency, full_name, timezone, monthly_salary, tithe_enabled, tithe_percentage, tithe_base, church_name, budget_rule_id"
      )
      .eq("id", user.id)
      .single(),
    loadMemoryContext(supabase, user.id),
    loadConversationContext(supabase, conversationId),
    supabase.from("categories").select("id, name, type").eq("user_id", user.id),
    supabase
      .from("budget_rules")
      .select("*")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .maybeSingle(),
    getCurrentMonthTithe(supabase, user.id),
    supabase
      .from("transactions")
      .select("amount, type, category:categories(name)")
      .eq("user_id", user.id)
      .gte("date", new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString())
      .eq("type", "expense"),
  ]);

  const now = new Date();
  const tz = profile?.timezone || "America/Bogota";
  const todayIso = now.toLocaleString("es-CO", {
    timeZone: tz,
    dateStyle: "full",
    timeStyle: "short",
  });
  const monthLabel = now.toLocaleString("es-CO", {
    timeZone: tz,
    month: "long",
    year: "numeric",
  });

  // Construir resumen de presupuesto y diezmo para el prompt
  const spendingByCategory: Record<string, number> = {};
  for (const tx of (monthTxs || []) as Array<{
    amount: number;
    category: { name: string } | { name: string }[] | null;
  }>) {
    const cat = tx.category;
    const name = Array.isArray(cat) ? cat[0]?.name : cat?.name;
    if (!name) continue;
    spendingByCategory[name] = (spendingByCategory[name] || 0) + Number(tx.amount);
  }

  let budgetSummary: string | null = null;
  if (activeRule && profile?.monthly_salary) {
    const progress = computeAllocationProgress(
      activeRule as BudgetRule,
      Number(profile.monthly_salary),
      spendingByCategory,
      titheCurrent
        ? { due: titheCurrent.due_amount, paid: titheCurrent.paid_amount }
        : null
    );
    const lines = progress.map(
      (p) =>
        `  - ${p.allocation.label}: ${formatPesos(p.spent)} / ${formatPesos(
          p.budget
        )} (${Math.round(p.pct)}%)`
    );
    budgetSummary = `Regla: ${(activeRule as BudgetRule).name}\n${lines.join("\n")}`;
  }

  let titheSummary: string | null = null;
  if (profile?.tithe_enabled) {
    const due = titheCurrent?.due_amount || 0;
    const paid = titheCurrent?.paid_amount || 0;
    const pct = profile.tithe_percentage || 10;
    const base = profile.tithe_base === "net" ? "neto" : "bruto";
    const church = profile.church_name ? ` (${profile.church_name})` : "";
    titheSummary = `${pct}% del ${base}${church}. Mes en curso: debe ${formatPesos(
      due
    )}, entregado ${formatPesos(paid)}, restante ${formatPesos(Math.max(0, due - paid))}.`;
  }

  const systemPrompt = buildSystemPrompt({
    fullName: profile?.full_name || null,
    currency: profile?.currency || "COP",
    timezone: tz,
    monthlySalary: profile?.monthly_salary || 0,
    memoryBlock,
    todayIso,
    monthLabel,
    budgetSummary,
    titheSummary,
  });

  let extraContext = "";
  if (convContext.summary) {
    extraContext += `\n\nRESUMEN DE LO QUE LLEVAMOS HABLANDO:\n${convContext.summary}`;
  }
  if (categories && categories.length > 0) {
    const expCats = categories
      .filter((c) => c.type === "expense")
      .map((c) => c.name)
      .join(", ");
    const incCats = categories
      .filter((c) => c.type === "income")
      .map((c) => c.name)
      .join(", ");
    extraContext += `\n\nCATEGORÍAS QUE YA EXISTEN:\n  Gastos: ${expCats}\n  Ingresos: ${incCats}`;
  }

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

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: Record<string, unknown>) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      let fullReply = "";
      const toolsUsed: Array<{ name: string; result: unknown }> = [];

      try {
        send("meta", { conversation_id: conversationId });

        let result = await chat.sendMessage(message);

        for (let i = 0; i < 5; i++) {
          const calls = result.response.functionCalls();
          if (!calls || calls.length === 0) break;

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

          result = await chat.sendMessage(fnResponses);
        }

        const finalText = result.response.text() || "Listo.";
        fullReply = finalText;

        const words = finalText.split(/(\s+)/);
        for (const w of words) {
          send("delta", { text: w });
          await new Promise((r) => setTimeout(r, 12));
        }

        send("done", { reply: finalText });

        await supabase.from("chat_messages").insert({
          user_id: user.id,
          conversation_id: conversationId,
          role: "assistant",
          content: fullReply,
          metadata: toolsUsed.length > 0 ? { tools: toolsUsed } : null,
        });

        Promise.resolve().then(async () => {
          try {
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
          message: err instanceof Error ? err.message : "Error procesando el mensaje",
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
// EJECUTORES (Sprint 1 + Sprint 2)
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
      case "consultar_presupuesto":
        return await consultarPresupuesto(args, userId, supabase);
      case "consultar_diezmo":
        return await consultarDiezmo(args, userId, supabase);
      case "marcar_diezmo_pagado":
        return await marcarDiezmoPagado(args, userId, supabase);
      case "configurar_diezmo":
        return await configurarDiezmo(args, userId, supabase);
      default:
        return { ok: false, error: `Función desconocida: ${name}` };
    }
  } catch (err) {
    console.error(`Error ejecutando ${name}:`, err);
    return { ok: false, error: (err as Error).message };
  }
}

async function ensureCategory(
  supabase: SBClient,
  userId: string,
  categoryName: string,
  type: "expense" | "income"
): Promise<{ id: string; name: string; created: boolean } | null> {
  if (!categoryName?.trim()) return null;
  const cleanName = categoryName.trim();

  const { data: existing } = await supabase
    .from("categories")
    .select("id, name")
    .eq("user_id", userId)
    .eq("type", type)
    .ilike("name", cleanName)
    .limit(1)
    .maybeSingle();

  if (existing) return { id: existing.id, name: existing.name, created: false };

  const { icon, color } = guessCategoryStyle(cleanName, type);
  const { data: created, error } = await supabase
    .from("categories")
    .insert({ user_id: userId, name: cleanName, type, icon, color })
    .select("id, name")
    .single();

  if (error || !created) return null;
  return { id: created.id, name: created.name, created: true };
}

function guessCategoryStyle(
  name: string,
  type: "expense" | "income"
): { icon: string; color: string } {
  const n = name.toLowerCase();
  const map: Array<{ keys: string[]; icon: string; color: string }> = [
    { keys: ["mercado", "super", "supermercado", "compras"], icon: "🛒", color: "#3ecf8e" },
    { keys: ["comida", "restaurante", "almuerzo", "cena", "desayuno", "café"], icon: "🍔", color: "#f5a623" },
    { keys: ["transporte", "uber", "gasolina", "taxi", "bus", "metro"], icon: "🚗", color: "#3ecf8e" },
    { keys: ["hogar", "casa", "arriendo", "renta"], icon: "🏠", color: "#7c5cff" },
    { keys: ["servicios", "luz", "agua", "gas", "internet"], icon: "💡", color: "#06b6d4" },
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

async function registrarTransaccion(
  type: "expense" | "income",
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  const amount = Number(args.amount);
  if (!amount || amount <= 0) return { ok: false, error: "Monto inválido" };

  const description = (args.description as string) || "";
  const categoryName =
    (args.category as string) || (type === "expense" ? "Otros gastos" : "Otros ingresos");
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

  let titheInfo: { due: number; paid: number; pct: number } | null = null;
  if (type === "income") {
    const { data: profile } = await supabase
      .from("profiles")
      .select("tithe_enabled, tithe_percentage")
      .eq("id", userId)
      .single();
    if (profile?.tithe_enabled) {
      const tithe = await getCurrentMonthTithe(supabase, userId);
      titheInfo = {
        due: tithe?.due_amount || 0,
        paid: tithe?.paid_amount || 0,
        pct: profile.tithe_percentage || 10,
      };
    }
  }

  return {
    ok: true,
    transaction_id: data.id,
    amount,
    category: cat?.name || categoryName,
    category_created: cat?.created || false,
    tithe: titheInfo,
  };
}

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
    results = results.filter(
      (r: { category?: { name?: string } | { name?: string }[] | null }) => {
        const c = r.category;
        const name = Array.isArray(c) ? c[0]?.name : c?.name;
        return name?.toLowerCase().includes(cat.toLowerCase());
      }
    );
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
      category: Array.isArray(r.category)
        ? r.category[0]?.name
        : (r.category as { name?: string } | null)?.name,
    })),
  };
}

async function crearTarea(args: Record<string, unknown>, userId: string, supabase: SBClient) {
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

async function completarTarea(args: Record<string, unknown>, userId: string, supabase: SBClient) {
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

async function crearEvento(args: Record<string, unknown>, userId: string, supabase: SBClient) {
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

async function crearMeta(args: Record<string, unknown>, userId: string, supabase: SBClient) {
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

async function consultarFinanzas(
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  const period = (args.period as string) || "month";
  const filterCategory = args.category as string | undefined;

  const now = new Date();
  let start: Date;
  let end: Date;

  switch (period) {
    case "today":
      ({ start, end } = getDayRange(now));
      break;
    case "yesterday": {
      const y = new Date(now);
      y.setDate(now.getDate() - 1);
      ({ start, end } = getDayRange(y));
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
      const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      ({ start, end } = getMonthRange(lm));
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

  const { data: txs } = await supabase
    .from("transactions")
    .select("type, amount, description, date, category:categories(name)")
    .eq("user_id", userId)
    .gte("date", start.toISOString())
    .lte("date", end.toISOString())
    .order("date", { ascending: false });

  let transactions = txs || [];
  if (filterCategory) {
    transactions = transactions.filter(
      (t: { category?: { name?: string } | { name?: string }[] | null }) => {
        const c = t.category;
        const name = Array.isArray(c) ? c[0]?.name : c?.name;
        return name?.toLowerCase().includes(filterCategory.toLowerCase());
      }
    );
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

  const daysElapsed = Math.max(
    1,
    Math.ceil((Math.min(now.getTime(), end.getTime()) - start.getTime()) / 86400000)
  );
  const daysTotal = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86400000));

  return {
    ok: true,
    period,
    period_start: start.toISOString(),
    period_end: end.toISOString(),
    days_elapsed: daysElapsed,
    days_total: daysTotal,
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

async function consultarAgenda(args: Record<string, unknown>, userId: string, supabase: SBClient) {
  const period = (args.period as string) || "today";
  const include = (args.include as string) || "all";

  const now = new Date();
  let start: Date;
  let end: Date;

  if (period === "tomorrow") {
    const t = new Date(now);
    t.setDate(now.getDate() + 1);
    ({ start, end } = getDayRange(t));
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

async function registrarMemoria(
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  const category = args.category as MemoryCategory;
  const fact = args.fact as string;
  const valid: MemoryCategory[] = [
    "identity",
    "financial",
    "preferences",
    "goals",
    "context",
    "relationships",
    "faith",
  ];
  if (!valid.includes(category)) return { ok: false, error: `Categoría inválida` };
  if (!fact || fact.length < 5) return { ok: false, error: "Hecho muy corto" };

  const result = await saveMemory(supabase, userId, category, fact, "user_set");
  return result;
}

// ===== Sprint 2 =====
async function consultarPresupuesto(
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  const filter = (args.allocation as string)?.toLowerCase();

  const [{ data: profile }, { data: rule }, titheCurrent] = await Promise.all([
    supabase.from("profiles").select("monthly_salary").eq("id", userId).single(),
    supabase
      .from("budget_rules")
      .select("*")
      .eq("user_id", userId)
      .eq("is_active", true)
      .maybeSingle(),
    getCurrentMonthTithe(supabase, userId),
  ]);

  if (!rule) {
    return { ok: false, error: "No hay regla de presupuesto activa", has_rule: false };
  }
  if (!profile?.monthly_salary) {
    return {
      ok: false,
      error: "El usuario no ha configurado su salario mensual",
      has_salary: false,
    };
  }

  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const { data: txs } = await supabase
    .from("transactions")
    .select("amount, category:categories(name)")
    .eq("user_id", userId)
    .eq("type", "expense")
    .gte("date", monthStart.toISOString());

  const spendingByCategory: Record<string, number> = {};
  for (const t of (txs || []) as Array<{
    amount: number;
    category: { name: string } | { name: string }[] | null;
  }>) {
    const cat = t.category;
    const name = Array.isArray(cat) ? cat[0]?.name : cat?.name;
    if (!name) continue;
    spendingByCategory[name] = (spendingByCategory[name] || 0) + Number(t.amount);
  }

  const progress = computeAllocationProgress(
    rule as BudgetRule,
    Number(profile.monthly_salary),
    spendingByCategory,
    titheCurrent ? { due: titheCurrent.due_amount, paid: titheCurrent.paid_amount } : null
  );

  let filtered = progress;
  if (filter) {
    filtered = progress.filter((p) => p.allocation.label.toLowerCase().includes(filter));
  }

  return {
    ok: true,
    rule_name: (rule as BudgetRule).name,
    allocations: filtered.map((p) => ({
      label: p.allocation.label,
      type: p.allocation.type,
      percent_of_income: p.allocation.percent,
      budget: Math.round(p.budget),
      spent: Math.round(p.spent),
      remaining: Math.round(p.remaining),
      pct_used: Math.round(p.pct),
    })),
  };
}

async function consultarDiezmo(args: Record<string, unknown>, userId: string, supabase: SBClient) {
  const scope = (args.scope as string) || "current_month";

  const { data: profile } = await supabase
    .from("profiles")
    .select("tithe_enabled, tithe_percentage, tithe_base, church_name")
    .eq("id", userId)
    .single();

  if (!profile?.tithe_enabled) {
    return { ok: true, enabled: false, message: "El diezmo no está activo." };
  }

  if (scope === "year") {
    const year = new Date().getFullYear();
    const start = `${year}-01-01`;
    const { data: payments } = await supabase
      .from("tithe_payments")
      .select("*")
      .eq("user_id", userId)
      .gte("month", start)
      .order("month", { ascending: true });
    const totalDue = (payments || []).reduce(
      (s, p) => s + Number((p as { due_amount: number }).due_amount || 0),
      0
    );
    const totalPaid = (payments || []).reduce(
      (s, p) => s + Number((p as { paid_amount: number }).paid_amount || 0),
      0
    );
    return {
      ok: true,
      enabled: true,
      scope: "year",
      year,
      total_due: Math.round(totalDue),
      total_paid: Math.round(totalPaid),
      remaining: Math.round(totalDue - totalPaid),
      months: (payments || []).map((p) => ({
        month: (p as { month: string }).month,
        due: Math.round(Number((p as { due_amount: number }).due_amount)),
        paid: Math.round(Number((p as { paid_amount: number }).paid_amount)),
        is_complete: (p as { is_complete: boolean }).is_complete,
      })),
    };
  }

  const tithe = await getCurrentMonthTithe(supabase, userId);
  return {
    ok: true,
    enabled: true,
    scope: "current_month",
    percentage: profile.tithe_percentage,
    base: profile.tithe_base,
    church: profile.church_name,
    due: Math.round(tithe?.due_amount || 0),
    paid: Math.round(tithe?.paid_amount || 0),
    remaining: Math.round((tithe?.due_amount || 0) - (tithe?.paid_amount || 0)),
    is_complete: tithe?.is_complete || false,
  };
}

async function marcarDiezmoPagado(
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  let monthInput = (args.month as string) || "";
  let monthDate: string;

  if (monthInput) {
    if (/^\d{4}-\d{2}$/.test(monthInput)) {
      monthDate = `${monthInput}-01`;
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(monthInput)) {
      monthDate = monthInput.substring(0, 7) + "-01";
    } else {
      const d = parseDate(monthInput);
      monthDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
    }
  } else {
    const now = new Date();
    monthDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  }

  const amount = args.amount !== undefined ? Number(args.amount) : undefined;
  const paidTo = (args.paid_to as string) || null;
  const notes = (args.notes as string) || null;

  let finalPaidTo = paidTo;
  if (!finalPaidTo) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("church_name")
      .eq("id", userId)
      .single();
    finalPaidTo = profile?.church_name || null;
  }

  const result = await markTithePaid(supabase, userId, monthDate, amount, finalPaidTo, notes);
  if (!result.ok) return { ok: false, error: result.error };

  return {
    ok: true,
    month: monthDate,
    paid_amount: result.payment?.paid_amount,
    due_amount: result.payment?.due_amount,
    is_complete: result.payment?.is_complete,
    paid_to: result.payment?.paid_to,
  };
}

async function configurarDiezmo(
  args: Record<string, unknown>,
  userId: string,
  supabase: SBClient
) {
  const updates: Record<string, unknown> = {};

  if (typeof args.enabled === "boolean") updates.tithe_enabled = args.enabled;
  if (args.percentage !== undefined) {
    const pct = Number(args.percentage);
    if (pct < 0 || pct > 50) return { ok: false, error: "Porcentaje fuera de rango (0-50)" };
    updates.tithe_percentage = pct;
  }
  if (args.base) {
    const base = args.base as string;
    if (base !== "gross" && base !== "net") {
      return { ok: false, error: "base debe ser 'gross' o 'net'" };
    }
    updates.tithe_base = base;
  }
  if (args.church_name !== undefined) updates.church_name = args.church_name;

  if (Object.keys(updates).length === 0) {
    return { ok: false, error: "Nada que actualizar" };
  }

  const { data, error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", userId)
    .select("tithe_enabled, tithe_percentage, tithe_base, church_name")
    .single();

  if (error) return { ok: false, error: error.message };

  if (updates.tithe_enabled !== undefined || updates.tithe_percentage !== undefined) {
    await supabase.rpc("recalc_tithe_history", { p_user_id: userId });
  }

  return { ok: true, ...data };
}

function parseDate(input: string | undefined): Date {
  if (!input || input === "now") return new Date();
  const d = new Date(input);
  if (isNaN(d.getTime())) return new Date();
  return d;
}

function formatPesos(n: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(n);
}
