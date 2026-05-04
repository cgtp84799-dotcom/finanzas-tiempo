"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, ArrowRight, Check, Church } from "lucide-react";
import { cn } from "@/lib/utils";
import { BUDGET_TEMPLATES } from "@/lib/budget/templates";
import type { TitheBase } from "@/types";

interface Props {
  initialName: string;
  initialSalary: number;
}

export function OnboardingModal({ initialName, initialSalary }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState(initialName);
  const [salary, setSalary] = useState(initialSalary || 0);
  const [templateId, setTemplateId] = useState("70_20_10_tithe");
  const [titheEnabled, setTitheEnabled] = useState(true);
  const [tithePct, setTithePct] = useState(10);
  const [titheBase, setTitheBase] = useState<TitheBase>("gross");
  const [church, setChurch] = useState("");

  const finish = () => {
    setError(null);
    startTransition(async () => {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: name,
          monthlySalary: salary,
          templateId,
          titheEnabled,
          tithePercentage: tithePct,
          titheBase,
          churchName: church,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err.error || "Algo salió mal. Intenta de nuevo.");
        return;
      }
      router.refresh();
    });
  };

  const canNext1 = salary > 0 && name.trim().length > 0;

  return (
    <div className="fixed inset-0 z-50 bg-bg/95 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-bg-elevated rounded-2xl w-full max-w-lg p-6 my-8 animate-slide-up">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-md bg-gradient-to-br from-accent to-accent-hover flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="font-semibold">Bienvenido a Mayordomo</h2>
            <p className="text-xs text-fg-subtle">Paso {step} de 3</p>
          </div>
        </div>

        <div className="flex gap-1.5 mb-6">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={cn(
                "h-1 rounded-full flex-1 transition-colors",
                s <= step ? "bg-accent" : "bg-bg-subtle"
              )}
            />
          ))}
        </div>

        {error && (
          <div className="mb-4 px-3 py-2 rounded-md bg-danger/10 border border-danger/30 text-danger text-xs">
            {error}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5 animate-fade-in">
            <div>
              <h3 className="font-semibold mb-1">Empecemos por lo básico</h3>
              <p className="text-sm text-fg-muted">
                Tu salario me sirve para calcular el presupuesto y el diezmo.
                Solo se queda en tu cuenta.
              </p>
            </div>

            <div>
              <label className="label">¿Cómo te llamo?</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Tu nombre o apodo"
                className="input"
                autoFocus
              />
            </div>

            <div>
              <label className="label">Salario mensual</label>
              <input
                type="number"
                value={salary || ""}
                onChange={(e) => setSalary(Number(e.target.value))}
                placeholder="3000000"
                className="input text-lg tabular-nums"
              />
              <p className="text-xs text-fg-subtle mt-1">
                Lo que recibes en promedio cada mes (en pesos colombianos).
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setStep(2)}
                disabled={!canNext1}
                className="btn-primary"
              >
                Siguiente <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 animate-fade-in">
            <div>
              <h3 className="font-semibold mb-1">¿Cómo quieres distribuir tu plata?</h3>
              <p className="text-sm text-fg-muted">
                Elige una regla. Puedes cambiarla cuando quieras desde /presupuesto.
              </p>
            </div>

            <div className="space-y-2">
              {BUDGET_TEMPLATES.filter((t) => t.id !== "custom").map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => setTemplateId(tpl.id)}
                  className={cn(
                    "w-full text-left p-3 rounded-lg border transition-colors",
                    templateId === tpl.id
                      ? "border-accent bg-accent-subtle"
                      : "border-border hover:border-accent/50"
                  )}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-medium text-sm">{tpl.name}</span>
                    {tpl.hasTithe && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-holy-subtle text-holy">
                        diezmo
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-fg-subtle">{tpl.tagline}</p>
                </button>
              ))}
            </div>

            <div className="flex justify-between pt-2">
              <button onClick={() => setStep(1)} className="btn-ghost">
                Atrás
              </button>
              <button onClick={() => setStep(3)} className="btn-primary">
                Siguiente <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5 animate-fade-in">
            <div>
              <h3 className="font-semibold mb-1 flex items-center gap-2">
                <Church className="w-4 h-4 text-holy" />
                Diezmo
              </h3>
              <p className="text-sm text-fg-muted">
                Si das diezmo, lo incluyo en tu plan. Si no, no se menciona más.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setTitheEnabled(true)}
                className={cn(
                  "p-3 rounded-md border text-sm",
                  titheEnabled
                    ? "bg-accent-subtle border-accent text-accent"
                    : "border-border text-fg-muted"
                )}
              >
                Sí, doy diezmo
              </button>
              <button
                onClick={() => setTitheEnabled(false)}
                className={cn(
                  "p-3 rounded-md border text-sm",
                  !titheEnabled
                    ? "bg-accent-subtle border-accent text-accent"
                    : "border-border text-fg-muted"
                )}
              >
                No por ahora
              </button>
            </div>

            {titheEnabled && (
              <div className="space-y-4 animate-fade-in">
                <div>
                  <label className="label">Porcentaje</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={tithePct}
                      onChange={(e) => setTithePct(Number(e.target.value))}
                      step="0.5"
                      min="0"
                      max="50"
                      className="input w-24 tabular-nums"
                    />
                    <span className="text-sm text-fg-muted">%</span>
                  </div>
                </div>

                <div>
                  <label className="label">Base</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setTitheBase("gross")}
                      className={cn(
                        "p-2.5 rounded-md border text-sm text-left",
                        titheBase === "gross"
                          ? "bg-accent-subtle border-accent text-accent"
                          : "border-border text-fg-muted"
                      )}
                    >
                      <p className="font-medium">Bruto</p>
                      <p className="text-[11px] opacity-70">Total recibido</p>
                    </button>
                    <button
                      onClick={() => setTitheBase("net")}
                      className={cn(
                        "p-2.5 rounded-md border text-sm text-left",
                        titheBase === "net"
                          ? "bg-accent-subtle border-accent text-accent"
                          : "border-border text-fg-muted"
                      )}
                    >
                      <p className="font-medium">Neto</p>
                      <p className="text-[11px] opacity-70">Después de impuestos</p>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="label">Iglesia (opcional)</label>
                  <input
                    type="text"
                    value={church}
                    onChange={(e) => setChurch(e.target.value)}
                    placeholder="Nombre de tu iglesia"
                    className="input"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-between pt-2">
              <button onClick={() => setStep(2)} className="btn-ghost">
                Atrás
              </button>
              <button onClick={finish} disabled={isPending} className="btn-primary">
                <Check className="w-4 h-4" />
                {isPending ? "Guardando..." : "Listo, empezar"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
