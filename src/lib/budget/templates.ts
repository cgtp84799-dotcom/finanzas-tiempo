import type { BudgetAllocation, BudgetRule } from "@/types";

/**
 * Plantillas de presupuesto predefinidas.
 * El usuario elige una y se le crea la regla con esos % por defecto.
 *
 * Las que tienen "tithe" arrancan al 10% — pero si el usuario configura otro
 * porcentaje en su perfil, se ajusta al elegir la plantilla.
 */
export const BUDGET_TEMPLATES: Array<{
  id: string;
  name: string;
  description: string;
  tagline: string;
  hasTithe: boolean;
  allocations: BudgetAllocation[];
}> = [
  {
    id: "70_20_10_tithe",
    name: "70 / 20 / 10 con diezmo",
    description: "Diezmo primero, luego vivir, luego ahorrar.",
    tagline: "Bíblico, claro, ordenado.",
    hasTithe: true,
    allocations: [
      {
        key: "tithe",
        label: "Diezmo",
        percent: 10,
        color: "#c4a574",
        icon: "⛪",
        type: "tithe",
      },
      {
        key: "needs",
        label: "Vida diaria",
        percent: 70,
        color: "#3ecf8e",
        icon: "🏠",
        type: "needs",
        categories: ["Hogar", "Comida", "Mercado", "Transporte", "Salud", "Servicios"],
      },
      {
        key: "savings",
        label: "Ahorro y metas",
        percent: 20,
        color: "#7c5cff",
        icon: "🎯",
        type: "savings",
      },
    ],
  },
  {
    id: "50_30_20",
    name: "50 / 30 / 20",
    description: "Mitad necesidades, un tercio gustos, resto ahorro.",
    tagline: "Clásico de Elizabeth Warren.",
    hasTithe: false,
    allocations: [
      {
        key: "needs",
        label: "Necesidades",
        percent: 50,
        color: "#3ecf8e",
        icon: "🏠",
        type: "needs",
        categories: ["Hogar", "Comida", "Mercado", "Transporte", "Salud", "Servicios"],
      },
      {
        key: "wants",
        label: "Gustos",
        percent: 30,
        color: "#f5a623",
        icon: "🎉",
        type: "wants",
        categories: ["Entretenimiento", "Ropa", "Restaurantes", "Otros gastos"],
      },
      {
        key: "savings",
        label: "Ahorro",
        percent: 20,
        color: "#7c5cff",
        icon: "🎯",
        type: "savings",
      },
    ],
  },
  {
    id: "50_30_20_tithe",
    name: "50 / 30 / 10 / 10 con diezmo",
    description: "Versión con diezmo del clásico de Warren.",
    tagline: "Cubre las dos vocaciones: vida y fe.",
    hasTithe: true,
    allocations: [
      {
        key: "tithe",
        label: "Diezmo",
        percent: 10,
        color: "#c4a574",
        icon: "⛪",
        type: "tithe",
      },
      {
        key: "needs",
        label: "Necesidades",
        percent: 50,
        color: "#3ecf8e",
        icon: "🏠",
        type: "needs",
        categories: ["Hogar", "Comida", "Mercado", "Transporte", "Salud", "Servicios"],
      },
      {
        key: "wants",
        label: "Gustos",
        percent: 30,
        color: "#f5a623",
        icon: "🎉",
        type: "wants",
        categories: ["Entretenimiento", "Ropa", "Restaurantes", "Otros gastos"],
      },
      {
        key: "savings",
        label: "Ahorro",
        percent: 10,
        color: "#7c5cff",
        icon: "🎯",
        type: "savings",
      },
    ],
  },
  {
    id: "80_10_10",
    name: "80 / 10 / 10",
    description: "Estilo Ramsey: 10% diezmo, 10% ahorro, 80% vivir.",
    tagline: "Simple, agresivo con el ahorro.",
    hasTithe: true,
    allocations: [
      {
        key: "tithe",
        label: "Diezmo",
        percent: 10,
        color: "#c4a574",
        icon: "⛪",
        type: "tithe",
      },
      {
        key: "savings",
        label: "Ahorro",
        percent: 10,
        color: "#7c5cff",
        icon: "🎯",
        type: "savings",
      },
      {
        key: "needs",
        label: "Vida diaria",
        percent: 80,
        color: "#3ecf8e",
        icon: "🏠",
        type: "needs",
      },
    ],
  },
  {
    id: "custom",
    name: "Personalizado",
    description: "Empieza desde cero y arma el tuyo.",
    tagline: "Tú mandas.",
    hasTithe: false,
    allocations: [
      {
        key: "custom_1",
        label: "Categoría 1",
        percent: 100,
        color: "#3ecf8e",
        icon: "💰",
        type: "custom",
      },
    ],
  },
];

/**
 * Asignar una plantilla teniendo en cuenta la config de diezmo del usuario.
 * Si el usuario tiene tithe_enabled=true y un porcentaje custom (ej 12%),
 * ajustamos el bloque de diezmo a ese porcentaje y reducimos los otros
 * proporcionalmente.
 */
export function applyTitheConfig(
  allocations: BudgetAllocation[],
  tithePercent: number
): BudgetAllocation[] {
  const titheBlock = allocations.find((a) => a.type === "tithe");
  if (!titheBlock) return allocations;

  const oldTithe = titheBlock.percent;
  if (oldTithe === tithePercent) return allocations;

  const diff = tithePercent - oldTithe;
  if (diff === 0) return allocations;

  // Distribuir el diff entre los demás bloques proporcionalmente
  const others = allocations.filter((a) => a.type !== "tithe");
  const totalOther = others.reduce((s, a) => s + a.percent, 0);
  if (totalOther <= 0) return allocations;

  return allocations.map((a) => {
    if (a.type === "tithe") return { ...a, percent: tithePercent };
    const share = a.percent / totalOther;
    return { ...a, percent: Math.max(0, Math.round((a.percent - diff * share) * 10) / 10) };
  });
}

/**
 * Suma de porcentajes (debe ser 100, lo redondeamos para mostrar).
 */
export function totalPercent(allocations: BudgetAllocation[]): number {
  return Math.round(allocations.reduce((s, a) => s + a.percent, 0) * 10) / 10;
}

/**
 * Para una asignación dada, calcula:
 *  - presupuesto en pesos (con base un salario)
 *  - cuánto se ha gastado en este mes (sumando las categorías que pertenecen)
 *
 * IMPORTANTE: para asignaciones tipo 'tithe' usamos los pagos de diezmo.
 * Para asignaciones tipo 'savings' (ahorro) no se "gasta", se aporta — se
 * deja en 0 hasta el sprint que conecte metas con presupuesto.
 */
export interface AllocationProgress {
  allocation: BudgetAllocation;
  budget: number; // en pesos
  spent: number; // en pesos
  remaining: number;
  pct: number; // 0-100+ del gastado vs presupuesto
}

export function computeAllocationProgress(
  rule: BudgetRule | null,
  monthlyIncomeBase: number,
  spendingByCategory: Record<string, number>,
  titheTotalThisMonth: { due: number; paid: number } | null
): AllocationProgress[] {
  if (!rule) return [];

  return rule.allocations.map((alloc) => {
    const budget = (monthlyIncomeBase * alloc.percent) / 100;
    let spent = 0;

    if (alloc.type === "tithe") {
      // Para diezmo: gastado = lo entregado, presupuesto = lo debido
      spent = titheTotalThisMonth?.paid || 0;
      const due = titheTotalThisMonth?.due || budget;
      return {
        allocation: alloc,
        budget: due,
        spent,
        remaining: due - spent,
        pct: due > 0 ? (spent / due) * 100 : 0,
      };
    }

    if (alloc.type === "savings" || alloc.type === "custom") {
      // Por ahora 0 (en sprint futuro: conectar con goals)
      spent = 0;
    } else {
      // needs / wants: sumar las categorías asignadas
      const cats = alloc.categories || [];
      for (const catName of cats) {
        spent += spendingByCategory[catName] || 0;
      }
    }

    const remaining = budget - spent;
    const pct = budget > 0 ? (spent / budget) * 100 : 0;
    return { allocation: alloc, budget, spent, remaining, pct };
  });
}

/**
 * Color de la barra según el % gastado.
 * Verde < 70%, ámbar 70-90%, rojo >90%.
 */
export function progressColor(pct: number, baseColor: string): string {
  if (pct < 70) return baseColor;
  if (pct < 90) return "#f5a623";
  return "#e5484d";
}
