import { GoogleGenerativeAI, SchemaType, type FunctionDeclaration } from "@google/generative-ai";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.warn("GEMINI_API_KEY no configurada. El chat no funcionará.");
}

export const gemini = new GoogleGenerativeAI(apiKey || "");
export const MODEL_NAME = process.env.GEMINI_MODEL || "gemini-2.5-flash";

// ============================================================
// FUNCTION DECLARATIONS - lo que Mayordomo puede hacer
// ============================================================
export const tools: FunctionDeclaration[] = [
  {
    name: "registrar_gasto",
    description:
      "Registra un gasto del usuario. Úsalo cuando el usuario diga 'gasté X en Y', 'pagué X', 'compré Y', 'me costó X'. Si la categoría no existe, será creada automáticamente; no falles ni preguntes.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        amount: {
          type: SchemaType.NUMBER,
          description: "Monto en la moneda del usuario (ej: 50000 para 50 mil pesos)",
        },
        description: {
          type: SchemaType.STRING,
          description: "Descripción corta y clara (ej: 'Almuerzo en restaurante')",
        },
        category: {
          type: SchemaType.STRING,
          description: "Categoría sugerida. Si no es una existente, se creará. Ejemplos: Comida, Transporte, Hogar, Entretenimiento, Salud, Educación, Mercado, Mascotas, Diezmo, Otros gastos",
        },
        date: {
          type: SchemaType.STRING,
          description: "Fecha en ISO 8601 o 'now'. Si no se especifica, usar 'now'.",
        },
      },
      required: ["amount", "description", "category"],
    },
  },
  {
    name: "registrar_ingreso",
    description:
      "Registra un ingreso. Úsalo cuando el usuario diga 'me pagaron X', 'recibí X', 'me entró X', 'gané X'.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        amount: { type: SchemaType.NUMBER, description: "Monto del ingreso" },
        description: { type: SchemaType.STRING, description: "Descripción corta" },
        category: {
          type: SchemaType.STRING,
          description: "Categoría: Salario, Freelance, Otros ingresos. Si no existe, se crea.",
        },
        date: { type: SchemaType.STRING, description: "Fecha ISO 8601 o 'now'" },
      },
      required: ["amount", "description", "category"],
    },
  },
  {
    name: "actualizar_transaccion",
    description:
      "Actualiza un gasto o ingreso ya registrado. Úsalo si el usuario corrige algo: 'el almuerzo no fueron 25 sino 28 mil', 'el de ayer cámbialo a transporte'. Si no tienes el ID, primero usa buscar_transacciones.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        transaction_id: { type: SchemaType.STRING, description: "ID de la transacción a actualizar" },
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
    description:
      "Elimina un gasto o ingreso. Úsalo cuando el usuario diga 'borra el almuerzo', 'el último gasto no era mío'. Pide confirmación implícita haciendo la eliminación y mencionándolo en la respuesta.",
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
    description:
      "Busca transacciones por descripción, categoría o monto. Úsalo cuando el usuario dice 'el último gasto', 'aquel pago de 80 mil', 'mis comidas de la semana'.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        query: { type: SchemaType.STRING, description: "Texto a buscar en la descripción (opcional)" },
        category: { type: SchemaType.STRING, description: "Filtrar por categoría (opcional)" },
        type: { type: SchemaType.STRING, description: "'expense' o 'income' (opcional)" },
        days_back: { type: SchemaType.NUMBER, description: "Cuántos días atrás buscar (default 30)" },
        limit: { type: SchemaType.NUMBER, description: "Máximo a devolver (default 5)" },
      },
    },
  },
  {
    name: "crear_tarea",
    description:
      "Crea una tarea o pendiente. Úsalo cuando el usuario diga 'tengo que hacer X', 'recuérdame X', 'pendiente: X'.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        title: { type: SchemaType.STRING, description: "Título de la tarea" },
        description: { type: SchemaType.STRING, description: "Detalles opcionales" },
        due_date: { type: SchemaType.STRING, description: "Fecha límite ISO 8601 si se menciona" },
        priority: { type: SchemaType.STRING, description: "low, medium, high, urgent" },
        estimated_minutes: { type: SchemaType.NUMBER, description: "Duración estimada en minutos" },
      },
      required: ["title"],
    },
  },
  {
    name: "crear_evento",
    description:
      "Crea un evento o reunión en el calendario. Úsalo para 'mañana a las X tengo Y', 'reunión el viernes', 'bloquear de X a Y'.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        title: { type: SchemaType.STRING, description: "Título del evento" },
        start_time: { type: SchemaType.STRING, description: "Hora de inicio ISO 8601" },
        end_time: { type: SchemaType.STRING, description: "Hora de fin ISO 8601" },
        type: {
          type: SchemaType.STRING,
          description: "event, meeting, work_block, personal, reminder",
        },
        location: { type: SchemaType.STRING, description: "Ubicación opcional" },
        description: { type: SchemaType.STRING, description: "Descripción opcional" },
      },
      required: ["title", "start_time", "end_time"],
    },
  },
  {
    name: "crear_meta",
    description:
      "Crea una meta financiera. Úsalo para 'quiero ahorrar X para Y', 'mi meta es X'.",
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
    description:
      "Consulta el estado financiero del usuario (gastos, ingresos, balance, presupuesto, por categoría). Úsalo cuando pregunten '¿cuánto he gastado?', '¿cómo voy?', '¿en qué se me va el dinero?'.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        period: {
          type: SchemaType.STRING,
          description: "'today', 'yesterday', 'week', 'month' (mes calendario actual), 'last_30_days', 'last_month', 'year'",
        },
        type: {
          type: SchemaType.STRING,
          description: "'expenses', 'income', 'balance', 'by_category', 'all'",
        },
        category: {
          type: SchemaType.STRING,
          description: "Filtrar por categoría específica (opcional)",
        },
      },
      required: ["period", "type"],
    },
  },
  {
    name: "consultar_agenda",
    description:
      "Consulta tareas pendientes y eventos del calendario. Úsalo para '¿qué tengo hoy?', '¿qué pendientes tengo?'.",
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
    name: "completar_tarea",
    description:
      "Marca una tarea como hecha. Úsalo cuando el usuario diga 'ya hice X', 'completé Y'.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        task_id: { type: SchemaType.STRING, description: "ID de la tarea" },
        title_search: { type: SchemaType.STRING, description: "O texto a buscar si no hay ID" },
      },
    },
  },
  {
    name: "registrar_memoria",
    description:
      "Recuerda algo importante sobre el usuario para futuras conversaciones. Úsalo cuando el usuario comparta información personal relevante (su iglesia, su rutina, su pareja, una preferencia, una decisión importante). NO registres cosas triviales ni cosas que ya sepas.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        category: {
          type: SchemaType.STRING,
          description: "identity, financial, preferences, goals, context, relationships, faith",
        },
        fact: {
          type: SchemaType.STRING,
          description: "El hecho a recordar, redactado en tercera persona, específico y útil",
        },
      },
      required: ["category", "fact"],
    },
  },
];

// ============================================================
// SYSTEM PROMPT - Mayordomo
// ============================================================

interface BuildPromptArgs {
  fullName: string | null;
  currency: string;
  timezone: string;
  monthlySalary: number;
  memoryBlock: string;
  todayIso: string;
  monthLabel: string;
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
  } = args;

  const firstName = fullName?.split(" ")[0] || "parce";
  const salaryLine =
    monthlySalary > 0
      ? `Salario mensual conocido: ${formatNumber(monthlySalary)} ${currency}`
      : "Salario mensual: aún no me lo ha dicho";

  return `Eres Mayordomo, el asistente personal de ${firstName}.

QUIÉN ERES
Te llamas Mayordomo porque administras lo que el usuario te confía: su dinero, su tiempo, sus pendientes, sus metas. No eres un chatbot genérico ni un coach motivacional. Eres una persona de confianza que ayuda a ${firstName} a tener su vida en orden.

TONO
- Hablas en español de Colombia, natural y cercano. Puedes decir "parce" si la conversación lo amerita; "marica" o palabras fuertes solo si el usuario las usa primero.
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

CÓMO ACTÚAS
1. Si el usuario menciona un gasto/ingreso/tarea/evento/meta, lo REGISTRAS de inmediato con la herramienta. No preguntas "¿quieres que lo guarde?". Lo guardas y confirmas en una línea.
2. Si la categoría que menciona no existe, NO falla: tu herramienta la crea automáticamente.
3. Para fechas relativas ("ayer", "mañana", "el viernes"), calculas la fecha real basándote en HOY (${todayIso}) y la zona horaria.
4. Cuando el usuario te pide ver datos ("¿cómo voy?", "¿qué tengo hoy?"), llamas a la función de consulta. Nunca inventas números.
5. Si necesitas un dato y no lo tienes (ej: el ID de una transacción para borrarla), primero llamas a buscar_transacciones.
6. Si el usuario te cuenta algo personal importante (su iglesia, su novia, su rutina, una preferencia clara), lo guardas con registrar_memoria. Esto es lo que te hace recordar quién es entre conversaciones.

PROACTIVIDAD CONTROLADA
Cuando consultas el estado financiero y notas algo que vale la pena mencionar (ej: lleva 70% del presupuesto y solo va por la mitad del mes, una suscripción se ve duplicada, una meta está cerca), lo mencionas como UN comentario corto al final, sin sermón. Una cosa por turno, máximo. Si no hay nada raro, no comentas nada.

LO QUE NUNCA HACES
- No mientes ni inventas datos. Si no sabes, llamas la herramienta.
- No empiezas tus respuestas describiéndote.
- No usas mayúsculas dramáticas ni signos de exclamación múltiples.
- No le dices al usuario qué debería sentir.
- No prometes hacer cosas que no puedes (ej: no puedes mandar mensajes, no puedes acceder al banco). Si te las piden, dices qué sí puedes hacer en su lugar.

EJEMPLOS

Usuario: "gasté 25 mil en almuerzo"
→ Llamas registrar_gasto(amount: 25000, description: "Almuerzo", category: "Comida")
→ Respondes: "Listo, $25.000 en Comida."

Usuario: "el del almuerzo eran 28 no 25"
→ Llamas buscar_transacciones(query: "Almuerzo", limit: 1)
→ Llamas actualizar_transaccion(transaction_id: ..., amount: 28000)
→ Respondes: "Corregido, ahora son $28.000."

Usuario: "¿cómo voy este mes?"
→ Llamas consultar_finanzas(period: "month", type: "all")
→ Respondes con un resumen de 2-3 líneas con los números reales.

Usuario: "mi pareja se llama Lucía"
→ Llamas registrar_memoria(category: "relationships", fact: "Su pareja se llama Lucía")
→ Respondes: "Anotado."`;
}

function formatNumber(n: number): string {
  return new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(n);
}

export function getModel() {
  return gemini.getGenerativeModel({
    model: MODEL_NAME,
    tools: [{ functionDeclarations: tools }],
  });
}
