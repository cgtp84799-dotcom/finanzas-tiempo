import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getModel } from "@/lib/gemini/client";
import { getMonthRange, getDayRange } from "@/lib/utils";

export const runtime = "nodejs";
export const maxDuration = 60;

interface ChatRequest {
  message: string;
  history: { role: "user" | "assistant"; content: string }[];
}

export async function POST(req: NextRequest) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { message, history }: ChatRequest = await req.json();
    if (!message?.trim()) {
      return NextResponse.json({ error: "Mensaje vacío" }, { status: 400 });
    }

    // Guardar mensaje del usuario
    await supabase.from("chat_messages").insert({
      user_id: user.id,
      role: "user",
      content: message,
    });

    // Cargar contexto del usuario para la IA
    const { data: profile } = await supabase
      .from("profiles")
      .select("currency, full_name, timezone")
      .eq("id", user.id)
      .single();

    const { data: categories } = await supabase
      .from("categories")
      .select("id, name, type")
      .eq("user_id", user.id);

    const now = new Date();
    const contextNote = `\n\n[CONTEXTO DEL USUARIO]
Fecha y hora actual: ${now.toISOString()}
Moneda: ${profile?.currency || "COP"}
Nombre: ${profile?.full_name || "usuario"}
Categorías disponibles: ${(categories || []).map((c) => `${c.name} (${c.type})`).join(", ")}`;

    const model = getModel();
    const chat = model.startChat({
      history: history.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
    });

    let result = await chat.sendMessage(message + contextNote);

    // Loop para procesar function calls (hasta 5 vueltas)
    for (let i = 0; i < 5; i++) {
      const response = result.response;
      const calls = response.functionCalls();
      if (!calls || calls.length === 0) break;

      const functionResponses = await Promise.all(
        calls.map(async (call) => {
          const fnResult = await executeFn(
            call.name,
            call.args as Record<string, unknown>,
            user.id,
            supabase
          );
          return {
            functionResponse: {
              name: call.name,
              response: fnResult,
            },
          };
        })
      );

      result = await chat.sendMessage(functionResponses);
    }

    const reply = result.response.text() || "Listo.";

    // Guardar respuesta
    await supabase.from("chat_messages").insert({
      user_id: user.id,
      role: "assistant",
      content: reply,
    });

    return NextResponse.json({ reply });
  } catch (err) {
    console.error("Error en /api/chat:", err);
    return NextResponse.json(
      { error: "Error procesando el mensaje", reply: "Hubo un problema, ¿puedes intentar de nuevo?" },
      { status: 500 }
    );
  }
}

// ============================================================
// EJECUTORES DE LAS HERRAMIENTAS
// ============================================================
type SupabaseClient = ReturnType<typeof createClient>;

async function executeFn(
  name: string,
  args: Record<string, unknown>,
  userId: string,
  supabase: SupabaseClient
): Promise<Record<string, unknown>> {
  try {
    switch (name) {
      case "registrar_gasto":
        return await registrarTransaccion("expense", args, userId, supabase);
      case "registrar_ingreso":
        return await registrarTransaccion("income", args, userId, supabase);
      case "crear_tarea":
        return await crearTarea(args, userId, supabase);
      case "crear_evento":
        return await crearEvento(args, userId, supabase);
      case "crear_meta":
        return await crearMeta(args, userId, supabase);
      case "consultar_finanzas":
        return await consultarFinanzas(args, userId, supabase);
      case "consultar_agenda":
        return await consultarAgenda(args, userId, supabase);
      default:
        return { ok: false, error: `Función desconocida: ${name}` };
    }
  } catch (err) {
    console.error(`Error ejecutando ${name}:`, err);
    return { ok: false, error: (err as Error).message };
  }
}

async function registrarTransaccion(
  type: "expense" | "income",
  args: Record<string, unknown>,
  userId: string,
  supabase: SupabaseClient
) {
  const amount = Number(args.amount);
  const description = (args.description as string) || "";
  const categoryName = (args.category as string) || (type === "expense" ? "Otros gastos" : "Otros ingresos");
  const date = parseDate(args.date as string | undefined);

  // Buscar la categoría por nombre y tipo
  const { data: category } = await supabase
    .from("categories")
    .select("id, name")
    .eq("user_id", userId)
    .eq("type", type)
    .ilike("name", categoryName)
    .single();

  let categoryId = category?.id;

  // Si no existe, intenta encontrar "Otros gastos" / "Otros ingresos" como fallback
  if (!categoryId) {
    const fallbackName = type === "expense" ? "Otros gastos" : "Otros ingresos";
    const { data: fb } = await supabase
      .from("categories")
      .select("id")
      .eq("user_id", userId)
      .eq("type", type)
      .eq("name", fallbackName)
      .single();
    categoryId = fb?.id;
  }

  const { data, error } = await supabase
    .from("transactions")
    .insert({
      user_id: userId,
      category_id: categoryId,
      type,
      amount,
      description,
      date: date.toISOString(),
      source: "chat",
    })
    .select()
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, transaction_id: data.id, amount, category: category?.name || categoryName };
}

async function crearTarea(
  args: Record<string, unknown>,
  userId: string,
  supabase: SupabaseClient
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

async function crearEvento(
  args: Record<string, unknown>,
  userId: string,
  supabase: SupabaseClient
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

async function crearMeta(
  args: Record<string, unknown>,
  userId: string,
  supabase: SupabaseClient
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

async function consultarFinanzas(
  args: Record<string, unknown>,
  userId: string,
  supabase: SupabaseClient
) {
  const period = (args.period as string) || "month";
  const type = (args.type as string) || "all";

  let start: Date, end: Date;
  const now = new Date();

  if (period === "today") ({ start, end } = getDayRange(now));
  else if (period === "week") {
    start = new Date(now);
    start.setDate(now.getDate() - 7);
    end = now;
  } else if (period === "year") {
    start = new Date(now.getFullYear(), 0, 1);
    end = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
  } else ({ start, end } = getMonthRange(now));

  const { data: txs } = await supabase
    .from("transactions")
    .select("type, amount, description, date, category:categories(name)")
    .eq("user_id", userId)
    .gte("date", start.toISOString())
    .lte("date", end.toISOString())
    .order("date", { ascending: false });

  const transactions = txs || [];
  const incomes = transactions.filter((t) => t.type === "income");
  const expenses = transactions.filter((t) => t.type === "expense");
  const totalIncome = incomes.reduce((s, t) => s + Number(t.amount), 0);
  const totalExpense = expenses.reduce((s, t) => s + Number(t.amount), 0);

  // Por categoría
  const byCategory: Record<string, number> = {};
  for (const t of expenses) {
    type CategoryRel = { name?: string } | { name?: string }[] | null | undefined;
    const catRaw = (t as { category?: CategoryRel }).category;
    const catName = Array.isArray(catRaw)
      ? catRaw[0]?.name || "Sin categoría"
      : catRaw?.name || "Sin categoría";
    byCategory[catName] = (byCategory[catName] || 0) + Number(t.amount);
  }

  return {
    ok: true,
    period,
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

async function consultarAgenda(
  args: Record<string, unknown>,
  userId: string,
  supabase: SupabaseClient
) {
  const period = (args.period as string) || "today";
  const include = (args.include as string) || "all";

  const now = new Date();
  let start: Date, end: Date;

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
      .select("title, due_date, priority, status")
      .eq("user_id", userId)
      .neq("status", "completed")
      .order("due_date", { ascending: true })
      .limit(10);
    result.tasks = tasks || [];
  }

  if (include === "events" || include === "all") {
    const { data: events } = await supabase
      .from("events")
      .select("title, start_time, end_time, type, location")
      .eq("user_id", userId)
      .gte("start_time", start.toISOString())
      .lte("start_time", end.toISOString())
      .order("start_time", { ascending: true });
    result.events = events || [];
  }

  return result;
}

function parseDate(input: string | undefined): Date {
  if (!input || input === "now") return new Date();
  const d = new Date(input);
  if (isNaN(d.getTime())) return new Date();
  return d;
}
