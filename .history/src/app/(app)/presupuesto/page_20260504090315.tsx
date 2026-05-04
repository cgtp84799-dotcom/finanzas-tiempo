import { createClient } from "@/lib/supabase/server";
import { PresupuestoClient } from "@/components/presupuesto/PresupuestoClient";
import type { BudgetRule } from "@/types";
import { getMonthRange } from "@/lib/utils";

export default async function PresupuestoPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("currency, monthly_salary, tithe_enabled, tithe_percentage")
    .eq("id", user.id)
    .single();

  const { data: rules } = await supabase
    .from("budget_rules")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  const activeRule = (rules || []).find((r) => r.is_active) || null;

  // Cargar gasto del mes por categoría
  const { start } = getMonthRange();
  const { data: txs } = await supabase
    .from("transactions")
    .select("amount, category:categories(name)")
    .eq("user_id", user.id)
    .eq("type", "expense")
    .gte("date", start.toISOString());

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

  // Cargar diezmo del mes actual
  const monthIso = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-01`;
  const { data: tithe } = await supabase
    .from("tithe_payments")
    .select("due_amount, paid_amount")
    .eq("user_id", user.id)
    .eq("month", monthIso)
    .maybeSingle();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold">Presupuesto</h1>
        <p className="text-sm text-fg-muted mt-1">
          Tu plata, repartida con intención. Elige una regla y observa cómo vas
          en el mes.
        </p>
      </div>

      <PresupuestoClient
        rules={(rules as BudgetRule[]) || []}
        activeRule={activeRule as BudgetRule | null}
        monthlySalary={Number(profile?.monthly_salary) || 0}
        currency={profile?.currency || "COP"}
        titheEnabled={profile?.tithe_enabled || false}
        tithePercentage={Number(profile?.tithe_percentage) || 10}
        spendingByCategory={spendingByCategory}
        titheCurrent={
          tithe
            ? { due: Number(tithe.due_amount), paid: Number(tithe.paid_amount) }
            : null
        }
      />
    </div>
  );
}
