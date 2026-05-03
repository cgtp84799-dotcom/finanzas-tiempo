import { createClient } from "@/lib/supabase/server";
import { ReportsView } from "@/components/ReportsView";
import { getMonthRange } from "@/lib/utils";
import type { Transaction } from "@/types";

export default async function ReportesPage() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("currency")
    .eq("id", user.id)
    .single();

  // Últimos 6 meses
  const now = new Date();
  const sixMonthsAgo = new Date(now);
  sixMonthsAgo.setMonth(now.getMonth() - 5);
  sixMonthsAgo.setDate(1);
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const { data: txs } = await supabase
    .from("transactions")
    .select("*, category:categories(name, icon, color)")
    .eq("user_id", user.id)
    .gte("date", sixMonthsAgo.toISOString())
    .order("date", { ascending: true });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold">Reportes</h1>
        <p className="text-sm text-fg-muted mt-1">Análisis de tus finanzas</p>
      </div>

      <ReportsView
        transactions={(txs as Transaction[]) || []}
        currency={profile?.currency || "COP"}
      />
    </div>
  );
}
