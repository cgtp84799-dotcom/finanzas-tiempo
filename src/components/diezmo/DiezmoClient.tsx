"use client";

import { useState, useTransition, useMemo } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Church,
  Check,
  X,
  Settings,
  Calendar,
  Heart,
  TrendingUp,
} from "lucide-react";
import { cn, formatMoney } from "@/lib/utils";
import type { TithePayment, TitheBase } from "@/types";

interface Props {
  currency: string;
  titheEnabled: boolean;
  tithePercentage: number;
  titheBase: TitheBase;
  churchName: string;
  payments: TithePayment[];
  year: number;
}

export function DiezmoClient({
  currency,
  titheEnabled,
  tithePercentage,
  titheBase,
  churchName,
  payments,
  year,
}: Props) {
  const router = useRouter();
  const supabase = createClient();
  const [isPending, startTransition] = useTransition();
  const [payModalFor, setPayModalFor] = useState<TithePayment | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  // Mes actual
  const now = new Date();
  const currentMonthIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  const currentMonth = payments.find((p) => p.month === currentMonthIso);

  // Estadísticas del año
  const yearStats = useMemo(() => {
    const totalDue = payments.reduce((s, p) => s + Number(p.due_amount), 0);
    const totalPaid = payments.reduce((s, p) => s + Number(p.paid_amount), 0);
    const monthsComplete = payments.filter((p) => p.is_complete).length;
    return { totalDue, totalPaid, monthsComplete, totalMonths: payments.length };
  }, [payments]);

  if (!titheEnabled) {
    return (
      <ActivateTithe
        currency={currency}
        onActivated={() => router.refresh()}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Card del mes en curso - hero */}
      <CurrentMonthCard
        payment={currentMonth}
        currency={currency}
        monthLabel={now.toLocaleString("es-CO", { month: "long", year: "numeric" })}
        onMarkPaid={() =>
          setPayModalFor(
            currentMonth ||
              ({
                id: "",
                user_id: "",
                month: currentMonthIso,
                due_amount: 0,
                paid_amount: 0,
                paid_to: churchName || null,
                payment_date: null,
                notes: null,
                is_complete: false,
                created_at: "",
                updated_at: "",
              } as TithePayment)
          )
        }
      />

      {/* Stats del año */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <StatBox
          label={`Entregado en ${year}`}
          value={formatMoney(yearStats.totalPaid, currency)}
          icon={<Heart className="w-4 h-4" />}
          color="#c4a574"
        />
        <StatBox
          label={`Por entregar en ${year}`}
          value={formatMoney(
            Math.max(0, yearStats.totalDue - yearStats.totalPaid),
            currency
          )}
          icon={<Calendar className="w-4 h-4" />}
          color={
            yearStats.totalDue - yearStats.totalPaid > 0 ? "#f5a623" : "#3ecf8e"
          }
        />
        <StatBox
          label="Meses completos"
          value={`${yearStats.monthsComplete} / ${yearStats.totalMonths}`}
          icon={<TrendingUp className="w-4 h-4" />}
          color="#3ecf8e"
        />
      </div>

      {/* Histórico */}
      <section className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Histórico {year}</h2>
            <p className="text-xs text-fg-subtle">
              {tithePercentage}% del {titheBase === "net" ? "neto" : "bruto"}
              {churchName && ` · ${churchName}`}
            </p>
          </div>
          <button
            onClick={() => setShowSettings(true)}
            className="btn-ghost text-xs"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>

        {payments.length === 0 ? (
          <div className="p-10 text-center">
            <Church className="w-10 h-10 mx-auto text-fg-subtle mb-3" />
            <p className="text-sm text-fg-muted">
              Aún no tienes registros este año.
            </p>
            <p className="text-xs text-fg-subtle mt-1">
              Cuando registres ingresos, aparecerá aquí el diezmo del mes.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {payments.map((p) => (
              <PaymentRow
                key={p.id || p.month}
                payment={p}
                currency={currency}
                onMarkPaid={() => setPayModalFor(p)}
              />
            ))}
          </ul>
        )}
      </section>

      {/* Modal de marcar como entregado */}
      {payModalFor && (
        <PayModal
          payment={payModalFor}
          currency={currency}
          defaultChurch={churchName}
          isPending={isPending}
          onClose={() => setPayModalFor(null)}
          onConfirm={async (amount, paidTo, notes) => {
            startTransition(async () => {
              const month = payModalFor.month;
              // Llamar a markTithePaid via API
              const res = await fetch("/api/diezmo/pagar", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ month, amount, paid_to: paidTo, notes }),
              });
              if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                alert("No pude marcar el pago: " + (err.error || "error"));
                return;
              }
              setPayModalFor(null);
              router.refresh();
            });
          }}
        />
      )}

      {/* Modal de settings */}
      {showSettings && (
        <SettingsModal
          currentPct={tithePercentage}
          currentBase={titheBase}
          currentChurch={churchName}
          isPending={isPending}
          onClose={() => setShowSettings(false)}
          onSave={async (pct, base, church) => {
            startTransition(async () => {
              const { error } = await supabase
                .from("profiles")
                .update({
                  tithe_percentage: pct,
                  tithe_base: base,
                  church_name: church,
                })
                .eq("id", (await supabase.auth.getUser()).data.user?.id);
              if (error) {
                alert("No pude guardar: " + error.message);
                return;
              }
              await supabase.rpc("recalc_tithe_history", {
                p_user_id: (await supabase.auth.getUser()).data.user?.id,
              });
              setShowSettings(false);
              router.refresh();
            });
          }}
          onDeactivate={async () => {
            if (!confirm("¿Desactivar el diezmo? Tu histórico se conserva.")) return;
            startTransition(async () => {
              await supabase
                .from("profiles")
                .update({ tithe_enabled: false })
                .eq("id", (await supabase.auth.getUser()).data.user?.id);
              router.refresh();
            });
          }}
        />
      )}
    </div>
  );
}

function CurrentMonthCard({
  payment,
  currency,
  monthLabel,
  onMarkPaid,
}: {
  payment: TithePayment | undefined;
  currency: string;
  monthLabel: string;
  onMarkPaid: () => void;
}) {
  const due = Number(payment?.due_amount || 0);
  const paid = Number(payment?.paid_amount || 0);
  const remaining = Math.max(0, due - paid);
  const isComplete = payment?.is_complete || false;
  const pct = due > 0 ? Math.min(100, (paid / due) * 100) : 0;

  return (
    <section className="card p-6 bg-gradient-to-br from-holy-subtle via-bg-elevated to-bg-elevated relative overflow-hidden">
      <div className="absolute top-0 right-0 opacity-5 text-9xl">⛪</div>
      <div className="relative">
        <p className="text-xs text-fg-muted uppercase tracking-wide mb-1">
          Diezmo de {monthLabel}
        </p>
        {due === 0 ? (
          <>
            <h2 className="text-3xl font-semibold mb-1">{formatMoney(0, currency)}</h2>
            <p className="text-sm text-fg-muted">
              Cuando registres ingresos, aparecerá aquí el cálculo.
            </p>
          </>
        ) : (
          <>
            <div className="flex items-end gap-3 mb-3">
              <h2 className="text-4xl font-semibold tabular-nums">
                {formatMoney(due, currency)}
              </h2>
              {isComplete && (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-success/10 text-success text-xs mb-1">
                  <Check className="w-3 h-3" />
                  Entregado
                </span>
              )}
            </div>

            <div className="h-2 bg-bg-subtle rounded-full overflow-hidden mb-2">
              <div
                className="h-full transition-all duration-500"
                style={{
                  width: `${pct}%`,
                  backgroundColor: isComplete ? "#3ecf8e" : "#c4a574",
                }}
              />
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-fg-muted tabular-nums">
                Entregado: {formatMoney(paid, currency)}
              </span>
              <span
                className={cn(
                  "tabular-nums font-medium",
                  remaining > 0 ? "text-fg" : "text-success"
                )}
              >
                {remaining > 0
                  ? `Restan ${formatMoney(remaining, currency)}`
                  : "Completo"}
              </span>
            </div>

            {!isComplete && (
              <button
                onClick={onMarkPaid}
                className="btn-primary mt-5 w-full md:w-auto"
                style={{ backgroundColor: "#c4a574" }}
              >
                <Check className="w-4 h-4" />
                Marcar como entregado
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function StatBox({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <div className="card p-4">
      <div
        className="flex items-center gap-2 text-sm mb-1.5"
        style={{ color }}
      >
        {icon}
        <span className="text-fg-muted">{label}</span>
      </div>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function PaymentRow({
  payment,
  currency,
  onMarkPaid,
}: {
  payment: TithePayment;
  currency: string;
  onMarkPaid: () => void;
}) {
  const monthLabel = new Date(payment.month + "T00:00:00").toLocaleString("es-CO", {
    month: "long",
    year: "numeric",
  });
  const due = Number(payment.due_amount);
  const paid = Number(payment.paid_amount);

  return (
    <li className="px-5 py-3 flex items-center gap-4 hover:bg-bg-hover transition-colors">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium capitalize">{monthLabel}</p>
        {payment.paid_to && (
          <p className="text-xs text-fg-subtle truncate">{payment.paid_to}</p>
        )}
      </div>
      <div className="text-right">
        <p className="text-sm tabular-nums">
          {formatMoney(paid, currency)}{" "}
          <span className="text-fg-subtle">/ {formatMoney(due, currency)}</span>
        </p>
        {payment.payment_date && (
          <p className="text-xs text-fg-subtle">
            {new Date(payment.payment_date).toLocaleDateString("es-CO", {
              day: "2-digit",
              month: "short",
            })}
          </p>
        )}
      </div>
      {payment.is_complete ? (
        <span className="text-success">
          <Check className="w-4 h-4" />
        </span>
      ) : (
        <button onClick={onMarkPaid} className="btn-secondary text-xs">
          Pagar
        </button>
      )}
    </li>
  );
}

function PayModal({
  payment,
  currency,
  defaultChurch,
  isPending,
  onClose,
  onConfirm,
}: {
  payment: TithePayment;
  currency: string;
  defaultChurch: string;
  isPending: boolean;
  onClose: () => void;
  onConfirm: (amount: number, paidTo: string, notes: string) => void;
}) {
  const due = Number(payment.due_amount);
  const alreadyPaid = Number(payment.paid_amount);
  const remaining = Math.max(0, due - alreadyPaid);

  const [amount, setAmount] = useState(remaining > 0 ? remaining : due);
  const [paidTo, setPaidTo] = useState(payment.paid_to || defaultChurch || "");
  const [notes, setNotes] = useState(payment.notes || "");

  const monthLabel = new Date(payment.month + "T00:00:00").toLocaleString("es-CO", {
    month: "long",
    year: "numeric",
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
      onClick={onClose}
    >
      <div
        className="bg-bg-elevated rounded-t-2xl md:rounded-2xl w-full max-w-md p-5 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold capitalize">Marcar diezmo: {monthLabel}</h3>
          <button onClick={onClose} className="text-fg-subtle hover:text-fg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="label">Monto entregado</label>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="input text-lg tabular-nums"
            />
            {due > 0 && (
              <p className="text-xs text-fg-subtle mt-1">
                Total debido: {formatMoney(due, currency)}
                {alreadyPaid > 0 &&
                  ` · Ya entregado: ${formatMoney(alreadyPaid, currency)}`}
              </p>
            )}
          </div>

          <div>
            <label className="label">A quién</label>
            <input
              type="text"
              value={paidTo}
              onChange={(e) => setPaidTo(e.target.value)}
              placeholder="Iglesia, ministerio, persona"
              className="input"
            />
          </div>

          <div>
            <label className="label">Notas (opcional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Opcional"
              className="input"
            />
          </div>

          <div className="flex gap-2 justify-end">
            <button onClick={onClose} className="btn-ghost text-sm">
              Cancelar
            </button>
            <button
              onClick={() => onConfirm(amount, paidTo, notes)}
              disabled={isPending || amount <= 0}
              className="btn-primary text-sm"
              style={{ backgroundColor: "#c4a574" }}
            >
              <Check className="w-4 h-4" />
              Confirmar entrega
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SettingsModal({
  currentPct,
  currentBase,
  currentChurch,
  isPending,
  onClose,
  onSave,
  onDeactivate,
}: {
  currentPct: number;
  currentBase: TitheBase;
  currentChurch: string;
  isPending: boolean;
  onClose: () => void;
  onSave: (pct: number, base: TitheBase, church: string) => void;
  onDeactivate: () => void;
}) {
  const [pct, setPct] = useState(currentPct);
  const [base, setBase] = useState<TitheBase>(currentBase);
  const [church, setChurch] = useState(currentChurch);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
      onClick={onClose}
    >
      <div
        className="bg-bg-elevated rounded-t-2xl md:rounded-2xl w-full max-w-md p-5 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold">Configuración del diezmo</h3>
          <button onClick={onClose} className="text-fg-subtle hover:text-fg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="label">Porcentaje</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={pct}
                onChange={(e) => setPct(Number(e.target.value))}
                step="0.5"
                min="0"
                max="50"
                className="input w-24 tabular-nums"
              />
              <span className="text-sm text-fg-muted">%</span>
            </div>
          </div>

          <div>
            <label className="label">Base de cálculo</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setBase("gross")}
                className={cn(
                  "p-3 rounded-md border text-sm text-left",
                  base === "gross"
                    ? "bg-accent-subtle border-accent text-accent"
                    : "border-border text-fg-muted"
                )}
              >
                <p className="font-medium">Bruto</p>
                <p className="text-xs opacity-70">Sobre el total recibido</p>
              </button>
              <button
                onClick={() => setBase("net")}
                className={cn(
                  "p-3 rounded-md border text-sm text-left",
                  base === "net"
                    ? "bg-accent-subtle border-accent text-accent"
                    : "border-border text-fg-muted"
                )}
              >
                <p className="font-medium">Neto</p>
                <p className="text-xs opacity-70">Después de impuestos</p>
              </button>
            </div>
          </div>

          <div>
            <label className="label">Iglesia o ministerio</label>
            <input
              type="text"
              value={church}
              onChange={(e) => setChurch(e.target.value)}
              placeholder="Nombre opcional"
              className="input"
            />
          </div>

          <div className="flex gap-2 justify-between pt-2">
            <button
              onClick={onDeactivate}
              className="btn-ghost text-sm text-danger"
            >
              Desactivar
            </button>
            <button
              onClick={() => onSave(pct, base, church)}
              disabled={isPending}
              className="btn-primary text-sm"
            >
              Guardar
            </button>
          </div>
          <p className="text-[11px] text-fg-subtle pt-1">
            Si cambias el % o la base, se recalcula el histórico del año en curso.
          </p>
        </div>
      </div>
    </div>
  );
}

function ActivateTithe({
  currency,
  onActivated,
}: {
  currency: string;
  onActivated: () => void;
}) {
  void currency;
  const supabase = createClient();
  const [isPending, startTransition] = useTransition();
  const [pct, setPct] = useState(10);
  const [base, setBase] = useState<TitheBase>("gross");
  const [church, setChurch] = useState("");

  const activate = () => {
    startTransition(async () => {
      const userRes = await supabase.auth.getUser();
      const userId = userRes.data.user?.id;
      if (!userId) return;
      const { error } = await supabase
        .from("profiles")
        .update({
          tithe_enabled: true,
          tithe_percentage: pct,
          tithe_base: base,
          church_name: church || null,
        })
        .eq("id", userId);
      if (error) {
        alert("No pude activar: " + error.message);
        return;
      }
      await supabase.rpc("recalc_tithe_history", { p_user_id: userId });
      onActivated();
    });
  };

  return (
    <div className="card p-6 max-w-lg">
      <Church className="w-10 h-10 text-holy mb-3" />
      <h2 className="font-semibold text-lg mb-1">Activar diezmo</h2>
      <p className="text-sm text-fg-muted mb-5">
        Cuando registres ingresos, Mayordomo calculará automáticamente cuánto
        debes apartar y lo verás siempre claro.
      </p>

      <div className="space-y-4">
        <div>
          <label className="label">Porcentaje</label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={pct}
              onChange={(e) => setPct(Number(e.target.value))}
              step="0.5"
              min="0"
              max="50"
              className="input w-24 tabular-nums"
            />
            <span className="text-sm text-fg-muted">% (lo común es 10)</span>
          </div>
        </div>

        <div>
          <label className="label">Base</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setBase("gross")}
              className={cn(
                "p-3 rounded-md border text-sm text-left",
                base === "gross"
                  ? "bg-accent-subtle border-accent text-accent"
                  : "border-border text-fg-muted"
              )}
            >
              <p className="font-medium">Bruto</p>
              <p className="text-xs opacity-70">Sobre el total recibido</p>
            </button>
            <button
              onClick={() => setBase("net")}
              className={cn(
                "p-3 rounded-md border text-sm text-left",
                base === "net"
                  ? "bg-accent-subtle border-accent text-accent"
                  : "border-border text-fg-muted"
              )}
            >
              <p className="font-medium">Neto</p>
              <p className="text-xs opacity-70">Después de impuestos</p>
            </button>
          </div>
        </div>

        <div>
          <label className="label">Iglesia o ministerio (opcional)</label>
          <input
            type="text"
            value={church}
            onChange={(e) => setChurch(e.target.value)}
            placeholder="Ej: Iglesia Cristiana XYZ"
            className="input"
          />
        </div>

        <button
          onClick={activate}
          disabled={isPending}
          className="btn-primary w-full"
          style={{ backgroundColor: "#c4a574" }}
        >
          Activar
        </button>
      </div>
    </div>
  );
}
