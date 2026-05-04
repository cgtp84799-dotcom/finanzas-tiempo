"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Send,
  Sparkles,
  Loader2,
  Plus,
  MessageSquare,
  Check,
  Wallet,
  Calendar,
  Target,
  Brain,
  Trash2,
  Pencil,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  tools?: Array<{ name: string; result: { ok?: boolean; [key: string]: unknown } }>;
  isStreaming?: boolean;
}

interface ConversationItem {
  id: string;
  title: string;
  last_message_at: string;
  message_count: number;
}

interface Props {
  initialMessages: Array<{ id: string; role: string; content: string; created_at: string }>;
  initialConversationId: string | null;
  conversations: ConversationItem[];
}

const SUGGESTIONS = [
  "Gasté 25 mil en almuerzo",
  "Me pagaron el sueldo",
  "¿Cómo voy este mes?",
  "Mañana 3pm reunión con el equipo",
  "Quiero ahorrar 5 millones para diciembre",
  "¿Qué tengo hoy?",
];

export function ChatInterface({
  initialMessages,
  initialConversationId,
  conversations,
}: Props) {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>(
    initialMessages.map((m) => ({
      id: m.id,
      role: m.role as "user" | "assistant",
      content: m.content,
    }))
  );
  const [conversationId, setConversationId] = useState<string | null>(initialConversationId);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const scrollToBottom = useCallback((smooth = true) => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: smooth ? "smooth" : "auto",
      });
    });
  }, []);

  useEffect(() => {
    scrollToBottom(false);
  }, [scrollToBottom]);

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, loading, scrollToBottom]);

  // Auto-grow textarea
  useEffect(() => {
    const ta = inputRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 160) + "px";
  }, [input]);

  const sendMessage = async (text: string) => {
    if (!text.trim() || loading) return;

    // Vibración suave en mobile (haptic feel)
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(8);
      } catch {
        /* ignore */
      }
    }

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
    };
    const assistantId = crypto.randomUUID();
    const assistantMsg: Message = {
      id: assistantId,
      role: "assistant",
      content: "",
      isStreaming: true,
      tools: [],
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput("");
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, conversation_id: conversationId }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const errText = await res.text().catch(() => "Error desconocido");
        throw new Error(errText);
      }

      // Parser SSE simple
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const ev of events) {
          if (!ev.trim()) continue;
          const lines = ev.split("\n");
          let eventName = "message";
          let dataStr = "";
          for (const line of lines) {
            if (line.startsWith("event: ")) eventName = line.slice(7).trim();
            else if (line.startsWith("data: ")) dataStr += line.slice(6);
          }
          if (!dataStr) continue;

          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(dataStr);
          } catch {
            continue;
          }

          if (eventName === "meta") {
            if (payload.conversation_id && !conversationId) {
              setConversationId(payload.conversation_id as string);
            }
          } else if (eventName === "tool") {
            const toolEntry = {
              name: payload.name as string,
              result: payload.result as { ok?: boolean; [key: string]: unknown },
            };
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, tools: [...(m.tools || []), toolEntry] }
                  : m
              )
            );
          } else if (eventName === "delta") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: m.content + (payload.text as string) }
                  : m
              )
            );
          } else if (eventName === "done") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: payload.reply as string, isStreaming: false }
                  : m
              )
            );
          } else if (eventName === "error") {
            throw new Error(payload.message as string || "Error en stream");
          }
        }
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      console.error(err);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: "Hubo un problema. ¿Intentamos de nuevo?",
                isStreaming: false,
              }
            : m
        )
      );
    } finally {
      setLoading(false);
      abortRef.current = null;
      inputRef.current?.focus();
      // Refrescar sidebar de conversaciones (para que aparezca la nueva)
      router.refresh();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const startNewConversation = () => {
    setMessages([]);
    setConversationId(null);
    inputRef.current?.focus();
  };

  const isEmpty = messages.length === 0;

  return (
    <div className="flex h-full">
      {/* Sidebar de conversaciones */}
      <aside
        className={cn(
          "border-r border-border bg-bg-elevated flex-col transition-all",
          showHistory ? "flex w-64" : "hidden md:flex md:w-56"
        )}
      >
        <div className="p-3 border-b border-border">
          <button
            onClick={startNewConversation}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-md bg-bg-subtle hover:bg-bg-hover text-sm text-fg transition-colors"
          >
            <Plus className="w-4 h-4" />
            Nueva conversación
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {conversations.length === 0 ? (
            <p className="text-xs text-fg-subtle px-2 py-4 text-center">
              Sin conversaciones aún
            </p>
          ) : (
            conversations.map((c) => (
              <Link
                key={c.id}
                href={`/chat?c=${c.id}`}
                className={cn(
                  "block px-3 py-2 rounded-md text-sm mb-1 transition-colors truncate",
                  conversationId === c.id
                    ? "bg-accent-subtle text-accent"
                    : "text-fg-muted hover:text-fg hover:bg-bg-hover"
                )}
              >
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">{c.title}</span>
                </div>
                <p className="text-[10px] text-fg-subtle ml-5.5 mt-0.5">
                  {formatRelative(c.last_message_at)} · {c.message_count} msgs
                </p>
              </Link>
            ))
          )}
        </div>
      </aside>

      {/* Área principal */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header móvil */}
        <div className="md:hidden flex items-center justify-between px-4 h-12 border-b border-border">
          <button
            onClick={() => setShowHistory((v) => !v)}
            className="text-sm text-fg-muted"
          >
            {showHistory ? "Ocultar" : "Conversaciones"}
          </button>
          <button onClick={startNewConversation} className="text-sm text-accent">
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Mensajes */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 md:px-8 py-6">
          {isEmpty ? (
            <EmptyChat onSuggestion={sendMessage} />
          ) : (
            <div className="max-w-3xl mx-auto space-y-4">
              {messages.map((msg) => (
                <MessageBubble key={msg.id} message={msg} />
              ))}
              {loading && messages[messages.length - 1]?.isStreaming && !messages[messages.length - 1]?.content && (
                <div className="flex items-center gap-2 text-fg-muted text-sm pl-12">
                  <ThinkingDots />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Input */}
        <div className="border-t border-border bg-bg-elevated px-4 md:px-8 py-3 safe-bottom">
          <form onSubmit={handleSubmit} className="max-w-3xl mx-auto">
            <div className="flex items-end gap-2 bg-bg-subtle border border-border rounded-xl p-2 focus-within:border-accent transition-colors">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Cuéntame qué pasó..."
                rows={1}
                className="flex-1 bg-transparent resize-none px-2 py-1.5 text-sm text-fg placeholder:text-fg-subtle focus:outline-none max-h-40"
                autoFocus
                disabled={loading}
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="w-9 h-9 rounded-md bg-accent text-white flex items-center justify-center disabled:opacity-30 hover:bg-accent-hover transition-colors flex-shrink-0"
                aria-label="Enviar"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="text-[10px] text-fg-subtle text-center mt-2">
              Mayordomo registra y consulta. Lo que digas se guarda en tus datos.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === "user";
  return (
    <div
      className={cn(
        "flex gap-3 animate-slide-up",
        isUser ? "justify-end" : "justify-start"
      )}
    >
      {!isUser && (
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-accent to-accent-hover flex items-center justify-center flex-shrink-0">
          <Sparkles className="w-4 h-4 text-white" />
        </div>
      )}
      <div className={cn("max-w-[85%]", isUser ? "items-end" : "items-start")}>
        {/* Tools usadas (chips antes del mensaje) */}
        {!isUser && message.tools && message.tools.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-1.5">
            {message.tools.map((t, i) => (
              <ToolChip key={i} name={t.name} ok={t.result?.ok !== false} />
            ))}
          </div>
        )}
        <div
          className={cn(
            "rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap break-words",
            isUser
              ? "bg-accent text-white rounded-br-md"
              : "bg-bg-elevated border border-border text-fg rounded-bl-md"
          )}
        >
          {message.content}
          {message.isStreaming && message.content.length > 0 && (
            <span className="inline-block w-1 h-4 bg-fg-muted ml-0.5 animate-pulse-soft align-middle" />
          )}
        </div>
      </div>
    </div>
  );
}

const TOOL_LABELS: Record<string, { label: string; icon: React.ReactNode; tone: string }> = {
  registrar_gasto: { label: "Gasto registrado", icon: <Wallet className="w-3 h-3" />, tone: "success" },
  registrar_ingreso: { label: "Ingreso registrado", icon: <Wallet className="w-3 h-3" />, tone: "success" },
  actualizar_transaccion: { label: "Movimiento actualizado", icon: <Pencil className="w-3 h-3" />, tone: "neutral" },
  eliminar_transaccion: { label: "Movimiento eliminado", icon: <Trash2 className="w-3 h-3" />, tone: "warning" },
  buscar_transacciones: { label: "Buscando", icon: <Search className="w-3 h-3" />, tone: "neutral" },
  crear_tarea: { label: "Tarea creada", icon: <Check className="w-3 h-3" />, tone: "success" },
  completar_tarea: { label: "Tarea hecha", icon: <Check className="w-3 h-3" />, tone: "success" },
  crear_evento: { label: "Evento creado", icon: <Calendar className="w-3 h-3" />, tone: "success" },
  crear_meta: { label: "Meta creada", icon: <Target className="w-3 h-3" />, tone: "success" },
  consultar_finanzas: { label: "Mirando tus finanzas", icon: <Wallet className="w-3 h-3" />, tone: "neutral" },
  consultar_agenda: { label: "Mirando agenda", icon: <Calendar className="w-3 h-3" />, tone: "neutral" },
  registrar_memoria: { label: "Recordando", icon: <Brain className="w-3 h-3" />, tone: "neutral" },
};

function ToolChip({ name, ok }: { name: string; ok: boolean }) {
  const t = TOOL_LABELS[name] || { label: name, icon: null, tone: "neutral" };
  const toneClass =
    !ok
      ? "bg-danger/10 text-danger border-danger/20"
      : t.tone === "success"
      ? "bg-success/10 text-success border-success/20"
      : t.tone === "warning"
      ? "bg-warning/10 text-warning border-warning/20"
      : "bg-bg-hover text-fg-muted border-border";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] border font-medium",
        toneClass
      )}
    >
      {t.icon}
      {t.label}
    </span>
  );
}

function ThinkingDots() {
  const messages = [
    "Pensando",
    "Calculando",
    "Buscando en tus datos",
    "Anotando",
    "Revisando",
  ];
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setIdx((i) => (i + 1) % messages.length), 1500);
    return () => clearInterval(id);
  }, [messages.length]);
  return (
    <>
      <span className="flex gap-1">
        <span className="w-1.5 h-1.5 rounded-full bg-fg-muted animate-pulse-soft" />
        <span
          className="w-1.5 h-1.5 rounded-full bg-fg-muted animate-pulse-soft"
          style={{ animationDelay: "150ms" }}
        />
        <span
          className="w-1.5 h-1.5 rounded-full bg-fg-muted animate-pulse-soft"
          style={{ animationDelay: "300ms" }}
        />
      </span>
      {messages[idx]}…
    </>
  );
}

function EmptyChat({ onSuggestion }: { onSuggestion: (text: string) => void }) {
  return (
    <div className="max-w-2xl mx-auto text-center pt-12 md:pt-20">
      <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-accent to-accent-hover flex items-center justify-center mx-auto mb-5">
        <Sparkles className="w-7 h-7 text-white" />
      </div>
      <h2 className="text-2xl font-semibold mb-2">Hola, soy Mayordomo</h2>
      <p className="text-fg-muted mb-8">
        Cuéntame qué pasó. Yo me encargo de organizar tu plata y tu tiempo.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-xl mx-auto">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            onClick={() => onSuggestion(s)}
            className="text-left text-sm px-4 py-3 rounded-lg border border-border bg-bg-elevated hover:border-accent/50 hover:bg-bg-hover transition-colors"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

function formatRelative(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return "ahora";
  if (diffMin < 60) return `${diffMin}m`;
  if (diffHr < 24) return `${diffHr}h`;
  if (diffDay < 7) return `${diffDay}d`;
  return d.toLocaleDateString("es-CO", { day: "2-digit", month: "short" });
}
