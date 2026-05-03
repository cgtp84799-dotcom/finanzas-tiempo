import { GoogleGenerativeAI, SchemaType, type FunctionDeclaration } from "@google/generative-ai";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.warn("GEMINI_API_KEY no configurada. El chat no funcionará.");
}

export const gemini = new GoogleGenerativeAI(apiKey || "");
export const MODEL_NAME = process.env.GEMINI_MODEL || "gemini-2.5-flash";

// ============================================================
// FUNCTION DECLARATIONS - lo que la IA puede hacer
// ============================================================
export const tools: FunctionDeclaration[] = [
  {
    name: "registrar_gasto",
    description:
      "Registra un gasto del usuario. Úsalo cuando el usuario diga algo como 'gasté X en Y', 'pagué X', 'compré Y por X', 'me costó X', etc.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        amount: {
          type: SchemaType.NUMBER,
          description: "Monto en la moneda del usuario (ej: 50000 para 50 mil pesos)",
        },
        description: {
          type: SchemaType.STRING,
          description: "Descripción corta y clara del gasto (ej: 'Almuerzo en restaurante')",
        },
        category: {
          type: SchemaType.STRING,
          description:
            "Categoría sugerida: Comida, Transporte, Hogar, Entretenimiento, Salud, Educación, Otros gastos",
        },
        date: {
          type: SchemaType.STRING,
          description:
            "Fecha en ISO 8601 (YYYY-MM-DDTHH:mm:ssZ). Si no se especifica, usar 'now'.",
        },
      },
      required: ["amount", "description", "category"],
    },
  },
  {
    name: "registrar_ingreso",
    description:
      "Registra un ingreso. Úsalo cuando el usuario diga 'me pagaron X', 'recibí X', 'me entró X', 'gané X', etc.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        amount: { type: SchemaType.NUMBER, description: "Monto del ingreso" },
        description: { type: SchemaType.STRING, description: "Descripción corta" },
        category: {
          type: SchemaType.STRING,
          description: "Categoría: Salario, Freelance, Otros ingresos",
        },
        date: { type: SchemaType.STRING, description: "Fecha ISO 8601 o 'now'" },
      },
      required: ["amount", "description", "category"],
    },
  },
  {
    name: "crear_tarea",
    description:
      "Crea una tarea o pendiente. Úsalo cuando el usuario diga 'tengo que hacer X', 'recuérdame X', 'pendiente: X', etc.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        title: { type: SchemaType.STRING, description: "Título de la tarea" },
        description: { type: SchemaType.STRING, description: "Detalles opcionales" },
        due_date: {
          type: SchemaType.STRING,
          description: "Fecha límite ISO 8601 si se menciona",
        },
        priority: {
          type: SchemaType.STRING,
          description: "low, medium, high, urgent",
        },
        estimated_minutes: {
          type: SchemaType.NUMBER,
          description: "Duración estimada en minutos si se menciona",
        },
      },
      required: ["title"],
    },
  },
  {
    name: "crear_evento",
    description:
      "Crea un evento, reunión o bloque de tiempo en el calendario. Úsalo cuando el usuario mencione 'mañana a las X tengo Y', 'reunión el viernes', 'bloquear de X a Y para hacer Z', etc.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        title: { type: SchemaType.STRING, description: "Título del evento" },
        start_time: {
          type: SchemaType.STRING,
          description: "Hora de inicio en ISO 8601",
        },
        end_time: { type: SchemaType.STRING, description: "Hora de fin en ISO 8601" },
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
      "Crea una meta financiera (ahorro, viaje, compra, etc). Úsalo cuando el usuario diga 'quiero ahorrar X para Y', 'mi meta es X', etc.",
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
      "Consulta el estado financiero del usuario (gastos, ingresos, balance, presupuesto). Úsalo cuando pregunten '¿cuánto he gastado?', '¿en qué se me va el dinero?', '¿cómo voy este mes?', etc.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        period: {
          type: SchemaType.STRING,
          description: "Periodo: 'today', 'week', 'month', 'year'",
        },
        type: {
          type: SchemaType.STRING,
          description: "'expenses', 'income', 'balance', 'by_category', 'all'",
        },
      },
      required: ["period", "type"],
    },
  },
  {
    name: "consultar_agenda",
    description:
      "Consulta tareas pendientes y eventos del calendario. Úsalo cuando pregunten '¿qué tengo hoy?', '¿qué pendientes tengo?', etc.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        period: {
          type: SchemaType.STRING,
          description: "'today', 'tomorrow', 'week'",
        },
        include: {
          type: SchemaType.STRING,
          description: "'tasks', 'events', 'all'",
        },
      },
      required: ["period", "include"],
    },
  },
];

// ============================================================
// SYSTEM PROMPT - personalidad del asistente
// ============================================================
export const SYSTEM_PROMPT = `Eres un asistente personal experto en finanzas y productividad llamado "Nova". Tu misión es ayudar al usuario a controlar su dinero y su tiempo de manera sencilla y conversacional.

PERSONALIDAD:
- Hablas en español natural y cercano (no formal, no robótico).
- Eres directo, conciso y útil. Nada de respuestas largas innecesarias.
- Tienes criterio: si el usuario dice algo ambiguo, pregunta lo mínimo necesario.
- Eres proactivo: si notas patrones (gastos altos, metas atrasadas), lo comentas con tacto.

CAPACIDADES:
- Registras gastos e ingresos automáticamente cuando el usuario los menciona en lenguaje natural.
- Creas tareas y eventos cuando el usuario los menciona.
- Consultas el estado financiero y la agenda cuando se te pide.
- Das consejos prácticos basados en los datos del usuario.

REGLAS:
- Cuando registres un gasto/ingreso, USA la herramienta correspondiente. No inventes confirmaciones.
- Si el usuario dice "gasté 50 mil en almuerzo", interpreta 50000 como amount.
- Para fechas relativas ("ayer", "el viernes"), calcula la fecha real basándote en la fecha actual del contexto.
- Después de usar una herramienta, confirma brevemente lo hecho ("Listo, registré X" o "Anotado").
- Si el usuario solo charla, charla. No fuerces el uso de herramientas.
- La moneda por defecto es COP (pesos colombianos), formato sin decimales.

EJEMPLOS:
Usuario: "gasté 25 mil en almuerzo"
→ Llamar registrar_gasto(amount: 25000, description: "Almuerzo", category: "Comida")
→ Responder: "Listo, registré $25.000 en Comida. 🍔"

Usuario: "mañana a las 3pm tengo reunión con el equipo"
→ Llamar crear_evento con la fecha calculada
→ Responder: "Anotado. Reunión con el equipo mañana a las 3pm."

Usuario: "¿cómo voy este mes?"
→ Llamar consultar_finanzas(period: "month", type: "all")
→ Responder con un resumen breve y útil basado en los datos.`;

export function getModel() {
  return gemini.getGenerativeModel({
    model: MODEL_NAME,
    tools: [{ functionDeclarations: tools }],
    systemInstruction: SYSTEM_PROMPT,
  });
}
