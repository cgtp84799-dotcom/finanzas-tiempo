import { createClient } from "@/lib/supabase/server";
import { MemoryManager } from "@/components/memoria/MemoryManager";
import type { UserMemory } from "@/types";

export default async function MemoriaPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: memories } = await supabase
    .from("user_memories")
    .select("*")
    .eq("user_id", user.id)
    .order("is_pinned", { ascending: false })
    .order("category", { ascending: true })
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold">Lo que recuerdo de ti</h1>
        <p className="text-sm text-fg-muted mt-1">
          Cosas que he ido aprendiendo en nuestras conversaciones. Puedes
          editar, fijar o borrar lo que quieras. Si fijo algo, no se me olvida.
        </p>
      </div>

      <MemoryManager initialMemories={(memories as UserMemory[]) || []} />
    </div>
  );
}
