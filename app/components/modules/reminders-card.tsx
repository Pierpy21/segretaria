"use client";

import { useState } from "react";
import Link from "next/link";
import { Archive, ArrowRight, Check, Clock3 } from "lucide-react";
import { ErrorState, SkeletonRows } from "@/app/components/ui/async-state";
import type { useApiData } from "@/app/hooks/use-api-data";
import { apiFetch } from "@/app/lib/api-client";
import type { ReminderData, ReminderStatus } from "@/app/types/calendar";

interface RemindersCardProps {
  state: ReturnType<typeof useApiData<ReminderData[]>>;
  canWrite: boolean;
  compact?: boolean;
}

const priorities = { high: "Alta", medium: "Media", low: "Bassa" };
const byTime = (a: ReminderData, b: ReminderData) => a.time.localeCompare(b.time);

export default function RemindersCard({ state, canWrite, compact = false }: RemindersCardProps) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [last, setLast] = useState<ReminderData | null>(null);
  const active = (state.data ?? []).filter(r => r.status === "active").sort(byTime);
  const resolved = (state.data ?? []).filter(r => r.status === "resolved").sort(byTime);
  const total = active.length + resolved.length;

  async function update(item: ReminderData, status: ReminderStatus) {
    if (!canWrite || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const updated = await apiFetch<ReminderData>("/api/reminders/" + encodeURIComponent(item.id), {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      state.mutate(items => (items ?? []).map(r => r.id === item.id ? updated : r));
      setLast(status === "resolved" ? updated : null);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  function row(item: ReminderData) {
    const done = item.status === "resolved";
    return (
      <div key={item.id} className="flex items-center gap-2 py-2">
        <label className="flex flex-1 min-w-0 items-center gap-2 min-h-11 has-enabled:cursor-pointer">
          {canWrite && <span className="grid place-items-center shrink-0 size-11 -ml-2.5">
            <input type="checkbox" checked={done} disabled={busy}
              aria-label={`${done ? "Riapri" : "Completa"} ${item.text}`}
              onChange={() => update(item, done ? "active" : "resolved")}
              className="peer col-start-1 row-start-1 size-6 appearance-none rounded-full border border-line-strong hover:border-pink checked:bg-pink checked:border-pink cursor-pointer"/>
            <Check aria-hidden="true" size={15} strokeWidth={3} className="pointer-events-none col-start-1 row-start-1 text-white opacity-0 peer-checked:opacity-100"/>
          </span>}
          <span className="flex-1 min-w-0">
            <span data-finder={"rem-" + item.id} className={`block text-sm font-medium [overflow-wrap:anywhere] ${done ? "text-ink-muted line-through" : ""}`}>{item.text}</span>
            {!compact && !done && <span className="block text-xs text-ink-muted mt-0.5">Priorità {priorities[item.priority].toLowerCase()}</span>}
          </span>
          <time className="text-[13px] font-semibold tabular-nums text-ink-muted">{item.time}</time>
        </label>
        {done && canWrite && <button aria-label={`Archivia ${item.text}`} title="Archivia" disabled={busy}
          className="grid place-items-center size-10 rounded-xl hover:bg-surface-muted" onClick={() => update(item, "archived")}>
          <Archive size={16}/>
        </button>}
      </div>
    );
  }

  return (
    <section id={compact ? undefined : "promemoria"} tabIndex={compact ? undefined : -1}
      className="order-first min-w-0 rounded-[24px] border border-line bg-surface px-4 sm:px-6 xl:px-4 2xl:px-5 pt-5 pb-2">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <h2 className="flex items-center gap-2 text-[18px] sm:text-[20px] font-bold"><Clock3 size={20}/>Promemoria</h2>
        {compact && <Link href="/agenda#promemoria" className="flex items-center gap-1.5 text-xs font-semibold hover:underline underline-offset-4">Vedi tutti<ArrowRight size={16} className="text-pink"/></Link>}
      </div>
      {state.loading ? <SkeletonRows rows={3} className="h-10"/> : state.error ? (
        <ErrorState message="Impossibile caricare i promemoria." onRetry={state.reload}/>
      ) : (
        <div className="divide-y divide-line">
          {total > 0 && <div className="py-2.5">
            <p className="text-xs font-medium mb-2" aria-live="polite">{resolved.length} di {total} completati</p>
            <div className="rounded-full bg-ink/10 h-1.5 overflow-hidden">
              <div className="bg-pink h-full transition-[width]" style={{ width: `${100 * resolved.length / total}%` }}/>
            </div>
          </div>}
          {failed && <p role="alert" className="text-sm text-red-800 py-3">Modifica non riuscita. Riprova.</p>}
          {last && <div role="status" className="flex items-center justify-between gap-2 py-2 text-xs">
            <span>Completato · {last.text}</span>
            <button disabled={busy} onClick={() => update(last, "active")} className="font-bold underline py-3">Annulla</button>
          </div>}
          {!active.length && <p className="py-6 text-sm text-center text-ink-muted">{total ? "Tutti i promemoria completati." : "Nessun promemoria."}</p>}
          {(compact ? active.slice(0, 4) : active).map(row)}
          {!compact && resolved.length > 0 && <details>
            <summary className="py-4 text-sm font-semibold">Completati ({resolved.length})</summary>
            <div className="divide-y divide-line">{resolved.map(row)}</div>
          </details>}
        </div>
      )}
    </section>
  );
}
