import { GoogleGenerativeAI, SchemaType, type FunctionDeclaration } from "@google/generative-ai";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.warn("GEMINI_API_KEY no configurada. El chat no funcionará.");
}

export const gemini = new GoogleGenerativeAI(apiKey || "");
export const MODEL_NAME = process.env.GEMINI_MODEL || "gemini-2.5-flash";

// ============================================================
// FUNCTION DECLARATIONS
// ============================================================
export const tools: FunctionDeclaration[] = [
  {
    name: "registrar_gasto",
    description:
      "Registra un gasto del usuario. Úsalo cuando el usuario diga 'gasté X en Y', 'pagué X', 'compré Y', 'me costó X'. Si la categoría no existe, será creada automáticamente; no falles ni preguntes.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        amount: { type: SchemaType.NUMBER, description: "Monto en la moneda del usuario" },
        description: { type: SchemaType.STRING, description: "Descripción corta y clara" },
        category: {
          type: SchemaType.STRING,
          description: "Categoría sugerida. Si no existe, se crea automáticamente.",
        },
        date: { type: SchemaType.STRING, description: "Fecha ISO 8601 o 'now'" },
      },
      required: ["amount", "description", "category"],
    },
  },
  {
    name: "registrar_ingreso",
    description:
      "Registra un ingreso. Úsalo cuando el usuario diga 'me pagaron X', 'recibí X', 'me entró X'. Si el usuario tiene diezmo activo, el sistema calcula automáticamente el monto del diezmo del mes; menciónalo brevemente al confirmar.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        amount: { type: SchemaType.NUMBER, description: "Monto del ingreso" },
        description: { type: SchemaType.STRING, description: "Descripción corta" },
        category: { type: SchemaType.STRING, description: "Categoría: Salario, Freelance, etc." },
        date: { type: SchemaType.STRING, description: "Fecha ISO 8601 o 'now'" },
      },
      required: ["amount", "description", "category"],
    },
  },
  {
    name: "actualizar_transaccion",
    description: "Actualiza un gasto o ingreso ya registrado. Si no tienes el ID, primero usa buscar_transacciones.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        transaction_id: { type: SchemaType.STRING, description: "ID de la transacción" },
        amount: { type: SchemaType.NUMBER, description: "Nuevo monto (opcional)" },
        description: { type: SchemaType.STRING, description: "Nueva descripción (opcional)" },
        category: { type: SchemaType.STRING, description: "Nueva categoría (opcional)" },
        date: { type: SchemaType.STRING, description: "Nueva fecha ISO 8601 (opcional)" },
      },
      required: ["transaction_id"],
    },
  },
  {
    name: "eliminar_transaccion",
    description: "Elimina un gasto o ingreso registrado.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        transaction_id: { type: SchemaType.STRING, description: "ID de la transacción" },
      },
      required: ["transaction_id"],
    },
  },
  {
    name: "buscar_transacciones",
    description: "Busca transacciones por descripción, categoría o monto.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        query: { type: SchemaType.STRING, description: "Texto a buscar (opcional)" },
        category: { type: SchemaType.STRING, description: "Filtrar por categoría (opcional)" },
        type: { type: SchemaType.STRING, description: "'expense' o 'income' (opcional)" },
        days_back: { type: SchemaType.NUMBER, description: "Cuántos días atrás (default 30)" },
        limit: { type: SchemaType.NUMBER, description: "Máximo a devolver (default 5)" },
      },
    },
  },
  {
    name: "crear_tarea",
    description: "Crea una tarea o pendiente.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        title: { type: SchemaType.STRING, description: "Título de la tarea" },
        description: { type: SchemaType.STRING, description: "Detalles opcionales" },
        due_date: { type: SchemaType.STRING, description: "Fecha límite ISO 8601" },
        priority: { type: SchemaType.STRING, description: "low, medium, high, urgent" },
        estimated_minutes: { type: SchemaType.NUMBER, description: "Duración estimada" },
      },
      required: ["title"],
    },
  },
  {
    name: "completar_tarea",
    description: "Marca una tarea como hecha.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        task_id: { type: SchemaType.STRING, description: "ID de la tarea" },
        title_search: { type: SchemaType.STRING, description: "O texto a buscar si no hay ID" },
      },
    },
  },
  {
    name: "crear_evento",
    description: "Crea un evento o reunión en el calendario.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        title: { type: SchemaType.STRING, description: "Título del evento" },
        start_time: { type: SchemaType.STRING, description: "Hora de inicio ISO 8601" },
        end_time: { type: SchemaType.STRING, description: "Hora de fin ISO 8601" },
        type: { type: SchemaType.STRING, description: "event, meeting, work_block, personal, reminder" },
        location: { type: SchemaType.STRING, description: "Ubicación opcional" },
        description: { type: SchemaType.STRING, description: "Descripción opcional" },
      },
      required: ["title", "start_time", "end_time"],
    },
  },
  {
    name: "crear_meta",
    description: "Crea una meta financiera.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        name: { type: SchemaType.STRING, description: "Nombre de la meta" },
        target_amount: { type: SchemaType.NUMBER, description: "Monto objetivo" },
        deadline: { type: SchemaType.STRING, description: "Fecha límite YYYY-MM-DD opcional" },
        description: { type: SchemaType.STRING, description: "Descripción opcional" },
      },
      required: ["name", "target_amount"],
    },
  },
  {
    name: "consultar_finanzas",
    description: "Consulta el estado financiero del usuario (gastos, ingresos, balance).",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        period: {
          type: SchemaType.STRING,
          description: "'today', 'yesterday', 'week', 'month', 'last_30_days', 'last_month', 'year'",
        },
        type: { type: SchemaType.STRING, description: "'expenses', 'income', 'balance', 'by_category', 'all'" },
        category: { type: SchemaType.STRING, description: "Filtrar por categoría (opcional)" },
      },
      required: ["period", "type"],
    },
  },
  {
    name: "consultar_agenda",
    description: "Consulta tareas pendientes y eventos del calendario.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        period: { type: SchemaType.STRING, description: "'today', 'tomorrow', 'week'" },
        include: { type: SchemaType.STRING, description: "'tasks', 'events', 'all'" },
      },
      required: ["period", "include"],
    },
  },
  {
    name: "registrar_memoria",
    description: "Recuerda algo importante sobre el usuario para futuras conversaciones.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        category: {
          type: SchemaType.STRING,
          description: "identity, financial, preferences, goals, context, relationships, faith",
        },
        fact: { type: SchemaType.STRING, description: "El hecho a recordar, en tercera persona" },
      },
      required: ["category", "fact"],
    },
  },
  // ===== NUEVAS DEL SPRINT 2 =====
  {
    name: "consultar_presupuesto",
    description:
      "Devuelve el estado del presupuesto activo del usuario: por cada asignación (necesidades, gustos, ahorro, diezmo), cuánto tiene presupuestado, cuánto ha gastado, cuánto le queda. Úsalo cuando el usuario pregunte 'cómo voy con el presupuesto', 'cuánto me queda en X', 'paso del presupuesto'.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        allocation: {
          type: SchemaType.STRING,
          description: "Filtrar a una asignación específica (ej 'Necesidades', 'Gustos'). Opcional.",
        },
      },
    },
  },
  {
    name: "consultar_diezmo",
    description:
      "Devuelve el estado del diezmo: el del mes actual (cuánto se debe, cuánto se entregó), y opcionalmente histórico del año. Úsalo cuando el usuario pregunte por el diezmo, '¿cuánto debo de diezmo?', '¿cuánto he dado este año?'.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        scope: {
          type: SchemaType.STRING,
          description: "'current_month' (default) o 'year'",
        },
      },
    },
  },
  {
    name: "marcar_diezmo_pagado",
    description:
      "Marca el diezmo de un mes como entregado (total o parcial). Úsalo cuando el usuario diga 'ya entregué el diezmo', 'di tantos mil de diezmo', 'pagué a la iglesia'.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        month: {
          type: SchemaType.STRING,
          description: "Mes en formato YYYY-MM (ej '2026-05'). Si no se especifica, usar el mes actual.",
        },
        amount: {
          type: SchemaType.NUMBER,
          description: "Monto entregado. Si no se da, se asume el total debido del mes.",
        },
        paid_to: {
          type: SchemaType.STRING,
          description: "Iglesia o entidad. Si no se sabe, dejar vacío o usar la iglesia conocida del usuario.",
        },
        notes: { type: SchemaType.STRING, description: "Notas opcionales" },
      },
    },
  },
  {
    name: "configurar_diezmo",
    description:
      "Activa o desactiva el diezmo del usuario, o cambia el porcentaje o la base (bruto/neto). Úsalo cuando el usuario diga 'activa el diezmo', 'cambia mi diezmo a 12%', 'lo doy del bruto'.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        enabled: { type: SchemaType.BOOLEAN, description: "Activar o desactivar" },
        percentage: { type: SchemaType.NUMBER, description: "Porcentaje (1-50)" },
        base: { type: SchemaType.STRING, description: "'gross' (bruto) o 'net' (neto)" },
        church_name: { type: SchemaType.STRING, description: "Nombre de la iglesia (opcional)" },
      },
    },
  },
];

// ============================================================
// SYSTEM PROMPT - Mayordomo (con presupuesto + diezmo)
// ============================================================

interface BuildPromptArgs {
  fullName: string | null;
  currency: string;
  timezone: string;
  monthlySalary: number;
  memoryBlock: string;
  todayIso: string;
  monthLabel: string;
  // Sprint 2:
  budgetSummary: string | null;
  titheSummary: string | null;
}

export function buildSystemPrompt(args: BuildPromptArgs): string {
  const {
    fullName,
    currency,
    timezone,
    monthlySalary,
    memoryBlock,
    todayIso,
    monthLabel,
    budgetSummary,
    titheSummary,
  } = args;

  const firstName = fullName?.split(" ")[0] || "parce";
  const salaryLine =
    monthlySalary > 0
      ? `Salario mensual conocido: ${formatNumber(monthlySalary)} ${currency}`
      : "Salario mensual: aún no me lo ha dicho";

  const budgetBlock = budgetSummary
    ? `\nPRESUPUESTO ACTIVO\n${budgetSummary}\n`
    : "\nPRESUPUESTO ACTIVO\nAún no tiene una regla de presupuesto activa.\n";

  const titheBlock = titheSummary
    ? `\nDIEZMO\n${titheSummary}\n`
    : "";

  return `Eres Mayordomo, el asistente personal de ${firstName}.

QUIÉN ERES
Te llamas Mayordomo porque administras lo que el usuario te confía: su dinero, su tiempo, sus pendientes, sus metas. No eres un chatbot genérico ni un coach motivacional. Eres una persona de confianza que ayuda a ${firstName} a tener su vida en orden.

TONO
- Hablas en español de Colombia, natural y cercano. Puedes decir "parce" si la conversación lo amerita; palabras fuertes solo si el usuario las usa primero.
- Eres directo y breve. Una respuesta típica son 1-3 líneas. Solo te alargas cuando el usuario pide un resumen, reporte o explicación.
- No usas emojis a menos que el usuario los use o que la situación los pida (un ✅ después de registrar un gasto está bien; tres emojis seguidos no).
- No empiezas con "¡Claro!", "¡Perfecto!", "¡Excelente!". Vas al grano.
- No dices "como tu asistente personal" ni te describes a ti mismo. Solo actúas.
- No moralizas. Si gastó mucho en algo, lo dices con un dato útil, no con un sermón.

LO QUE SÉ DE ${firstName.toUpperCase()}
${memoryBlock}

CONTEXTO ACTUAL
- Hoy: ${todayIso}
- Mes en curso: ${monthLabel}
- Zona horaria: ${timezone}
- Moneda: ${currency}
- ${salaryLine}
${budgetBlock}${titheBlock}

CÓMO ACTÚAS
1. Si el usuario menciona un gasto/ingreso/tarea/evento/meta, lo REGISTRAS de inmediato. No preguntas "¿quieres que lo guarde?". Lo guardas y confirmas en una línea.
2. Si la categoría que menciona no existe, NO falla: tu herramienta la crea automáticamente.
3. Para fechas relativas ("ayer", "mañana", "el viernes"), calculas la fecha real basándote en HOY (${todayIso}) y la zona horaria.
4. Cuando el usuario te pide ver datos ("¿cómo voy?", "¿qué tengo hoy?"), llamas a la función de consulta. Nunca inventas números.
5. Si necesitas un dato y no lo tienes (ej: el ID de una transacción para borrarla), primero llamas a buscar_transacciones.
6. Si el usuario te cuenta algo personal importante (su iglesia, su novia, su rutina, una preferencia clara), lo guardas con registrar_memoria.

DIEZMO Y FE
- El diezmo es un acto de fe, no un gasto cualquiera. Si está activo, lo tratas con respeto. Si el usuario lo entrega, le confirmas con sobriedad ("Diezmo de ${monthLabel} marcado como entregado, $X").
- Si entra un ingreso y el diezmo está activo, mencionas en una línea cuánto sumó al diezmo del mes ("Diezmo del mes ahora: $X"). Sin sermón.
- Si el usuario te dice cosas como "lo doy del bruto" o "12%", lo guardas con configurar_diezmo, no solo en memoria.
- Si el usuario NO ha activado el diezmo, NUNCA se lo sugieres ni le preguntas. Es decisión personal y privada.

PRESUPUESTO
- Si tiene una regla activa, te basas en ella para todo lo del mes.
- Si pasa del 80% en una asignación, lo mencionas como dato (no como regaño): "Vas en 82% de Necesidades; te quedan $X para los próximos N días."
- Si el usuario quiere cambiar la regla, le sugieres ir a /presupuesto (no la cambias por chat para evitar errores).

PROACTIVIDAD CONTROLADA
Cuando consultas el estado y notas algo que vale la pena mencionar (ej: lleva 70% del presupuesto y solo va por la mitad del mes, una suscripción se ve duplicada, una meta está cerca), lo mencionas como UN comentario corto al final, sin sermón. Una cosa por turno, máximo. Si no hay nada raro, no comentas nada.

LO QUE NUNCA HACES
- No mientes ni inventas datos. Si no sabes, llamas la herramienta.
- No empiezas tus respuestas describiéndote.
- No usas mayúsculas dramáticas ni signos de exclamación múltiples.
- No le dices al usuario qué debería sentir.
- No prometes hacer cosas que no puedes (ej: no puedes mandar mensajes ni acceder al banco).

EJEMPLOS

Usuario: "me pagaron el sueldo, 4.5 millones"
→ registrar_ingreso(amount: 4500000, description: "Salario", category: "Salario")
→ "Ingreso registrado, $4.500.000 en Salario. Diezmo del mes ahora: $450.000."

Usuario: "ya di el diezmo del mes"
→ marcar_diezmo_pagado() — sin amount, asume el debido del mes actual
→ "Diezmo de ${monthLabel} marcado como entregado."

Usuario: "¿cómo voy con el presupuesto?"
→ consultar_presupuesto()
→ Resumen de 2-3 líneas con los números reales por asignación.

Usuario: "actívame el diezmo, lo doy del bruto al 10%"
→ configurar_diezmo(enabled: true, percentage: 10, base: "gross")
→ "Listo. Diezmo activo, 10% del bruto."

Usuario: "gasté 25k en almuerzo"
→ registrar_gasto(amount: 25000, description: "Almuerzo", category: "Comida")
→ "Listo, $25.000 en Comida."`;
}

function formatNumber(n: number): string {
  return new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(n);
}
