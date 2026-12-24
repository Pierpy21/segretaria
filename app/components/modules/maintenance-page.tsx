"use client";

import { usePractice } from "../layout/practice";

import { Modal } from "@/app/components/ui/modal";
import { useSearchParams } from "next/navigation";

import { useState, type FormEvent } from "react";
import { can } from "@/lib/auth/permissions";
import { useMe } from "@/app/hooks/use-me";
import { Plus, X, Bot, User, Trash2, GripVertical, Filter, LoaderCircle } from "lucide-react";
import { BOARD_COLUMNS, PRIORITY_COLOR } from "@/app/constants/maintenance";
import { apiFetch } from "@/app/lib/api-client";
import { useApiData } from "@/app/hooks/use-api-data";

import { refreshBadges } from "@/app/hooks/use-sidebar-badges";
import { Skeleton, ErrorState } from "@/app/components/ui/async-state";
import AssetSelect from "@/app/components/modules/asset-select";
import type { TaskPriority, ColumnId, FilterSource } from "@/app/types/maintenance";
import type { BoardTask, CreateTaskInput, UpdateTaskInput } from "@/app/types/api";

interface NewTaskForm {
  title: string;
  description: string;
  priority: TaskPriority;
  assignedTo: string;
  assetId: string;
}

const EMPTY_FORM: NewTaskForm = { title: "", description: "", priority: "medium", assignedTo: "", assetId: "" };

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Operazione non riuscita. Riprova.";
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function MaintenancePage() {
  const practice = usePractice();
  const params = useSearchParams();
  const tasksHook = useApiData<BoardTask[]>("/api/tasks");
  const tasks = tasksHook.data ?? [];

  const { data: me } = useMe();
  const canWrite = can(me?.permissions, "tasks:write");
  const [column, setColumn] = useState<ColumnId>("todo");
  const [moving, setMoving] = useState(false);
  const [lastMove, setLastMove] = useState<{ task: BoardTask; previous: ColumnId } | null>(null);
  const [filterSource, setFilterSource] = useState<FilterSource>("all");
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(params.get("id"));
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(params.has("nuovo"));
  const [form, setForm] = useState<NewTaskForm>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const selectedTask = tasks.find(t => t.id === selectedTaskId) ?? null;

  function tasksIn(columnId: ColumnId): BoardTask[] {
    return tasks.filter(t => t.columnId === columnId).sort((a, b) => a.position - b.position);
  }

  // Sposta in fondo alla colonna di destinazione (update ottimistico, rollback su errore)
  async function moveTask(task: BoardTask, columnId: ColumnId, undo = false) {
    if (!canWrite || moving || task.columnId === columnId) return;
    setMoving(true);
    const previous = task.columnId;
    const position = tasksIn(columnId).length;
    setActionError(null);
    setSelectedTaskId(null);
    tasksHook.mutate(list => (list ?? []).map(t => (t.id === task.id ? { ...t, columnId, position } : t)));
    try {
      const body: UpdateTaskInput = { columnId, position };
      const updated = await apiFetch<BoardTask>(`/api/tasks/${encodeURIComponent(task.id)}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      tasksHook.mutate(list => (list ?? []).map(t => (t.id === task.id ? updated : t)));
      setLastMove(undo ? null : { task: updated, previous });
      setColumn(columnId);
      refreshBadges();
    } catch (err) {
      tasksHook.mutate(list =>
        (list ?? []).map(t => (t.id === task.id ? { ...t, columnId: task.columnId, position: task.position } : t))
      );
      setActionError(errorMessage(err));
    } finally {
      setMoving(false);
    }
  }

  // Eliminazione ottimistica con ripristino su errore
  async function deleteTask(task: BoardTask) {
    if (!window.confirm(`Eliminare l’attività “${task.title}”?`)) return;
    setLastMove(null);
    setActionError(null);
    setSelectedTaskId(null);
    tasksHook.mutate(list => (list ?? []).filter(t => t.id !== task.id));
    try {
      await apiFetch<null>(`/api/tasks/${encodeURIComponent(task.id)}`, { method: "DELETE" });
      refreshBadges();
    } catch (err) {
      tasksHook.mutate(list => [...(list ?? []), task]);
      setActionError(errorMessage(err));
    }
  }

  async function submitNewTask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const title = form.title.trim();
    if (!title) {
      setFormError("Inserisci il titolo dell'attività.");
      return;
    }
    const body: CreateTaskInput = {
      title,
      description: form.description.trim() || undefined,
      priority: form.priority,
      columnId: "todo",
      assignedTo: form.assignedTo.trim() || undefined,
      assetId: form.assetId || undefined,
    };
    setFormError(null);
    setSubmitting(true);
    try {
      const created = await apiFetch<BoardTask>("/api/tasks", { method: "POST", body: JSON.stringify(body) });
      tasksHook.mutate(list => [...(list ?? []), created]);
      refreshBadges();
      setFilterSource("all");
      setColumn("todo");
      setLastMove(null);
      setForm(EMPTY_FORM);
      setShowNewModal(false);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const visible = tasks.filter(task => filterSource === "all" || (filterSource === "ai" ? task.ai : !task.ai));
  const finished = visible.filter(t => t.columnId === "done").length;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-surface rounded-2xl border border-line p-5">
        <div className="flex flex-wrap gap-2 items-center justify-between mb-3">
          <h2 className="text-sm font-bold" aria-live="polite">{finished} di {visible.length} completate</h2>
          {canWrite && <button onClick={() => setShowNewModal(true)}
            className="flex items-center gap-1 px-3 py-3 rounded-xl text-xs text-white bg-accent">
            <Plus size={15}/> Nuova attività
          </button>}
        </div>
        <div className="h-2 bg-ink/10 rounded-full overflow-hidden">
          <div className="h-full bg-pink rounded-full transition-[width]" style={{ width: `${visible.length ? 100*finished/visible.length : 0}%` }}/>
        </div>
        {lastMove && <div role="status" className="flex items-center gap-2 mt-3 text-xs">
          <span className="min-w-0 flex-1">Spostata in «{BOARD_COLUMNS.find(c => c.id === lastMove.task.columnId)?.name}» · {lastMove.task.title}</span>
          <button className="py-2 font-bold underline" disabled={moving} onClick={() => void moveTask(lastMove.task,lastMove.previous,true)}>Annulla</button>
        </div>}
      </div>

      {actionError && <ErrorState message={actionError} />}

      {/* Filter bar */}
      <div className="flex flex-wrap gap-2">
        {(["all", "ai", "human"] as const).map(f => (
          <button
            key={f}
            aria-pressed={filterSource === f}
            onClick={() => {setFilterSource(f); if (f === "human") practice(1); if (f === "all") practice(2);}}
            className={`flex min-h-10 items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors
              ${filterSource === f
                ? "bg-accent text-accent-ink"
                : "bg-surface border border-line text-ink-muted hover:bg-surface-muted"
              }`}
          >
            <Filter size={12} />
            {f === "all" ? "Tutte" : f === "ai" ? "Solo AI" : "Personale"}
          </button>
        ))}
      </div>

      {tasksHook.error && <ErrorState message="Impossibile caricare le attività." onRetry={tasksHook.reload} />}

      <div role="group" aria-label="Stato attività" className="grid grid-cols-3 gap-1 md:hidden">
        {BOARD_COLUMNS.map(c => <button key={c.id} onClick={() => {setColumn(c.id); setSelectedTaskId(null);}} aria-pressed={column === c.id}
          className={`min-h-12 rounded-xl text-[12px] font-semibold ${column === c.id ? "bg-cocoa text-brand-ink" : "bg-surface border border-line"}`}>
          {c.name} <strong>{visible.filter(t => t.columnId === c.id).length}</strong>
        </button>)}
      </div>

      {/* Kanban board */}
      {tasksHook.loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {BOARD_COLUMNS.map(col => (
            <Skeleton key={col.id} className="h-64" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {BOARD_COLUMNS.map(meta => {
            const filtered = visible.filter(t => t.columnId === meta.id).sort((a,b) => a.position - b.position);
            return (
              <div
                key={meta.id}
                onDragOver={e => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                }}
                onDrop={e => {
                  e.preventDefault();
                  const task = tasks.find(t => t.id === draggedTaskId);
                  setDraggedTaskId(null);
                  if (task) void moveTask(task, meta.id);
                }}
                className={`${column === meta.id ? "flex" : "hidden md:flex"} min-w-0 rounded-2xl border flex-col overflow-hidden transition-colors ${
                  draggedTaskId ? "border-accent-soft" : "border-line"
                }`}
                style={{ backgroundColor: meta.bg }}
              >
                {/* Column header */}
                <div className="hidden md:block px-4 py-3 border-b border-line bg-surface">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: meta.accent }} />
                    <span className="text-xs font-bold text-ink">{meta.name}</span>
                    <span
                      className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: `${meta.accent}20`, color: meta.accent }}
                    >
                      {filtered.length}
                    </span>
                  </div>
                </div>

                {/* Tasks */}
                <div className="flex-1 p-3 space-y-2 md:overflow-y-auto md:max-h-[520px]">
                  {filtered.length === 0 ? (
                    <p className="text-xs text-ink-muted text-center py-4">Nessuna attività.</p>
                  ) : (
                    filtered.map(task => (
                      <div
                        key={task.id}
                        draggable={canWrite && !moving}
                        onDragStart={() => setDraggedTaskId(task.id)}
                        onDragEnd={() => setDraggedTaskId(null)}

                        className={`w-full bg-surface rounded-xl p-3 border text-left transition-all
                          ${draggedTaskId === task.id ? "opacity-50 border-accent-soft" : "border-line hover:border-line-strong hover:shadow-sm"}`}
                      >
                        <button className="block text-left w-full hover:underline" onClick={e => { setOpener(e.currentTarget); setSelectedTaskId(task.id); }}>
                        <span className="flex items-start gap-2 mb-2">
                          <GripVertical size={12} className="hidden md:block mt-0.5 text-ink-muted flex-shrink-0" />
                          <span className="text-sm font-semibold text-ink flex-1 leading-snug">{task.title}</span>
                        </span>
                        </button>
                        <div className="flex items-center gap-2 flex-wrap md:ml-5">
                          <span
                            className="text-[11px] font-bold px-1.5 py-0.5 rounded-full"
                            style={{ backgroundColor: `${PRIORITY_COLOR[task.priority]}18`, color: PRIORITY_COLOR[task.priority] }}
                          >
                            {{ high: "Alta", medium: "Media", low: "Bassa" }[task.priority]}
                          </span>
                          <span className="flex items-center gap-1 text-[11px] text-ink-muted">
                            {task.ai ? (
                              <>
                                <Bot size={10} className="text-emerald-700" />
                                <span className="text-emerald-700 font-semibold">AI</span>
                              </>
                            ) : (
                              <>
                                <User size={10} className="text-ink-muted" />
                                <span>Staff</span>
                              </>
                            )}
                          </span>
                          {canWrite && task.columnId !== "done" && <button disabled={moving}
                            onClick={() => void moveTask(task, task.columnId === "todo" ? "in-progress" : "done")}
                            className="ml-auto px-3 min-h-10 rounded-xl text-xs font-semibold border border-line hover:border-line-strong">
                            {task.columnId === "todo" ? "Inizia" : "Completa"}
                          </button>}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Task detail panel */}
      {selectedTask && (
        <Modal title={selectedTask.title} opener={opener} onClose={() => setSelectedTaskId(null)}>
          <div className="space-y-3">
            <div>
              <p className="text-[10px] font-bold uppercase text-ink-muted mb-1">Descrizione</p>
              <p className="text-xs text-ink-muted">{selectedTask.description || "Nessuna descrizione fornita."}</p>
            </div>
            <div className="grid grid-cols-3 gap-2 [overflow-wrap:anywhere]">
              <div>
                <p className="text-[10px] font-bold uppercase text-ink-muted mb-1">Priorità</p>
                <span
                  className="inline-flex text-xs font-bold px-2 py-1 rounded-lg"
                  style={{ backgroundColor: `${PRIORITY_COLOR[selectedTask.priority]}18`, color: PRIORITY_COLOR[selectedTask.priority] }}
                >
                  {{high:"Alta",medium:"Media",low:"Bassa"}[selectedTask.priority]}
                </span>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-ink-muted mb-1">Origine</p>
                <p className="text-xs font-semibold text-ink">{selectedTask.ai ? "AI" : "Manuale"}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-ink-muted mb-1">Assegnato a</p>
                <p className="text-xs font-semibold text-ink">{selectedTask.assignedTo ?? "—"}</p>
              </div>
            </div>

            {canWrite && <>
            {/* Move task buttons */}
            <div>
              <p className="text-[10px] font-bold uppercase text-ink-muted mb-2">Sposta in</p>
              <div className="grid grid-cols-3 gap-2">
                {BOARD_COLUMNS.map(col => (
                  <button
                    key={col.id}
                    onClick={() => void moveTask(selectedTask, col.id)}
                    disabled={moving || col.id === selectedTask.columnId}
                    className={`px-1 min-h-11 rounded-lg text-xs font-semibold transition-colors
                      ${col.id === selectedTask.columnId
                        ? "bg-surface-muted text-ink-muted cursor-not-allowed"
                        : "bg-surface border border-line text-ink-muted hover:bg-surface-muted"
                      }`}
                  >
                    {col.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Delete button */}
            <button
              onClick={() => void deleteTask(selectedTask)}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-red-800 bg-red-50 border border-red-200 hover:bg-red-100"
            >
              <Trash2 size={12} /> Elimina Attività
            </button>
            </>}
          </div>
        </Modal>
      )}

      {/* New task modal */}
      {canWrite && showNewModal && (
        <div className="fixed inset-0 z-50 bg-sidebar/40 flex items-center justify-center p-4">
          <form role="dialog" aria-modal="true" aria-label="Nuova attività" onSubmit={submitNewTask} className="bg-surface rounded-2xl border border-line w-full max-w-sm p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-semibold text-ink">Nuova Attività Studio</p>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="p-1 rounded-lg text-ink-muted hover:bg-surface-muted"
                aria-label="Chiudi"
              >
                <X size={15} />
              </button>
            </div>
            <div className="space-y-2.5">
              <input
                value={form.title}
                onChange={e => setForm({ ...form, title: e.target.value })}
                placeholder="Titolo attività (es. Test spore autoclave, Ordine compositi)"
                className="w-full rounded-xl px-3 py-2 text-sm text-ink bg-surface-muted border border-line outline-none focus:border-accent"
              />
              <textarea
                value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
                placeholder="Descrizione e dettagli operativi (opzionale)"
                rows={3}
                className="w-full rounded-xl px-3 py-2 text-sm text-ink bg-surface-muted border border-line outline-none focus:border-accent resize-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={form.priority}
                  onChange={e => setForm({ ...form, priority: e.target.value as TaskPriority })}
                  className="rounded-xl px-3 py-2 text-sm text-ink bg-surface-muted border border-line outline-none focus:border-accent"
                >
                  <option value="high">Priorità Alta</option>
                  <option value="medium">Priorità Media</option>
                  <option value="low">Priorità Bassa</option>
                </select>
                <input
                  value={form.assignedTo}
                  onChange={e => setForm({ ...form, assignedTo: e.target.value })}
                  placeholder="Assegnato a"
                  className="rounded-xl px-3 py-2 text-sm text-ink bg-surface-muted border border-line outline-none focus:border-accent"
                />
              </div>
              <AssetSelect value={form.assetId} onChange={assetId => setForm({ ...form, assetId })} />
            </div>
            {formError && <p className="mt-3 text-xs font-semibold text-red-800">{formError}</p>}
            <div className="flex items-center justify-end gap-2 mt-4">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-ink-muted bg-surface border border-line hover:bg-surface-muted"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-accent-ink bg-accent hover:bg-accent-hover disabled:opacity-60"
              >
                {submitting && <LoaderCircle size={12} className="animate-spin" />}
                Salva Attività
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
