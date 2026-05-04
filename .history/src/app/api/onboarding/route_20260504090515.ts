import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BUDGET_TEMPLATES, applyTitheConfig } from "@/lib/budget/templates";
import type { TitheBase } from "@/types";

interface OnboardingBody {
  fullName: string;
  monthlySalary: number;
  templateId: string;
  titheEnabled: boolean;
  tithePercentage: number;
  titheBase: TitheBase;
  churchName: string;
}

export async function POST(req: NextRequest) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: OnboardingBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  if (!body.fullName?.trim()) {
    return NextResponse.json({ error: "Nombre requerido" }, { status: 400 });
  }
  if (!body.monthlySalary || body.monthlySalary <= 0) {
    return NextResponse.json({ error: "Salario inválido" }, { status: 400 });
  }

  const template = BUDGET_TEMPLATES.find((t) => t.id === body.templateId);
  if (!template) {
    return NextResponse.json({ error: "Plantilla inválida" }, { status: 400 });
  }

  // 1) Actualizar perfil
  const { error: profileErr } = await supabase
    .from("profiles")
    .update({
      full_name: body.fullName.trim(),
      monthly_salary: body.monthlySalary,
      tithe_enabled: body.titheEnabled,
      tithe_percentage: body.titheEnabled ? body.tithePercentage : 10,
      tithe_base: body.titheBase,
      church_name: body.churchName?.trim() || null,
      onboarding_completed: true,
    })
    .eq("id", user.id);

  if (profileErr) {
    return NextResponse.json({ error: profileErr.message }, { status: 500 });
  }

  // 2) Construir las allocations finales según diezmo
  let allocations = template.allocations;

  if (template.hasTithe) {
    if (!body.titheEnabled) {
      // Quitar el bloque de diezmo y redistribuir su % al resto
      const titheBlock = allocations.find((a) => a.type === "tithe");
      const tithePct = titheBlock?.percent || 0;
      const others = allocations.filter((a) => a.type !== "tithe");
      const totalOther = others.reduce((s, a) => s + a.percent, 0);
      if (totalOther > 0) {
        allocations = others.map((a) => ({
          ...a,
          percent: Math.round((a.percent + (tithePct * a.percent) / totalOther) * 10) / 10,
        }));
      } else {
        allocations = others;
      }
    } else if (body.tithePercentage !== 10) {
      allocations = applyTitheConfig(allocations, body.tithePercentage);
    }
  } else {
    // Plantilla sin diezmo, pero usuario lo activó: agregar bloque
    if (body.titheEnabled) {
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
        body.tithePercentage
      );
    }
  }

  // 3) Crear regla y activarla
  const { data: rule, error: ruleErr } = await supabase
    .from("budget_rules")
    .insert({
      user_id: user.id,
      name: template.name,
      allocations,
      is_active: true,
    })
    .select()
    .single();

  if (ruleErr || !rule) {
    return NextResponse.json(
      { error: "No pude crear la regla: " + ruleErr?.message },
      { status: 500 }
    );
  }

  // 4) Marcar la regla activa en el perfil (el RPC asegura solo una)
  await supabase.rpc("set_active_budget_rule", { p_rule_id: rule.id });

  // 5) Si activó diezmo, recalcular histórico
  if (body.titheEnabled) {
    await supabase.rpc("recalc_tithe_history", { p_user_id: user.id });
  }

  // 6) Guardar memorias clave (para que la IA sepa de entrada quién es)
  const memories: Array<{ category: string; fact: string }> = [
    { category: "identity", fact: `Se llama ${body.fullName.trim()}` },
    {
      category: "financial",
      fact: `Su salario mensual es ${formatPesos(body.monthlySalary)}`,
    },
  ];
  if (body.titheEnabled) {
    const baseLabel = body.titheBase === "net" ? "neto" : "bruto";
    memories.push({
      category: "faith",
      fact: `Es cristiano y diezma ${body.tithePercentage}% del ${baseLabel}${
        body.churchName ? ` en ${body.churchName.trim()}` : ""
      }`,
    });
  }
  for (const m of memories) {
    await supabase.from("user_memories").insert({
      user_id: user.id,
      category: m.category,
      fact: m.fact,
      source: "user_set",
      is_pinned: true,
    });
  }

  return NextResponse.json({ ok: true });
}

function formatPesos(n: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(n);
}
