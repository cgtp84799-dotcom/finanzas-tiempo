"use client";

import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import {
  Pin,
  PinOff,
  Trash2,
  Plus,
  Brain,
  User,
  Wallet,
  Heart,
  Target,
  MapPin,
  Users,
  Church,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { UserMemory, MemoryCategory } from "@/types";

const CATEGORY_META: Record<
  MemoryCategory,
  { label: string; icon: React.ReactNode; color: string }
> = {
  identity: { label: "Quién eres", icon: <User className="w-4 h-4" />, color: "#7c5cff" },
  financial: { label: "Plata", icon: <Wallet className="w-4 h-4" />, color: "#3ecf8e" },
  preferences: { label: "Preferencias", icon: <Heart className="w-4 h-4" />, color: "#ec4899" },
  goals: { label: "Metas", icon: <Target className="w-4 h-4" />, color: "#f5a623" },
  context: { label: "Contexto actual", icon: <MapPin className="w-4 h-4" />, color: "#06b6d4" },
  relationships: { label: "Relaciones", icon: <Users className="w-4 h-4" />, color: "#8b5cf6" },
  faith: { label: "Fe", icon: <Church className="w-4 h-4" />, color: "#c4a574" },
};

export function MemoryManager({ initialMemories }: { initialMemories: UserMemory[] }) {
  const router = useRouter();
  const supabase = createClient();
  const [memories, setMemories] = useState(initialMemories);
  const [showAdd, setShowAdd] = useState(false);
  const [, startTransition] = useTransition();

  const grouped: Partial<Record<MemoryCategory, UserMemory[]>> = {};
  for (const m of memories) {
    if (!grouped[m.category]) grouped[m.category] = [];
    grouped[m.category]!.push(m);
  }

  const togglePin = async (m: UserMemory) => {
    const newVal = !m.is_pinned;
    setMemories((prev) =>
      prev.map((x) => (x.id === m.id ? { ...x, is_pinned: newVal } : x))
    );
    await supabase.from("user_memories").update({ is_pinned: newVal }).eq("id", m.id);
  };

  const remove = async (m: UserMemory) => {
    if (!confirm("¿Borrar este recuerdo?")) return;
    setMemories((prev) => prev.filter((x) => x.id !== m.id));
    await supabase.from("user_memories").delete().eq("id", m.id);
    startTransition(() => router.refresh());
  };

  const addMemory = async (category: MemoryCategory, fact: string) => {
    if (!fact.trim()) return;
    const { data, error } = await supabase
      .from("user_memories")
      .insert({ category, fact: fact.trim(), source: "user_set" })
      .select()
      .single();
    if (!error && data) {
      setMemories((prev) => [data as UserMemory, ...prev]);
      setShowAdd(false);
      startTransition(() => router.refresh());
    }
  };

  if (memories.length === 0 && !showAdd) {
    return (
      <div className="card p-10 text-center">
        <Brain className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
        <h3 className="font-semibold">Aún no tengo recuerdos tuyos</h3>
        <p className="text-sm text-fg-muted mt-1 max-w-md mx-auto">
          A medida que conversemos, voy aprendiendo cosas relevantes:
          dónde vives, tu salario, tus metas, tu fe. Puedes ver y editar todo
          aquí.
        </p>
        <button onClick={() => setShowAdd(true)} className="btn-primary mt-5">
          <Plus className="w-4 h-4" />
          Agregar uno manual
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-fg-muted">
          {memories.length} recuerdo{memories.length !== 1 ? "s" : ""} ·{" "}
          {memories.filter((m) => m.is_pinned).length} fijado
          {memories.filter((m) => m.is_pinned).length !== 1 ? "s" : ""}
        </p>
        <button onClick={() => setShowAdd(true)} className="btn-secondary text-xs">
          <Plus className="w-3.5 h-3.5" />
          Nuevo
        </button>
      </div>

      {showAdd && <AddMemoryForm onAdd={addMemory} onCancel={() => setShowAdd(false)} />}

      {(Object.keys(CATEGORY_META) as MemoryCategory[]).map((cat) => {
        const items = grouped[cat];
        if (!items || items.length === 0) return null;
        const meta = CATEGORY_META[cat];
        return (
          <section key={cat} className="card">
            <div className="px-5 py-3 border-b border-border flex items-center gap-2">
              <span style={{ color: meta.color }}>{meta.icon}</span>
              <h2 className="font-semibold text-sm">{meta.label}</h2>
              <span className="text-xs text-fg-subtle ml-auto">
                {items.length}
              </span>
            </div>
            <ul className="divide-y divide-border">
              {items.map((m) => (
                <li
                  key={m.id}
                  className="px-5 py-3 flex items-start gap-3 hover:bg-bg-hover transition-colors"
                >
                  <p className="flex-1 text-sm leading-relaxed">{m.fact}</p>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      onClick={() => togglePin(m)}
                      className={cn(
                        "p-1.5 rounded-md transition-colors",
                        m.is_pinned
                          ? "text-accent hover:bg-accent-subtle"
                          : "text-fg-subtle hover:text-fg hover:bg-bg-subtle"
                      )}
                      aria-label={m.is_pinned ? "Desfijar" : "Fijar"}
                      title={m.is_pinned ? "Fijado: no se olvida" : "Fijar"}
                    >
                      {m.is_pinned ? <Pin className="w-4 h-4" /> : <PinOff className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={() => remove(m)}
                      className="p-1.5 rounded-md text-fg-subtle hover:text-danger hover:bg-bg-subtle transition-colors"
                      aria-label="Borrar"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function AddMemoryForm({
  onAdd,
  onCancel,
}: {
  onAdd: (cat: MemoryCategory, fact: string) => void;
  onCancel: () => void;
}) {
  const [category, setCategory] = useState<MemoryCategory>("identity");
  const [fact, setFact] = useState("");

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-sm">Nuevo recuerdo</h3>
        <button onClick={onCancel} className="text-fg-subtle hover:text-fg">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="space-y-3">
        <div>
          <label className="label">Categoría</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as MemoryCategory)}
            className="input"
          >
            {(Object.keys(CATEGORY_META) as MemoryCategory[]).map((k) => (
              <option key={k} value={k}>
                {CATEGORY_META[k].label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Hecho</label>
          <textarea
            value={fact}
            onChange={(e) => setFact(e.target.value)}
            placeholder="Ej: Vivo en Bogotá, soy desarrollador, doy diezmo del bruto..."
            rows={3}
            className="input"
          />
        </div>
        <div className="flex gap-2 justify-end">
          <button onClick={onCancel} className="btn-ghost text-xs">
            Cancelar
          </button>
          <button
            onClick={() => onAdd(category, fact)}
            disabled={!fact.trim()}
            className="btn-primary text-xs"
          >
            Guardar
          </button>
        </div>
      </div>
    </div>
  );
}
