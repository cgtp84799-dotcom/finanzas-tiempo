import { createClient } from "@/lib/supabase/server";
import { GoalsManager } from "@/components/GoalsManager";
import type { Goal } from "@/types";

export default async function MetasPage() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("currency")
    .eq("id", user.id)
    .single();

  const { data: goals } = await supabase
    .from("goals")
    .select("*")
    .eq("user_id", user.id)
    .order("is_completed", { ascending: true })
    .order("deadline", { ascending: true });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold">Metas</h1>
        <p className="text-sm text-fg-muted mt-1">Tus objetivos financieros</p>
      </div>

      <GoalsManager
        initialGoals={(goals as Goal[]) || []}
        currency={profile?.currency || "COP"}
      />
    </div>
  );
}
