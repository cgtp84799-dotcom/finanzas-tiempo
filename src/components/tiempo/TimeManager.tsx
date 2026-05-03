"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Plus, X, Loader2, CheckCircle2, Circle, Calendar, MapPin, Clock } from "lucide-react";
import { cn, formatDateTime } from "@/lib/utils";
import type { Task, Event, TaskPriority } from "@/types";

export function TimeManager({
  initialTasks,
  initialEvents,
}: {
  initialTasks: Task[];
  initialEvents: Event[];
}) {
  const [tab, setTab] = useState<"tasks" | "events">("tasks");
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [showEventForm, setShowEventForm] = useState(false);

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-1 p-1 bg-bg-subtle rounded-lg">
          {(["tasks", "events"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
                tab === t ? "bg-bg-elevated text-fg" : "text-fg-muted"
              )}
            >
              {t === "tasks" ? "Tareas" : "Eventos"}
            </button>
          ))}
        </div>

        {tab === "tasks" ? (
          <button onClick={() => setShowTaskForm(true)} className="btn-primary">
            <Plus className="w-4 h-4" />
            Nueva tarea
          </button>
        ) : (
          <button onClick={() => setShowEventForm(true)} className="btn-primary">
            <Plus className="w-4 h-4" />
            Nuevo evento
          </button>
        )}
      </div>

      {tab === "tasks" ? (
        <TasksList tasks={initialTasks} />
      ) : (
        <EventsList events={initialEvents} />
      )}

      {showTaskForm && <TaskFormModal onClose={() => setShowTaskForm(false)} />}
      {showEventForm && <EventFormModal onClose={() => setShowEventForm(false)} />}
    </div>
  );
}

function TasksList({ tasks }: { tasks: Task[] }) {
  const router = useRouter();
  const pending = tasks.filter((t) => t.status !== "completed" && t.status !== "cancelled");
  const completed = tasks.filter((t) => t.status === "completed");

  const toggleTask = async (task: Task) => {
    const supabase = createClient();
    const isComplete = task.status === "completed";
    await supabase
      .from("tasks")
      .update({
        status: isComplete ? "pending" : "completed",
        completed_at: isComplete ? null : new Date().toISOString(),
      })
      .eq("id", task.id);
    router.refresh();
  };

  if (tasks.length === 0) {
    return (
      <div className="card p-10 text-center">
        <p className="text-sm text-fg-muted">Sin tareas todavía</p>
        <p className="text-xs text-fg-subtle mt-1">Háblale a Nova o crea una con el botón</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {pending.length > 0 && (
        <section className="card">
          <div className="px-5 py-3 border-b border-border">
            <h3 className="text-sm font-medium text-fg-muted">Pendientes ({pending.length})</h3>
          </div>
          <div className="divide-y divide-border">
            {pending.map((task) => (
              <TaskItem key={task.id} task={task} onToggle={() => toggleTask(task)} />
            ))}
          </div>
        </section>
      )}

      {completed.length > 0 && (
        <section className="card">
          <div className="px-5 py-3 border-b border-border">
            <h3 className="text-sm font-medium text-fg-muted">Completadas ({completed.length})</h3>
          </div>
          <div className="divide-y divide-border">
            {completed.slice(0, 10).map((task) => (
              <TaskItem key={task.id} task={task} onToggle={() => toggleTask(task)} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function TaskItem({ task, onToggle }: { task: Task; onToggle: () => void }) {
  const isComplete = task.status === "completed";
  const priorityColors: Record<TaskPriority, string> = {
    low: "bg-fg-subtle",
    medium: "bg-accent",
    high: "bg-warning",
    urgent: "bg-danger",
  };

  return (
    <div className="px-5 py-3 flex items-center gap-3 hover:bg-bg-hover transition-colors">
      <button onClick={onToggle} className="flex-shrink-0 text-fg-muted hover:text-accent transition-colors">
        {isComplete ? (
          <CheckCircle2 className="w-5 h-5 text-success" />
        ) : (
          <Circle className="w-5 h-5" />
        )}
      </button>
      <div className="flex-1 min-w-0">
        <p className={cn("text-sm font-medium", isComplete && "line-through text-fg-subtle")}>
          {task.title}
        </p>
        {task.description && (
          <p className="text-xs text-fg-subtle truncate">{task.description}</p>
        )}
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        {task.due_date && (
          <span className="text-xs text-fg-muted flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {new Date(task.due_date).toLocaleDateString("es-CO", { day: "2-digit", month: "short" })}
          </span>
        )}
        <span className={cn("w-2 h-2 rounded-full", priorityColors[task.priority])} title={task.priority} />
      </div>
    </div>
  );
}

function EventsList({ events }: { events: Event[] }) {
  if (events.length === 0) {
    return (
      <div className="card p-10 text-center">
        <p className="text-sm text-fg-muted">Sin eventos próximos</p>
        <p className="text-xs text-fg-subtle mt-1">Háblale a Nova o crea uno con el botón</p>
      </div>
    );
  }

  // Agrupar por día
  const byDay = events.reduce((acc, ev) => {
    const day = new Date(ev.start_time).toDateString();
    if (!acc[day]) acc[day] = [];
    acc[day].push(ev);
    return acc;
  }, {} as Record<string, Event[]>);

  return (
    <div className="space-y-4">
      {Object.entries(byDay).map(([day, evs]) => (
        <section key={day} className="card">
          <div className="px-5 py-3 border-b border-border">
            <h3 className="text-sm font-medium text-fg-muted capitalize">
              {new Date(day).toLocaleDateString("es-CO", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </h3>
          </div>
          <div className="divide-y divide-border">
            {evs.map((ev) => (
              <div key={ev.id} className="px-5 py-3 flex items-start gap-3">
                <div className="w-1 self-stretch rounded-full" style={{ backgroundColor: ev.color || "#7c5cff" }} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{ev.title}</p>
                  <div className="flex items-center gap-3 text-xs text-fg-subtle mt-0.5">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(ev.start_time).toLocaleTimeString("es-CO", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {" - "}
                      {new Date(ev.end_time).toLocaleTimeString("es-CO", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    {ev.location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {ev.location}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function TaskFormModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from("tasks").insert({
      user_id: user.id,
      title,
      description: description || null,
      due_date: dueDate ? new Date(dueDate).toISOString() : null,
      priority,
      source: "manual",
    });
    setLoading(false);
    onClose();
    router.refresh();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 animate-fade-in" onClick={onClose}>
      <div className="bg-bg-elevated border border-border rounded-t-2xl md:rounded-xl w-full max-w-md p-5 animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold">Nueva tarea</h3>
          <button onClick={onClose} className="btn-ghost p-1.5">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Título</label>
            <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className="input" autoFocus />
          </div>

          <div>
            <label className="label">Descripción (opcional)</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="input" rows={2} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Fecha límite</label>
              <input type="datetime-local" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="input" />
            </div>
            <div>
              <label className="label">Prioridad</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)} className="input">
                <option value="low">Baja</option>
                <option value="medium">Media</option>
                <option value="high">Alta</option>
                <option value="urgent">Urgente</option>
              </select>
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Crear tarea"}
          </button>
        </form>
      </div>
    </div>
  );
}

function EventFormModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [location, setLocation] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from("events").insert({
      user_id: user.id,
      title,
      start_time: new Date(start).toISOString(),
      end_time: new Date(end).toISOString(),
      location: location || null,
      source: "manual",
    });
    setLoading(false);
    onClose();
    router.refresh();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 animate-fade-in" onClick={onClose}>
      <div className="bg-bg-elevated border border-border rounded-t-2xl md:rounded-xl w-full max-w-md p-5 animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold">Nuevo evento</h3>
          <button onClick={onClose} className="btn-ghost p-1.5">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Título</label>
            <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className="input" autoFocus />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Inicio</label>
              <input type="datetime-local" required value={start} onChange={(e) => setStart(e.target.value)} className="input" />
            </div>
            <div>
              <label className="label">Fin</label>
              <input type="datetime-local" required value={end} onChange={(e) => setEnd(e.target.value)} className="input" />
            </div>
          </div>

          <div>
            <label className="label">Ubicación (opcional)</label>
            <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} className="input" />
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Crear evento"}
          </button>
        </form>
      </div>
    </div>
  );
}
