import { createClient } from "@/lib/supabase/server";
import { formatMoney, formatDate, getMonthRange } from "@/lib/utils";
import { TransactionForm } from "@/components/finanzas/TransactionForm";
import { TrendingUp, TrendingDown, Wallet } from "lucide-react";
import type { Transaction } from "@/types";

export default async function FinanzasPage() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("currency")
    .eq("id", user.id)
    .single();

  const currency = profile?.currency || "COP";
  const { start, end } = getMonthRange();

  const { data: txs } = await supabase
    .from("transactions")
    .select("*, category:categories(name, icon, color)")
    .eq("user_id", user.id)
    .gte("date", start.toISOString())
    .lte("date", end.toISOString())
    .order("date", { ascending: false });

  const { data: categories } = await supabase
    .from("categories")
    .select("*")
    .eq("user_id", user.id)
    .order("type")
    .order("name");

  const transactions = (txs as Transaction[]) || [];
  const income = transactions.filter((t) => t.type === "income").reduce((s, t) => s + Number(t.amount), 0);
  const expense = transactions.filter((t) => t.type === "expense").reduce((s, t) => s + Number(t.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold">Finanzas</h1>
          <p className="text-sm text-fg-muted mt-1">
            {start.toLocaleDateString("es-CO", { month: "long", year: "numeric" })}
          </p>
        </div>
        <TransactionForm categories={categories || []} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Stat label="Balance" value={formatMoney(income - expense, currency)} icon={<Wallet className="w-4 h-4" />} tone={income - expense >= 0 ? "success" : "danger"} />
        <Stat label="Ingresos" value={formatMoney(income, currency)} icon={<TrendingUp className="w-4 h-4" />} tone="success" />
        <Stat label="Gastos" value={formatMoney(expense, currency)} icon={<TrendingDown className="w-4 h-4" />} tone="warning" />
      </div>

      <section className="card">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <h2 className="font-semibold">Movimientos del mes</h2>
          <span className="text-sm text-fg-muted">{transactions.length}</span>
        </div>

        {transactions.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-fg-muted">Sin movimientos este mes</p>
            <p className="text-xs text-fg-subtle mt-1">Háblale a Nova o usa el botón de arriba</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {transactions.map((tx) => {
              const cat = (tx as Transaction & { category?: { name: string; icon: string; color: string } }).category;
              const isExpense = tx.type === "expense";
              return (
                <div key={tx.id} className="px-5 py-3 flex items-center gap-3 hover:bg-bg-hover transition-colors">
                  <div
                    className="w-10 h-10 rounded-md flex items-center justify-center text-lg"
                    style={{ backgroundColor: (cat?.color || "#7c5cff") + "20" }}
                  >
                    {cat?.icon || "💰"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{tx.description || cat?.name || "Sin descripción"}</p>
                    <p className="text-xs text-fg-subtle">
                      {cat?.name} · {formatDate(tx.date)}
                      {tx.source === "chat" && <span className="ml-1 text-accent">· vía chat</span>}
                    </p>
                  </div>
                  <p className={`text-sm font-medium tabular-nums ${isExpense ? "text-danger" : "text-success"}`}>
                    {isExpense ? "-" : "+"}
                    {formatMoney(Number(tx.amount), currency)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, icon, tone }: { label: string; value: string; icon: React.ReactNode; tone: string }) {
  const colors: Record<string, string> = {
    success: "text-success",
    warning: "text-warning",
    danger: "text-danger",
  };
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 text-fg-muted text-sm mb-2">
        <span className={colors[tone]}>{icon}</span>
        {label}
      </div>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}
