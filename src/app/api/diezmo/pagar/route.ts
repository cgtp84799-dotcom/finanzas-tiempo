import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { markTithePaid } from "@/lib/tithe";

export async function POST(req: NextRequest) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    month: string;
    amount?: number;
    paid_to?: string | null;
    notes?: string | null;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  if (!body.month) {
    return NextResponse.json({ error: "Falta month" }, { status: 400 });
  }

  // Normalizar a YYYY-MM-01
  let monthDate = body.month;
  if (/^\d{4}-\d{2}$/.test(monthDate)) {
    monthDate = `${monthDate}-01`;
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(monthDate)) {
    monthDate = monthDate.substring(0, 7) + "-01";
  } else {
    return NextResponse.json({ error: "Formato de mes inválido" }, { status: 400 });
  }

  const result = await markTithePaid(
    supabase,
    user.id,
    monthDate,
    body.amount,
    body.paid_to || null,
    body.notes || null
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 500 });
  }

  return NextResponse.json({ ok: true, payment: result.payment });
}
