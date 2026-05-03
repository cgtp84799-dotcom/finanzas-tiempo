"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Loader2, Check } from "lucide-react";
import type { Profile, Category } from "@/types";
import { formatMoney } from "@/lib/utils";

const CURRENCIES = [
  { code: "COP", label: "Pesos colombianos" },
  { code: "USD", label: "Dólares estadounidenses" },
  { code: "EUR", label: "Euros" },
  { code: "MXN", label: "Pesos mexicanos" },
  { code: "ARS", label: "Pesos argentinos" },
  { code: "CLP", label: "Pesos chilenos" },
  { code: "PEN", label: "Soles peruanos" },
];

export function SettingsForm({
  profile,
  categories,
  userEmail,
}: {
  profile: Profile | null;
  categories: Category[];
  userEmail: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(profile?.full_name || "");
  const [currency, setCurrency] = useState(profile?.currency || "COP");
  const [salary, setSalary] = useState(String(profile?.monthly_salary || 0));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const supabase = createClient();
    await supabase
      .from("profiles")
      .update({
        full_name: name,
        currency,
        monthly_salary: Number(salary),
      })
      .eq("id", profile?.id);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <h2 className="font-semibold mb-4">Perfil</h2>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="label">Email</label>
            <input type="email" value={userEmail} disabled className="input opacity-60" />
          </div>
          <div>
            <label className="label">Nombre</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="input" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="label">Moneda</label>
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="input">
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} – {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Salario mensual (referencia)</label>
              <input
                type="number"
                min="0"
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
                className="input"
              />
            </div>
          </div>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <><Check className="w-4 h-4" />Guardado</> : "Guardar cambios"}
          </button>
        </form>
      </section>

      <section className="card p-5">
        <h2 className="font-semibold mb-1">Categorías</h2>
        <p className="text-xs text-fg-muted mb-4">
          Estas son las categorías que la IA usa al registrar movimientos
        </p>

        <div className="space-y-4">
          <div>
            <h3 className="text-xs uppercase tracking-wide text-fg-subtle mb-2">Gastos</h3>
            <div className="flex flex-wrap gap-2">
              {categories
                .filter((c) => c.type === "expense")
                .map((c) => (
                  <CategoryBudget key={c.id} category={c} currency={currency} />
                ))}
            </div>
          </div>
          <div>
            <h3 className="text-xs uppercase tracking-wide text-fg-subtle mb-2">Ingresos</h3>
            <div className="flex flex-wrap gap-2">
              {categories
                .filter((c) => c.type === "income")
                .map((c) => (
                  <span
                    key={c.id}
                    className="pill bg-bg-subtle border border-border text-fg"
                    style={{ borderColor: c.color + "40" }}
                  >
                    {c.icon} {c.name}
                  </span>
                ))}
            </div>
          </div>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-semibold mb-2">Sobre la app</h2>
        <p className="text-sm text-fg-muted leading-relaxed">
          Esta app es 100% personal y privada. Tus datos viven en Supabase con cifrado en
          reposo y reglas de seguridad estrictas: solo tú puedes ver y modificar lo tuyo.
          La IA (Gemini) procesa los mensajes en el servidor y no almacena nada por su
          cuenta.
        </p>
      </section>
    </div>
  );
}

function CategoryBudget({ category, currency }: { category: Category; currency: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(category.monthly_budget || 0));

  const save = async () => {
    const supabase = createClient();
    await supabase
      .from("categories")
      .update({ monthly_budget: Number(value) })
      .eq("id", category.id);
    setEditing(false);
    router.refresh();
  };

  if (editing) {
    return (
      <div className="flex items-center gap-1">
        <input
          type="number"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="input text-sm w-28"
          autoFocus
        />
        <button onClick={save} className="btn-primary text-sm py-1">OK</button>
      </div>
    );
  }

  return (
    <button
      onClick={() => setEditing(true)}
      className="pill bg-bg-subtle border border-border text-fg hover:border-accent transition-colors"
      style={{ borderColor: category.color + "40" }}
    >
      {category.icon} {category.name}
      {category.monthly_budget > 0 && (
        <span className="text-fg-subtle ml-1">
          · {formatMoney(category.monthly_budget, currency)}
        </span>
      )}
    </button>
  );
}
