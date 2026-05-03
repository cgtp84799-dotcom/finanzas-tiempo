"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Plus, X, Loader2 } from "lucide-react";
import type { Category } from "@/types";

export function TransactionForm({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 16));
  const [loading, setLoading] = useState(false);

  const filteredCats = categories.filter((c) => c.type === type);

  const reset = () => {
    setAmount("");
    setDescription("");
    setCategoryId("");
    setDate(new Date().toISOString().slice(0, 16));
    setType("expense");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase.from("transactions").insert({
      user_id: user.id,
      type,
      amount: Number(amount),
      description,
      category_id: categoryId || null,
      date: new Date(date).toISOString(),
      source: "manual",
    });

    setLoading(false);

    if (!error) {
      reset();
      setOpen(false);
      router.refresh();
    }
  };

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-primary">
        <Plus className="w-4 h-4" />
        Agregar
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 animate-fade-in p-0 md:p-4" onClick={() => setOpen(false)}>
          <div
            className="bg-bg-elevated border border-border rounded-t-2xl md:rounded-xl w-full max-w-md p-5 animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold">Nuevo movimiento</h3>
              <button onClick={() => setOpen(false)} className="btn-ghost p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-2 p-1 bg-bg-subtle rounded-lg">
                {(["expense", "income"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setType(t);
                      setCategoryId("");
                    }}
                    className={`py-2 rounded-md text-sm font-medium transition-colors ${
                      type === t
                        ? t === "expense"
                          ? "bg-danger/20 text-danger"
                          : "bg-success/20 text-success"
                        : "text-fg-muted"
                    }`}
                  >
                    {t === "expense" ? "Gasto" : "Ingreso"}
                  </button>
                ))}
              </div>

              <div>
                <label className="label">Monto</label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="input text-lg"
                  placeholder="0"
                  autoFocus
                />
              </div>

              <div>
                <label className="label">Descripción</label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="input"
                  placeholder="¿En qué fue?"
                />
              </div>

              <div>
                <label className="label">Categoría</label>
                <select
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="input"
                >
                  <option value="">Selecciona...</option>
                  {filteredCats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.icon} {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label">Fecha</label>
                <input
                  type="datetime-local"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="input"
                />
              </div>

              <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Guardar"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
