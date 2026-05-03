"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Plus, X, Loader2, Target, Calendar, Trash2 } from "lucide-react";
import { formatMoney, formatDate } from "@/lib/utils";
import type { Goal } from "@/types";

const ICONS = ["🎯", "🏖️", "🚗", "🏠", "💍", "🎓", "💼", "✈️", "🎁", "💰"];

export function GoalsManager({ initialGoals, currency }: { initialGoals: Goal[]; currency: string }) {
  const [showForm, setShowForm] = useState(false);

  const active = initialGoals.filter((g) => !g.is_completed);
  const completed = initialGoals.filter((g) => g.is_completed);

  return (
    <div>
      <div className="flex items-center justify-end mb-4">
        <button onClick={() => setShowForm(true)} className="btn-primary">
          <Plus className="w-4 h-4" />
          Nueva meta
        </button>
      </div>

      {initialGoals.length === 0 ? (
        <div className="card p-10 text-center">
          <Target className="w-10 h-10 text-fg-subtle mx-auto mb-3" />
          <p className="text-sm text-fg-muted">Aún no tienes metas</p>
          <p className="text-xs text-fg-subtle mt-1">
            Define tu primer objetivo para empezar
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {active.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {active.map((g) => (
                <GoalCard key={g.id} goal={g} currency={currency} />
              ))}
            </div>
          )}

          {completed.length > 0 && (
            <div>
              <h3 className="text-sm font-medium text-fg-muted mb-2">Completadas</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {completed.map((g) => (
                  <GoalCard key={g.id} goal={g} currency={currency} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {showForm && <GoalFormModal onClose={() => setShowForm(false)} />}
    </div>
  );
}

function GoalCard({ goal, currency }: { goal: Goal; currency: string }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [addAmount, setAddAmount] = useState("");

  const progress = goal.target_amount > 0 ? (goal.current_amount / goal.target_amount) * 100 : 0;

  const handleAdd = async () => {
    const amount = Number(addAmount);
    if (!amount) return;
    const supabase = createClient();
    const newAmount = goal.current_amount + amount;
    await supabase
      .from("goals")
      .update({
        current_amount: newAmount,
        is_completed: newAmount >= goal.target_amount,
      })
      .eq("id", goal.id);
    setAdding(false);
    setAddAmount("");
    router.refresh();
  };

  const handleDelete = async () => {
    if (!confirm("¿Eliminar esta meta?")) return;
    const supabase = createClient();
    await supabase.from("goals").delete().eq("id", goal.id);
    router.refresh();
  };

  return (
    <div className="card p-5">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className="text-3xl">{goal.icon}</div>
          <div>
            <h3 className="font-semibold">{goal.name}</h3>
            {goal.deadline && (
              <p className="text-xs text-fg-muted flex items-center gap-1 mt-0.5">
                <Calendar className="w-3 h-3" />
                {formatDate(goal.deadline)}
              </p>
            )}
          </div>
        </div>
        <button onClick={handleDelete} className="btn-ghost p-1.5">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <div className="mb-3">
        <div className="flex items-baseline justify-between mb-1.5">
          <span className="text-sm font-medium tabular-nums">
            {formatMoney(goal.current_amount, currency)}
          </span>
          <span className="text-xs text-fg-muted tabular-nums">
            de {formatMoney(goal.target_amount, currency)}
          </span>
        </div>
        <div className="h-2 bg-bg-subtle rounded-full overflow-hidden">
          <div
            className="h-full transition-all"
            style={{
              width: `${Math.min(progress, 100)}%`,
              backgroundColor: goal.color || "#3ecf8e",
            }}
          />
        </div>
        <div className="flex items-center justify-between mt-1">
          <span className="text-xs text-fg-subtle">{Math.round(progress)}% completo</span>
          {goal.is_completed && <span className="text-xs text-success">✓ Cumplida</span>}
        </div>
      </div>

      {!goal.is_completed && (
        <>
          {adding ? (
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={addAmount}
                onChange={(e) => setAddAmount(e.target.value)}
                placeholder="Monto"
                className="input flex-1 text-sm"
                autoFocus
              />
              <button onClick={handleAdd} className="btn-primary text-sm py-1.5">
                Sumar
              </button>
              <button onClick={() => setAdding(false)} className="btn-ghost text-sm py-1.5">
                Cancelar
              </button>
            </div>
          ) : (
            <button onClick={() => setAdding(true)} className="btn-secondary w-full text-sm">
              Aportar
            </button>
          )}
        </>
      )}
    </div>
  );
}

function GoalFormModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [deadline, setDeadline] = useState("");
  const [icon, setIcon] = useState("🎯");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from("goals").insert({
      user_id: user.id,
      name,
      target_amount: Number(target),
      deadline: deadline || null,
      icon,
    });
    setLoading(false);
    onClose();
    router.refresh();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 animate-fade-in" onClick={onClose}>
      <div className="bg-bg-elevated border border-border rounded-t-2xl md:rounded-xl w-full max-w-md p-5 animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold">Nueva meta</h3>
          <button onClick={onClose} className="btn-ghost p-1.5">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Ícono</label>
            <div className="flex flex-wrap gap-1.5">
              {ICONS.map((i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setIcon(i)}
                  className={`w-9 h-9 rounded-md text-xl flex items-center justify-center transition-colors ${
                    icon === i ? "bg-accent-subtle border border-accent" : "bg-bg-subtle"
                  }`}
                >
                  {i}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label">Nombre</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="input" placeholder="Ej: Viaje a Europa" autoFocus />
          </div>

          <div>
            <label className="label">Monto objetivo</label>
            <input type="number" required min="1" value={target} onChange={(e) => setTarget(e.target.value)} className="input" placeholder="0" />
          </div>

          <div>
            <label className="label">Fecha límite (opcional)</label>
            <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="input" />
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Crear meta"}
          </button>
        </form>
      </div>
    </div>
  );
}
