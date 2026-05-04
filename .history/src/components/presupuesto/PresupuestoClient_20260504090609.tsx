"use client";

import { useState, useTransition, useMemo } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Plus,
  Check,
  Sparkles,
  AlertTriangle,
  X,
  Save,
  RotateCcw,
} from "lucide-react";
import { cn, formatMoney } from "@/lib/utils";
import {
  BUDGET_TEMPLATES,
  applyTitheConfig,
  computeAllocationProgress,
  totalPercent,
  progressColor,
} from "@/lib/budget/templates";
import type { BudgetRule, BudgetAllocation } from "@/types";

interface Props {
  rules: BudgetRule[];
  activeRule: BudgetRule | null;
  monthlySalary: number;
  currency: string;
  titheEnabled: boolean;
  tithePercentage: number;
  spendingByCategory: Record<string, number>;
  titheCurrent: { due: number; paid: number } | null;
}

export function PresupuestoClient({
  rules,
  activeRule,
  monthlySalary,
  currency,
  titheEnabled,
  tithePercentage,
  spendingByCategory,
  titheCurrent,
}: Props) {
  const router = useRouter();
  const supabase = createClient();
  const [isPending, startTransition] = useTransition();
  const [showTemplates, setShowTemplates] = useState(rules.length === 0);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editingAllocations, setEditingAllocations] = useState<BudgetAllocation[]>([]);

  const progress = useMemo(
    () =>
      activeRule && monthlySalary > 0
        ? computeAllocationProgress(
            activeRule,
            monthlySalary,
            spendingByCategory,
            titheCurrent
          )
        : [],
    [activeRule, monthlySalary, spendingByCategory, titheCurrent]
  );

  const noSalary = monthlySalary <= 0;

  const activateRule = async (ruleId: string) => {
    startTransition(async () => {
      const { error } = await supabase.rpc("set_active_budget_rule", {
        p_rule_id: ruleId,
      });
      if (error) {
        alert("No pude activar la regla: " + error.message);
        return;
      }
      router.refresh();
    });
  };

  const createFromTemplate = async (templateId: string) => {
    const template = BUDGET_TEMPLATES.find((t) => t.id === templateId);
    if (!template) return;

    let allocations = template.allocations;
    // Si tiene diezmo y el usuario tiene tithe activo con otro %, ajustar
    if (template.hasTithe && titheEnabled && tithePercentage !== 10) {
      allocations = applyTitheConfig(allocations, tithePercentage);
    }
    // Si NO tiene diezmo pero el usuario tiene tithe activo, agregar el bloque
    if (!template.hasTithe && titheEnabled && template.id !== "custom") {
      allocations = applyTitheConfig(
        [
          {
            key: "tithe",
            label: "Diezmo",
            percent: 0,
            color: "#c4a574",
            icon: "⛪",
            type: "tithe",
          },
          ...allocations,
        ],
        tithePercentage
      );
    }

    startTransition(async () => {
      const { data: newRule, error } = await supabase
        .from("budget_rules")
        .insert({
          user_id: (await supabase.auth.getUser()).data.user?.id,
          name: template.name,
          allocations,
          is_active: rules.length === 0,
        })
        .select()
        .single();

      if (error || !newRule) {
        alert("No pude crear la regla: " + error?.message);
        return;
      }

      // Si es la primera, activarla
      if (rules.length === 0) {
        await supabase.rpc("set_active_budget_rule", { p_rule_id: newRule.id });
      }

      setShowTemplates(false);
      router.refresh();
    });
  };

  const startEditing = (rule: BudgetRule) => {
    setEditingRuleId(rule.id);
    setEditingAllocations([...rule.allocations]);
  };

  const cancelEditing = () => {
    setEditingRuleId(null);
    setEditingAllocations([]);
  };

  const saveEditing = async () => {
    if (!editingRuleId) return;
    const total = totalPercent(editingAllocations);
    if (Math.abs(total - 100) > 0.5) {
      alert(`Los porcentajes suman ${total}%. Deben sumar 100%.`);
      return;
    }
    startTransition(async () => {
      const { error } = await supabase
        .from("budget_rules")
        .update({
          allocations: editingAllocations,
          updated_at: new Date().toISOString(),
        })
        .eq("id", editingRuleId);
      if (error) {
        alert("No pude guardar: " + error.message);
        return;
      }
      cancelEditing();
      router.refresh();
    });
  };

  const updatePercent = (idx: number, newPct: number) => {
    const updated = [...editingAllocations];
    updated[idx] = { ...updated[idx], percent: Math.max(0, Math.min(100, newPct)) };
    setEditingAllocations(updated);
  };

  const deleteRule = async (ruleId: string) => {
    if (!confirm("¿Borrar esta regla? Si está activa, te quedarás sin presupuesto.")) return;
    startTransition(async () => {
      await supabase.from("budget_rules").delete().eq("id", ruleId);
      router.refresh();
    });
  };

  // ----- VISTA: sin salario configurado -----
  if (noSalary) {
    return (
      <div className="card p-8 text-center">
        <AlertTriangle className="w-10 h-10 mx-auto text-warning mb-3" />
        <h2 className="font-semibold text-lg">Antes que nada: tu salario</h2>
        <p className="text-sm text-fg-muted mt-2 max-w-md mx-auto">
          El presupuesto se calcula como % de tu salario mensual. Configúralo
          una vez y todo funciona solo.
        </p>
        <a href="/configuracion" className="btn-primary mt-5 inline-flex">
          Ir a configuración
        </a>
      </div>
    );
  }

  // ----- VISTA: sin reglas, mostrar plantillas -----
  if (rules.length === 0 || showTemplates) {
    return (
      <div className="space-y-4">
        {rules.length > 0 && (
          <button
            onClick={() => setShowTemplates(false)}
            className="btn-ghost text-sm"
          >
            ← Volver
          </button>
        )}
        <div>
          <h2 className="font-semibold text-lg">Elige una regla para empezar</h2>
          <p className="text-sm text-fg-muted">
            Puedes cambiar los porcentajes después.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {BUDGET_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              onClick={() => createFromTemplate(tpl.id)}
              disabled={isPending}
              className="card p-5 text-left hover:border-accent/50 transition-colors group"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold">{tpl.name}</h3>
                {tpl.hasTithe && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-holy-subtle text-holy">
                    incluye diezmo
                  </span>
                )}
              </div>
              <p className="text-xs text-fg-muted mb-1">{tpl.tagline}</p>
              <p className="text-xs text-fg-subtle mb-3">{tpl.description}</p>
              <div className="flex items-center gap-1 flex-wrap">
                {tpl.allocations.map((a) => (
                  <span
                    key={a.key}
                    className="text-[10px] px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: a.color + "20",
                      color: a.color,
                    }}
                  >
                    {a.icon} {a.label} {a.percent}%
                  </span>
                ))}
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // ----- VISTA: regla activa con progreso -----
  return (
    <div className="space-y-6">
      {/* Selector de regla activa */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-xs text-fg-muted uppercase tracking-wide">
              Regla activa
            </p>
            <h2 className="font-semibold text-lg">{activeRule?.name}</h2>
          </div>
          <button
            onClick={() => setShowTemplates(true)}
            className="btn-secondary text-sm"
          >
            <Plus className="w-4 h-4" />
            Otra regla
          </button>
        </div>

        {rules.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {rules.map((r) => (
              <button
                key={r.id}
                onClick={() => activateRule(r.id)}
                className={cn(
                  "text-xs px-3 py-1.5 rounded-full border transition-colors",
                  r.is_active
                    ? "bg-accent text-white border-accent"
                    : "bg-bg-subtle text-fg-muted border-border hover:border-accent/50"
                )}
              >
                {r.is_active && <Check className="w-3 h-3 inline mr-1" />}
                {r.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Progreso por asignación */}
      {activeRule && (
        <div className="space-y-3">
          {progress.map((p, idx) => {
            const isEditing = editingRuleId === activeRule.id;
            const editAlloc = isEditing ? editingAllocations[idx] : null;
            const displayPct = isEditing ? editAlloc?.percent || 0 : p.allocation.percent;
            const displayBudget = isEditing
              ? (monthlySalary * (editAlloc?.percent || 0)) / 100
              : p.budget;

            return (
              <div key={p.allocation.key} className="card p-5">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{p.allocation.icon}</span>
                    <div>
                      <p className="font-semibold text-sm">{p.allocation.label}</p>
                      <p className="text-xs text-fg-subtle">
                        {p.allocation.type === "tithe"
                          ? "Diezmo"
                          : p.allocation.type === "needs"
                          ? "Necesidades"
                          : p.allocation.type === "wants"
                          ? "Gustos"
                          : p.allocation.type === "savings"
                          ? "Ahorro"
                          : "Personalizado"}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    {isEditing ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          value={displayPct}
                          onChange={(e) =>
                            updatePercent(idx, Number(e.target.value))
                          }
                          step="0.5"
                          min="0"
                          max="100"
                          className="w-16 px-2 py-1 bg-bg-subtle border border-border rounded text-sm tabular-nums text-right"
                        />
                        <span className="text-sm">%</span>
                      </div>
                    ) : (
                      <p className="text-sm font-medium tabular-nums">
                        {displayPct}%
                      </p>
                    )}
                    <p className="text-xs text-fg-subtle tabular-nums">
                      {formatMoney(displayBudget, currency)}
                    </p>
                  </div>
                </div>

                {!isEditing && (
                  <>
                    <div className="h-2 bg-bg-subtle rounded-full overflow-hidden">
                      <div
                        className="h-full transition-all duration-500"
                        style={{
                          width: `${Math.min(p.pct, 100)}%`,
                          backgroundColor: progressColor(p.pct, p.allocation.color),
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between mt-2 text-xs">
                      <span className="text-fg-muted tabular-nums">
                        Llevas {formatMoney(p.spent, currency)}
                      </span>
                      <span
                        className={cn(
                          "tabular-nums font-medium",
                          p.remaining < 0 ? "text-danger" : "text-fg-muted"
                        )}
                      >
                        {p.remaining >= 0
                          ? `${formatMoney(p.remaining, currency)} restante`
                          : `${formatMoney(-p.remaining, currency)} sobre presupuesto`}
                      </span>
                    </div>
                    {p.allocation.type === "tithe" && titheCurrent && (
                      <p className="text-[11px] text-fg-subtle mt-2 italic">
                        Calculado desde tus ingresos del mes
                      </p>
                    )}
                  </>
                )}
              </div>
            );
          })}

          {/* Acciones de edición */}
          {editingRuleId === activeRule.id ? (
            <div className="card p-4 bg-bg-subtle">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm">
                  Total:{" "}
                  <span
                    className={cn(
                      "font-medium tabular-nums",
                      Math.abs(totalPercent(editingAllocations) - 100) > 0.5
                        ? "text-danger"
                        : "text-success"
                    )}
                  >
                    {totalPercent(editingAllocations)}%
                  </span>{" "}
                  / 100%
                </p>
                <div className="flex gap-2">
                  <button onClick={cancelEditing} className="btn-ghost text-sm">
                    <X className="w-4 h-4" />
                    Cancelar
                  </button>
                  <button
                    onClick={saveEditing}
                    disabled={isPending}
                    className="btn-primary text-sm"
                  >
                    <Save className="w-4 h-4" />
                    Guardar
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={() => startEditing(activeRule)}
                className="btn-secondary text-sm"
              >
                Ajustar porcentajes
              </button>
              {rules.length > 1 && (
                <button
                  onClick={() => deleteRule(activeRule.id)}
                  className="btn-ghost text-sm text-danger"
                >
                  Eliminar regla
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Insight bonito al final */}
      {progress.length > 0 && (
        <div className="card p-5 bg-gradient-to-br from-accent-subtle to-transparent">
          <div className="flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-accent mt-0.5 flex-shrink-0" />
            <div className="text-sm">
              <p className="font-semibold mb-1">Cómo vas</p>
              <p className="text-fg-muted">{getInsight(progress)}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function getInsight(progress: ReturnType<typeof computeAllocationProgress>): string {
  const overBudget = progress.find((p) => p.pct > 100);
  if (overBudget) {
    return `Vas sobre presupuesto en ${overBudget.allocation.label}. Mira si puedes ajustar antes de fin de mes.`;
  }

  const closeToLimit = progress.find((p) => p.pct >= 80 && p.pct <= 100);
  if (closeToLimit) {
    return `Estás en ${Math.round(closeToLimit.pct)}% de ${closeToLimit.allocation.label}. Bien controlado, pero ojo con los próximos días.`;
  }

  const allOk = progress.every((p) => p.pct < 70);
  if (allOk) {
    return "Vas con margen en todas las asignaciones. Si te sobra al final del mes, puedes mover algo a ahorro o metas.";
  }

  return "Vas en línea con tu presupuesto.";
}
