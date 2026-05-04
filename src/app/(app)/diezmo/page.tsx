import { createClient } from "@/lib/supabase/server";
import { DiezmoClient } from "@/components/diezmo/DiezmoClient";
import type { TithePayment } from "@/types";

export default async function DiezmoPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("currency, tithe_enabled, tithe_percentage, tithe_base, church_name")
    .eq("id", user.id)
    .single();

  // Cargar histórico del año actual
  const year = new Date().getFullYear();
  const { data: payments } = await supabase
    .from("tithe_payments")
    .select("*")
    .eq("user_id", user.id)
    .gte("month", `${year}-01-01`)
    .lte("month", `${year}-12-01`)
    .order("month", { ascending: false });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold">Diezmo</h1>
        <p className="text-sm text-fg-muted mt-1">
          Tu ofrenda de cada mes, registrada con sencillez. Honra a quien todo lo da.
        </p>
      </div>

      <DiezmoClient
        currency={profile?.currency || "COP"}
        titheEnabled={profile?.tithe_enabled || false}
        tithePercentage={Number(profile?.tithe_percentage) || 10}
        titheBase={profile?.tithe_base || "gross"}
        churchName={profile?.church_name || ""}
        payments={(payments as TithePayment[]) || []}
        year={year}
      />
    </div>
  );
}
