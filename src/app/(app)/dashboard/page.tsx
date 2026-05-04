import { createClient } from "@/lib/supabase/server";
import { formatMoney, getMonthRange, getDayRange } from "@/lib/utils";
import Link from "next/link";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  ArrowRight,
  MessageSquare,
  Plus,
  Church,
  PieChart,
} from "lucide-react";
import type { Transaction, Task, Event, Goal, BudgetRule } from "@/types";
import { computeAllocationProgress } from "@/lib/budget/templates";

export default async function DashboardPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "currency, full_name, monthly_salary, tithe_enabled, tithe_percentage, budget_rule_id"
    )
    .eq("id", user.id)
    .single();

  const currency = profile?.currency || "COP";
  const salary = Number(profile?.monthly_salary) || 0;
  const { start: monthStart, end: monthEnd } = getMonthRange();
  const { start: dayStart, end: dayEnd } = getDayRange();

  const { data: monthTxs } = await supabase
    .from("transactions")
    .select("*, category:categories(name, icon, color)")
    .eq("user_id", user.id)
    .gte("date", monthStart.toISOString())
    .lte("date", monthEnd.toISOString())
    .order("date", { ascending: false });

  const transactions = (monthTxs as Transaction[]) || [];
  const income = transactions
    .filter((t) => t.type === "income")
    .reduce((s, t) => s + Number(t.amount), 0);
  const expense = transactions
    .filter((t) => t.type === "expense")
    .reduce((s, t) => s + Number(t.amount), 0);
  const balance = income - expense;

  const { data: todayTasks } = await supabase
    .from("tasks")
    .select("*")
    .eq("user_id", user.id)
    .neq("status", "completed")
    .neq("status", "cancelled")
    .order("due_date", { ascending: true })
    .limit(5);

  const { data: todayEvents } = await supabase
    .from("events")
    .select("*")
    .eq("user_id", user.id)
    .gte("start_time", dayStart.toISOString())
    .lte("start_time", dayEnd.toISOString())
    .order("start_time", { ascending: true });

  const { data: goals } = await supabase
    .from("goals")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_completed", false)
    .order("deadline", { ascending: true })
    .limit(3);

  // Sprint 2: budget + diezmo
  const { data: activeRule } = await supabase
    .from("budget_rules")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  const monthIso = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-01`;
  const { data: tithe } = profile?.tithe_enabled
    ? await supabase
        .from("tithe_payments")
        .select("due_amount, paid_amount, is_complete")
        .eq("user_id", user.id)
        .eq("month", monthIso)
        .maybeSingle()
    : { data: null };

  let budgetProgress: ReturnType<typeof computeAllocationProgress> = [];
  if (activeRule && salary > 0) {
    const spendingByCategory: Record<string, number> = {};
    for (const t of transactions.filter((t) => t.type === "expense")) {
      const cat = (t as Transaction & { category?: { name: string } | null }).category;
      if (cat?.name) {
        spendingByCategory[cat.name] = (spendingByCategory[cat.name] || 0) + Number(t.amount);
      }
    }
    budgetProgress = computeAllocationProgress(
      activeRule as BudgetRule,
      salary,
      spendingByCategory,
      tithe ? { due: Number(tithe.due_amount), paid: Number(tithe.paid_amount) } : null
    );
  }

  const greeting = getGreeting();
  const firstName = profile?.full_name?.split(" ")[0] || "tú";
  const today = new Date();
  const monthDays = monthEnd.getDate();
  const dayOfMonth = today.getDate();
  const monthProgressPct = Math.round((dayOfMonth / monthDays) * 100);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-sm text-fg-muted">{greeting}</p>
          <h1 className="text-2xl md:text-3xl font-semibold mt-0.5">
            Hola, {firstName}
          </h1>
        </div>
        <Link href="/chat" className="btn-primary">
          <MessageSquare className="w-4 h-4" />
          <span className="hidden sm:inline">Hablar con Mayordomo</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label="Balance del mes"
          value={formatMoney(balance, currency)}
          icon={<Wallet className="w-4 h-4" />}
          tone={balance >= 0 ? "success" : "danger"}
        />
        <StatCard
          label="Ingresos"
          value={formatMoney(income, currency)}
          icon={<TrendingUp className="w-4 h-4" />}
          tone="success"
        />
        <StatCard
          label="Gastos"
          value={formatMoney(expense, currency)}
          icon={<TrendingDown className="w-4 h-4" />}
          tone="warning"
        />
      </div>

      {profile?.tithe_enabled && (
        <Link
          href="/diezmo"
          className="card p-5 block bg-gradient-to-br from-holy-subtle to-transparent hover:border-holy/40 transition-colors"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-holy/20 flex items-center justify-center text-holy">
                <Church className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-fg-muted">Diezmo del mes</p>
                <p className="font-semibold tabular-nums">
                  {formatMoney(Number(tithe?.paid_amount || 0), currency)}{" "}
                  <span className="text-fg-subtle text-sm">
                    / {formatMoney(Number(tithe?.due_amount || 0), currency)}
                  </span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {tithe?.is_complete && (
                <span className="text-xs px-2 py-1 rounded-full bg-success/10 text-success">
                  Entregado
                </span>
              )}
              <ArrowRight className="w-4 h-4 text-fg-muted" />
            </div>
          </div>
        </Link>
      )}

      {activeRule && salary > 0 && budgetProgress.length > 0 && (
        <section className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <PieChart className="w-4 h-4 text-accent" />
              <h2 className="font-semibold">{(activeRule as BudgetRule).name}</h2>
            </div>
            <Link
              href="/presupuesto"
              className="text-xs text-fg-muted hover:text-fg flex items-center gap-1"
            >
              Detalle <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="space-y-2">
            {budgetProgress.slice(0, 4).map((p) => (
              <div key={p.allocation.key}>
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="flex items-center gap-2">
                    <span>{p.allocation.icon}</span>
                    <span className="text-fg-muted">{p.allocation.label}</span>
                  </span>
                  <span className="tabular-nums text-xs text-fg-muted">
                    {Math.round(p.pct)}%
                  </span>
                </div>
                <div className="h-1.5 bg-bg-subtle rounded-full overflow-hidden">
                  <div
                    className="h-full transition-all duration-500"
                    style={{
                      width: `${Math.min(p.pct, 100)}%`,
                      backgroundColor:
                        p.pct > 100
                          ? "#e5484d"
                          : p.pct > monthProgressPct + 10
                          ? "#f5a623"
                          : p.allocation.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {salary > 0 && !activeRule && (
        <section className="card p-5">
          <div className="flex items-center justify-between text-sm mb-2">
            <span className="text-fg-muted">Llevas del salario</span>
            <span className="tabular-nums font-medium">
              {Math.round((expense / salary) * 100)}% gastado · {monthProgressPct}% del mes
            </span>
          </div>
          <div className="h-2 bg-bg-subtle rounded-full overflow-hidden relative">
            <div
              className="h-full bg-accent transition-all"
              style={{ width: `${Math.min((expense / salary) * 100, 100)}%` }}
            />
            <div
              className="absolute top-0 bottom-0 w-px bg-fg-muted/40"
              style={{ left: `${monthProgressPct}%` }}
            />
          </div>
          <Link
            href="/presupuesto"
            className="text-xs text-accent mt-2 inline-flex items-center gap-1"
          >
            Configura tu presupuesto <ArrowRight className="w-3 h-3" />
          </Link>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold">Hoy</h2>
            <Link
              href="/tiempo"
              className="text-xs text-fg-muted hover:text-fg flex items-center gap-1"
            >
              Ver todo <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {(!todayEvents || todayEvents.length === 0) &&
          (!todayTasks || todayTasks.length === 0) ? (
            <EmptyState
              text="Sin pendientes hoy"
              hint="Cuéntale a Mayordomo qué tienes en mente"
            />
          ) : (
            <div className="space-y-2">
              {(todayEvents as Event[])?.slice(0, 3).map((ev) => (
                <EventRow key={ev.id} event={ev} />
              ))}
              {(todayTasks as Task[])?.slice(0, 4).map((task) => (
                <TaskRow key={task.id} task={task} />
              ))}
            </div>
          )}
        </section>

        <section className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold">Metas activas</h2>
            <Link
              href="/metas"
              className="text-xs text-fg-muted hover:text-fg flex items-center gap-1"
            >
              Ver todas <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {!goals || goals.length === 0 ? (
            <EmptyState
              text="Aún sin metas"
              hint='Dile a Mayordomo: "quiero ahorrar 5 millones"'
            />
          ) : (
            <div className="space-y-3">
              {(goals as Goal[]).map((g) => (
                <GoalRow key={g.id} goal={g} currency={currency} />
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold">Movimientos recientes</h2>
          <Link
            href="/finanzas"
            className="text-xs text-fg-muted hover:text-fg flex items-center gap-1"
          >
            Ver todos <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        {transactions.length === 0 ? (
          <EmptyState
            text="Sin movimientos este mes"
            hint='Dile a Mayordomo: "gasté 20 mil en almuerzo"'
          />
        ) : (
          <div className="divide-y divide-border">
            {transactions.slice(0, 6).map((t) => (
              <TransactionRow key={t.id} tx={t} currency={currency} />
            ))}
          </div>
        )}
      </section>

      <Link
        href="/chat"
        className="md:hidden fixed bottom-20 right-4 w-14 h-14 rounded-full bg-accent shadow-lg shadow-accent/30 flex items-center justify-center text-white z-30"
        aria-label="Hablar con Mayordomo"
      >
        <Plus className="w-6 h-6" />
      </Link>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  tone: "success" | "warning" | "danger";
}) {
  const colorMap = {
    success: "text-success",
    warning: "text-warning",
    danger: "text-danger",
  };
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 text-fg-muted text-sm mb-2">
        <span className={colorMap[tone]}>{icon}</span>
        {label}
      </div>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function EmptyState({ text, hint }: { text: string; hint: string }) {
  return (
    <div className="text-center py-6">
      <p className="text-sm text-fg-muted">{text}</p>
      <p className="text-xs text-fg-subtle mt-1">{hint}</p>
    </div>
  );
}

function EventRow({ event }: { event: Event }) {
  const time = new Date(event.start_time).toLocaleTimeString("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <div className="flex items-center gap-3 py-2">
      <div
        className="w-1 h-8 rounded-full"
        style={{ backgroundColor: event.color || "#3ecf8e" }}
      />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{event.title}</p>
        <p className="text-xs text-fg-subtle">{time}</p>
      </div>
    </div>
  );
}

function TaskRow({ task }: { task: Task }) {
  const priorityColor = {
    low: "text-fg-subtle",
    medium: "text-accent",
    high: "text-warning",
    urgent: "text-danger",
  }[task.priority];
  return (
    <div className="flex items-center gap-3 py-2">
      <div className={`w-1.5 h-1.5 rounded-full ${priorityColor.replace("text-", "bg-")}`} />
      <p className="text-sm flex-1 truncate">{task.title}</p>
      {task.due_date && (
        <p className="text-xs text-fg-subtle">
          {new Date(task.due_date).toLocaleDateString("es-CO", {
            day: "2-digit",
            month: "short",
          })}
        </p>
      )}
    </div>
  );
}

function GoalRow({ goal, currency }: { goal: Goal; currency: string }) {
  const progress = goal.target_amount > 0 ? (goal.current_amount / goal.target_amount) * 100 : 0;
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-sm font-medium flex items-center gap-2">
          <span>{goal.icon}</span>
          {goal.name}
        </span>
        <span className="text-xs text-fg-muted tabular-nums">
          {Math.round(progress)}%
        </span>
      </div>
      <div className="h-1.5 bg-bg-subtle rounded-full overflow-hidden">
        <div
          className="h-full transition-all"
          style={{
            width: `${Math.min(progress, 100)}%`,
            backgroundColor: goal.color || "#3ecf8e",
          }}
        />
      </div>
      <div className="flex items-center justify-between mt-1">
        <p className="text-xs text-fg-subtle tabular-nums">
          {formatMoney(goal.current_amount, currency)} / {formatMoney(goal.target_amount, currency)}
        </p>
      </div>
    </div>
  );
}

function TransactionRow({ tx, currency }: { tx: Transaction; currency: string }) {
  const isExpense = tx.type === "expense";
  const cat = (tx as Transaction & { category?: { name: string; icon: string; color: string } }).category;
  return (
    <div className="flex items-center gap-3 py-3">
      <div
        className="w-9 h-9 rounded-md flex items-center justify-center text-base"
        style={{ backgroundColor: (cat?.color || "#3ecf8e") + "20" }}
      >
        {cat?.icon || "💰"}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{tx.description || cat?.name || "Sin descripción"}</p>
        <p className="text-xs text-fg-subtle">
          {cat?.name} · {new Date(tx.date).toLocaleDateString("es-CO", { day: "2-digit", month: "short" })}
        </p>
      </div>
      <p className={`text-sm font-medium tabular-nums ${isExpense ? "text-danger" : "text-success"}`}>
        {isExpense ? "-" : "+"}
        {formatMoney(Number(tx.amount), currency)}
      </p>
    </div>
  );
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 6) return "Buenas noches";
  if (h < 12) return "Buenos días";
  if (h < 19) return "Buenas tardes";
  return "Buenas noches";
}
