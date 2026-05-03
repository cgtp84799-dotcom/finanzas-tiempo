import { createClient } from "@/lib/supabase/server";
import { TimeManager } from "@/components/tiempo/TimeManager";
import type { Task, Event } from "@/types";

export default async function TiempoPage() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: tasks } = await supabase
    .from("tasks")
    .select("*")
    .eq("user_id", user.id)
    .order("status", { ascending: true })
    .order("due_date", { ascending: true })
    .limit(100);

  const now = new Date();
  const weekFromNow = new Date(now);
  weekFromNow.setDate(now.getDate() + 14);

  const { data: events } = await supabase
    .from("events")
    .select("*")
    .eq("user_id", user.id)
    .gte("start_time", now.toISOString())
    .lte("start_time", weekFromNow.toISOString())
    .order("start_time", { ascending: true });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold">Tiempo</h1>
        <p className="text-sm text-fg-muted mt-1">Tareas y eventos próximos</p>
      </div>

      <TimeManager
        initialTasks={(tasks as Task[]) || []}
        initialEvents={(events as Event[]) || []}
      />
    </div>
  );
}
