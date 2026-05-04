import type { SupabaseClient } from "@supabase/supabase-js";
import type { TithePayment } from "@/types";

/**
 * Marca un pago de diezmo como entregado (parcial o total).
 * Si paidAmount === undefined, marca el due_amount completo como entregado.
 */
export async function markTithePaid(
  supabase: SupabaseClient,
  userId: string,
  month: string, // YYYY-MM-01
  paidAmount: number | undefined,
  paidTo: string | null,
  notes: string | null
): Promise<{ ok: boolean; error?: string; payment?: TithePayment }> {
  // Buscar el registro
  const { data: existing } = await supabase
    .from("tithe_payments")
    .select("*")
    .eq("user_id", userId)
    .eq("month", month)
    .maybeSingle();

  const dueAmount = existing?.due_amount || 0;
  const finalPaid =
    paidAmount !== undefined ? paidAmount : Math.max(dueAmount, existing?.paid_amount || 0);

  const updateData = {
    user_id: userId,
    month,
    due_amount: dueAmount,
    paid_amount: finalPaid,
    paid_to: paidTo,
    payment_date: new Date().toISOString(),
    notes,
    is_complete: finalPaid >= dueAmount && dueAmount > 0,
    updated_at: new Date().toISOString(),
  };

  if (existing) {
    const { data, error } = await supabase
      .from("tithe_payments")
      .update(updateData)
      .eq("id", existing.id)
      .select()
      .single();
    if (error) return { ok: false, error: error.message };
    return { ok: true, payment: data as TithePayment };
  }

  const { data, error } = await supabase
    .from("tithe_payments")
    .insert(updateData)
    .select()
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, payment: data as TithePayment };
}

/**
 * Diezmo del mes actual.
 */
export async function getCurrentMonthTithe(
  supabase: SupabaseClient,
  userId: string
): Promise<TithePayment | null> {
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;

  const { data } = await supabase
    .from("tithe_payments")
    .select("*")
    .eq("user_id", userId)
    .eq("month", month)
    .maybeSingle();

  return (data as TithePayment) || null;
}

/**
 * Histórico anual del diezmo.
 */
export async function getYearTitheHistory(
  supabase: SupabaseClient,
  userId: string,
  year: number
): Promise<TithePayment[]> {
  const start = `${year}-01-01`;
  const end = `${year}-12-01`;

  const { data } = await supabase
    .from("tithe_payments")
    .select("*")
    .eq("user_id", userId)
    .gte("month", start)
    .lte("month", end)
    .order("month", { ascending: false });

  return (data as TithePayment[]) || [];
}
