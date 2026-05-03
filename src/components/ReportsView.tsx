"use client";

import { useMemo } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";
import { formatMoney } from "@/lib/utils";
import type { Transaction } from "@/types";

export function ReportsView({
  transactions,
  currency,
}: {
  transactions: Transaction[];
  currency: string;
}) {
  // Datos por mes (últimos 6)
  const monthData = useMemo(() => {
    const months: Record<string, { mes: string; ingresos: number; gastos: number }> = {};
    const now = new Date();

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const mes = d.toLocaleDateString("es-CO", { month: "short" });
      months[key] = { mes, ingresos: 0, gastos: 0 };
    }

    for (const t of transactions) {
      const d = new Date(t.date);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (!months[key]) continue;
      if (t.type === "income") months[key].ingresos += Number(t.amount);
      else months[key].gastos += Number(t.amount);
    }

    return Object.values(months);
  }, [transactions]);

  // Datos del mes actual por categoría
  const categoryData = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const byCategory: Record<string, { name: string; value: number; color: string }> = {};
    for (const t of transactions) {
      if (t.type !== "expense") continue;
      if (new Date(t.date) < monthStart) continue;
      type CategoryRel = { name?: string; color?: string } | { name?: string; color?: string }[] | null | undefined;
      const catRaw = (t as { category?: CategoryRel }).category;
      const cat = Array.isArray(catRaw) ? catRaw[0] : catRaw;
      const name = cat?.name || "Sin categoría";
      const color = cat?.color || "#7c5cff";
      if (!byCategory[name]) byCategory[name] = { name, value: 0, color };
      byCategory[name].value += Number(t.amount);
    }

    return Object.values(byCategory).sort((a, b) => b.value - a.value);
  }, [transactions]);

  const totalThisMonth = categoryData.reduce((s, c) => s + c.value, 0);
  const isEmpty = transactions.length === 0;

  if (isEmpty) {
    return (
      <div className="card p-10 text-center">
        <p className="text-sm text-fg-muted">Sin datos para mostrar</p>
        <p className="text-xs text-fg-subtle mt-1">
          Empieza registrando movimientos para ver tus reportes
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Comparación 6 meses */}
      <section className="card p-5">
        <h2 className="font-semibold mb-1">Últimos 6 meses</h2>
        <p className="text-xs text-fg-muted mb-4">Ingresos vs gastos</p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthData} margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f1f23" vertical={false} />
              <XAxis dataKey="mes" stroke="#6e6e76" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis
                stroke="#6e6e76"
                fontSize={12}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#161618",
                  border: "1px solid #2a2a2f",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
                formatter={(v: number) => formatMoney(v, currency)}
              />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              <Bar dataKey="ingresos" fill="#3ecf8e" radius={[4, 4, 0, 0]} />
              <Bar dataKey="gastos" fill="#ef4444" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Gastos del mes por categoría */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="card p-5">
          <h2 className="font-semibold mb-1">Gastos del mes por categoría</h2>
          <p className="text-xs text-fg-muted mb-4">Distribución</p>

          {categoryData.length === 0 ? (
            <p className="text-sm text-fg-muted text-center py-12">Sin gastos este mes</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={90}
                    paddingAngle={2}
                  >
                    {categoryData.map((c, i) => (
                      <Cell key={i} fill={c.color} stroke="#0a0a0b" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#161618",
                      border: "1px solid #2a2a2f",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                    formatter={(v: number) => formatMoney(v, currency)}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card p-5">
          <h2 className="font-semibold mb-1">Top categorías</h2>
          <p className="text-xs text-fg-muted mb-4">Tus mayores gastos</p>

          {categoryData.length === 0 ? (
            <p className="text-sm text-fg-muted text-center py-12">Sin datos</p>
          ) : (
            <div className="space-y-2">
              {categoryData.slice(0, 5).map((c) => {
                const pct = totalThisMonth > 0 ? (c.value / totalThisMonth) * 100 : 0;
                return (
                  <div key={c.name}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium">{c.name}</span>
                      <span className="text-xs text-fg-muted tabular-nums">
                        {formatMoney(c.value, currency)} · {pct.toFixed(0)}%
                      </span>
                    </div>
                    <div className="h-1.5 bg-bg-subtle rounded-full overflow-hidden">
                      <div className="h-full" style={{ width: `${pct}%`, backgroundColor: c.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
