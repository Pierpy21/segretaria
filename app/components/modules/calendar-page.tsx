"use client";

import { appointmentStates, statusOf, isAppointmentStatus, type AppointmentStatus } from "@/app/lib/appointment-status";
import { usePractice } from "../layout/practice";

import { revealDetail } from "@/app/lib/reveal-detail";
import { useRouter, useSearchParams } from "next/navigation";

import { can } from "@/lib/auth/permissions";
import { useMe } from "@/app/hooks/use-me";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  Calendar,
  Plus,
  X,
  Bot,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Trash2,
  LoaderCircle,
} from "lucide-react";
import { DAYS_OF_WEEK, SOURCE_META } from "@/app/constants/calendar";
import {
  ALL_DAY_LABEL,
  addDays,
  addMinutesToTime,
  addMonths,
  buildMonthGrid,
  buildWeek,
  formatLongDate,
  formatMonthLabel,
  formatWeekLabel,
  getVisibleRange,
  parseISODate,
  toISODate,
} from "@/app/lib/calendar-dates";
import { apiFetch } from "@/app/lib/api-client";
import { useApiData } from "@/app/hooks/use-api-data";
import { refreshBadges } from "@/app/hooks/use-sidebar-badges";
import RemindersCard from "./reminders-card";
import { Skeleton, ErrorState } from "@/app/components/ui/async-state";
import AssetSelect from "@/app/components/modules/asset-select";
import { useTerms } from "@/app/hooks/use-terms";
import type { ViewMode, CalendarEventData, ReminderData, EventSource } from "@/app/types/calendar";
import type { SyncProvider, ProviderStatus, SyncStatusResponse } from "@/app/types/calendar-sync";
import type { AppointmentType } from "@/app/types/settings";
import type {
  CreateCalendarEventInput,
  AppleConnectInput,
  SyncResult,
} from "@/app/types/api";

const PROVIDER_LABEL: Record<SyncProvider, string> = {
  google: "Google Calendar",
  apple: "Apple Calendar",
};

interface EventForm {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  /** true dopo che l'utente ha modificato l'ora di fine: il tipo non la sovrascrive più */
  endEdited: boolean;
  appointmentTypeId: string;
  description: string;
  source: EventSource;
  assetId: string;
}

interface AppleForm {
  appleId: string;
  appPassword: string;
  calendarName: string;
}

const EMPTY_APPLE_FORM: AppleForm = { appleId: "", appPassword: "", calendarName: "" };

// ─── Helpers ────────────────────────────────────────────────────────────────

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Operazione non riuscita. Riprova.";
}

/** "Tutto il giorno" prima degli eventi con orario */
const sortTime = (e: CalendarEventData) => (e.time === ALL_DAY_LABEL ? "" : e.time);

function emptyForm(date: string): EventForm {
  return {
    title: "",
    date,
    startTime: "09:00",
    endTime: "10:00",
    endEdited: false,
    appointmentTypeId: "",
    description: "",
    source: "Manual",
    assetId: "",
  };
}

// ─── Component ──────────────────────────────────────────────────────────────

const mobileQuery = "(max-width: 767px)";
function subscribeViewport(change: () => void) {
  const match = window.matchMedia(mobileQuery);
  match.addEventListener("change", change);
  return () => match.removeEventListener("change", change);
}

export default function CalendarPage() {
  const practice = usePractice();
  const params = useSearchParams();
  const router = useRouter();
  const terms = useTerms();
  const day = params.get("giorno") ?? "";
  const validDay = /^\d{4}-\d{2}-\d{2}$/.test(day) && toISODate(parseISODate(day)) === day;
  const { data: me } = useMe();
  const canReadReminders = can(me?.permissions,"reminders:read");
  const canCheck = can(me?.permissions, "reminders:write");
  const canCreate = can(me?.permissions,"calendar:write");
  const mobile = useSyncExternalStore(subscribeViewport, () => window.matchMedia(mobileQuery).matches, () => false);
  const [chosenView, setView] = useState<ViewMode | null>(validDay ? "Day" : null);
  const view = chosenView ?? (mobile ? "Day" : "Month");
  const [statusFilter, setStatusFilter] = useState<AppointmentStatus | null>(null);
  const [saved, setSaved] = useState<CalendarEventData | null>(null);
  const [selectedDate, setSelectedDate] = useState(() => validDay ? day : toISODate(new Date()));
  const [selectedEventId, setSelectedEventId] = useState<string | null>(params.get("id"));
  const [showAddModal, setShowAddModal] = useState(params.has("nuovo"));
  const [form, setForm] = useState<EventForm>(() => emptyForm(selectedDate));
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [syncErrors, setSyncErrors] = useState<string[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [providerBusy, setProviderBusy] = useState<Partial<Record<SyncProvider, boolean>>>({});

  const [showAppleModal, setShowAppleModal] = useState(false);
  const [appleForm, setAppleForm] = useState<AppleForm>(EMPTY_APPLE_FORM);
  const [appleError, setAppleError] = useState<string | null>(null);
  const [appleSubmitting, setAppleSubmitting] = useState(false);

  // Intervallo visibile [from, to) in YYYY-MM-DD
  const { from, to } = getVisibleRange(view, selectedDate);

  const statusHook = useApiData<SyncStatusResponse>("/api/calendar/status");
  const eventsHook = useApiData<CalendarEventData[]>(`/api/calendar/events?from=${from}&to=${to}`);
  const remindersHook = useApiData<ReminderData[]>(canReadReminders ? "/api/reminders" : null);
  const typesHook = useApiData<AppointmentType[]>("/api/appointment-types");

  const { reload: reloadStatus, mutate: mutateStatus } = statusHook;
  const { reload: reloadEvents, mutate: mutateEvents } = eventsHook;

  const appointmentTypes = typesHook.data ?? [];
  const allEvents = eventsHook.data ?? [];
  const events = statusFilter
    ? allEvents.filter(event => (event.appointmentStatus ?? "pending") === statusFilter)
    : allEvents;

  function filterBy(status: AppointmentStatus | null) {
    practice(status ? 1 : 2);
    setStatusFilter(status);
    setSelectedEventId(null);
  }

  const reminders = remindersHook.data ?? [];
  const selectedEvent = events.find(e => e.id === selectedEventId) ?? null;

  const googleStatus: ProviderStatus | undefined = statusHook.data?.google;
  const appleStatus: ProviderStatus | undefined = statusHook.data?.apple;
  const googleConnected = googleStatus?.connected ?? false;
  const appleConnected = appleStatus?.connected ?? false;
  const anyConnected = googleConnected || appleConnected;

  // Sincronizzazione con i calendari esterni (POST /api/calendar/sync, poi ricarica eventi)
  const syncNow = useCallback(async () => {
    setSyncing(true);
    setActionError(null);
    try {
      const result = await apiFetch<SyncResult>("/api/calendar/sync", {
        method: "POST",
        body: JSON.stringify({ from, to }),
      });
      const msgs: string[] = [];
      for (const [provider, msg] of Object.entries(result.errors)) {
        if (msg) msgs.push(`${PROVIDER_LABEL[provider as SyncProvider]}: ${msg}`);
      }
      setSyncErrors(msgs);
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setSyncing(false);
      reloadEvents();
      refreshBadges();
    }
  }, [from, to, reloadEvents]);

  // Sync automatica all'apertura, una sola volta, se almeno un provider è connesso
  const autoSynced = useRef(false);
  useEffect(() => {
    if (!anyConnected || autoSynced.current) return;
    autoSynced.current = true;
    void syncNow();
  }, [anyConnected, syncNow]);

  const allDayFirst = (a: CalendarEventData, b: CalendarEventData) => sortTime(a).localeCompare(sortTime(b));

  function eventsFor(date: string) {
    return events.filter(e => e.date === date).sort(allDayFirst);
  }

  const selectedDay = parseISODate(selectedDate);
  const monthCells = buildMonthGrid(selectedDay.getFullYear(), selectedDay.getMonth());
  const weekCells = useMemo(() => buildWeek(selectedDate), [selectedDate]);

  const headerLabel =
    view === "Month" ? formatMonthLabel(selectedDate) : view === "Week" ? formatWeekLabel(selectedDate) : formatLongDate(selectedDate);

  const todayISO = toISODate(new Date());

  function shiftDate(dir: -1 | 1) {
    setSelectedDate(prev => (view === "Month" ? addMonths(prev, dir) : addDays(prev, view === "Week" ? 7 * dir : dir)));
  }

  function openDay(date: string) {
    setSelectedDate(date);
    setView("Day");
  }

  function clearErrors() {
    setActionError(null);
    setSyncErrors([]);
  }

  useEffect(() => {
    if (!showAddModal || submitting) return;
    function close(e: KeyboardEvent) {
      if (e.key === "Escape") closeAddModal();
    }
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  });

  // ── Provider ──

  function setBusy(provider: SyncProvider, value: boolean) {
    setProviderBusy(prev => ({ ...prev, [provider]: value }));
  }

  async function disconnectProvider(provider: SyncProvider) {
    const label = PROVIDER_LABEL[provider];
    if (!window.confirm(`Disconnettere ${label}? Gli eventi sincronizzati non saranno più mostrati.`)) return;
    setActionError(null);
    setBusy(provider, true);
    try {
      await apiFetch<null>(`/api/calendar/${provider}/connect`, { method: "DELETE" });
      reloadStatus();
      reloadEvents();
    } catch (err) {
      setActionError(`${label}: ${errorMessage(err)}`);
    } finally {
      setBusy(provider, false);
    }
  }

  function handleProviderClick(provider: SyncProvider) {
    const st = provider === "google" ? googleStatus : appleStatus;
    if (!st?.configured || providerBusy[provider]) return;
    if (st.connected) {
      void disconnectProvider(provider);
      return;
    }
    if (provider === "google") {
      // Redirect OAuth: non passa da apiFetch
      window.location.href = "/api/calendar/google/connect";
      return;
    }
    setAppleError(null);
    setShowAppleModal(true);
  }

  async function submitApple(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const appleId = appleForm.appleId.trim();
    if (!appleId || !appleForm.appPassword) {
      setAppleError("Inserisci Apple ID e password specifica per app.");
      return;
    }
    const body: AppleConnectInput = {
      appleId,
      appPassword: appleForm.appPassword,
      calendarName: appleForm.calendarName.trim() || undefined,
    };
    setAppleError(null);
    setAppleSubmitting(true);
    try {
      const status = await apiFetch<ProviderStatus>("/api/calendar/apple/connect", {
        method: "POST",
        body: JSON.stringify(body),
      });
      mutateStatus(prev => (prev ? { ...prev, apple: status } : prev));
      setShowAppleModal(false);
      setAppleForm(EMPTY_APPLE_FORM);
      reloadStatus();
      void syncNow();
    } catch (err) {
      setAppleError(errorMessage(err));
    } finally {
      setAppleSubmitting(false);
    }
  }

  // ── Eventi ──

  async function deleteEvent(ev: CalendarEventData) {
    const question = ev.externalId
      ? `Eliminare "${ev.title}" anche da ${ev.source}?`
      : `Eliminare "${ev.title}"?`;
    if (!window.confirm(question)) return;
    setActionError(null);
    setDeleting(true);
    try {
      await apiFetch<null>(`/api/calendar/events/${encodeURIComponent(ev.id)}`, { method: "DELETE" });
      mutateEvents(prev => (prev ?? []).filter(e => e.id !== ev.id));
      setSelectedEventId(null);
      refreshBadges();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  function openAddModal() {
    setForm(emptyForm(selectedDate));
    setFormError(null);
    setShowAddModal(true);
  }

  function closeAddModal() {
    if (params.has("nuovo")) {
      router.replace(validDay ? "/agenda?giorno=" + day : "/agenda");
    }
    setShowAddModal(false);
    setFormError(null);
  }

  async function submitNewEvent() {
    const title = form.title.trim();
    if (!title || !form.date || !form.startTime || !form.endTime) {
      setFormError("Compila titolo, data e orari.");
      return;
    }
    if (form.endTime <= form.startTime) {
      setFormError("L'orario di fine deve essere successivo all'inizio.");
      return;
    }

    const body: CreateCalendarEventInput = {
      title,
      description: form.description.trim() || undefined,
      date: form.date,
      startTime: form.startTime,
      endTime: form.endTime,
      source: form.source,
      assetId: form.assetId || undefined,
      appointmentTypeId: form.appointmentTypeId || undefined,
    };

    setFormError(null);
    setSubmitting(true);
    try {
      const created = await apiFetch<CalendarEventData>("/api/calendar/events", {
        method: "POST",
        body: JSON.stringify(body),
      });
      mutateEvents(prev => [...(prev ?? []).filter(e => e.id !== created.id), created]);
      refreshBadges();
      setShowAddModal(false);
      if (params.has("nuovo")) {
        router.replace("/agenda?giorno=" + created.date + "&id=" + encodeURIComponent(created.id));
      } else {
        setSelectedEventId(null);
        setSelectedDate(created.date);
        setView("Day");
        setSaved(created);
      }
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const activeReminders = reminders.filter(r => r.status === "active");

  const bannerMessages: string[] = [
    ...(actionError ? [actionError] : []),
    ...(statusHook.error ? [`Stato calendari: ${statusHook.error}`] : []),
    ...syncErrors,
  ];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] gap-4 items-start">
      {/* ── Main column ── */}
      <div className="space-y-4 min-w-0">
        {bannerMessages.length > 0 && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            <div className="space-y-0.5 min-w-0">
              {bannerMessages.map(msg => (
                <p key={msg}>{msg}</p>
              ))}
            </div>
            <button onClick={clearErrors} className="p-0.5 rounded text-red-800 hover:text-red-950 flex-shrink-0" title="Chiudi" aria-label="Chiudi">
              <X size={12} />
            </button>
          </div>
        )}

        {saved && <div role="status" className="flex items-center gap-3 bg-surface border border-line rounded-xl p-3 text-xs">
          <span className="flex-1">Appuntamento salvato · {formatLongDate(saved.date)} · {saved.time}</span>
          <button aria-label="Chiudi conferma" onClick={() => setSaved(null)} className="p-2"><X size={15}/></button>
        </div>}
        {/* Calendar card */}
        <div className="bg-surface rounded-2xl overflow-hidden flex flex-col border border-line">
          <div className="border-b border-line p-3 sm:p-4 space-y-3">
            <div className="flex items-center gap-2 justify-between">
              <button aria-label="Precedente" className="size-11 grid place-items-center border border-line rounded-xl shrink-0 hover:bg-surface-muted" onClick={() => shiftDate(-1)}><ChevronLeft size={18}/></button>
              <h2 aria-live="polite" className="text-center text-lg sm:text-xl font-bold leading-tight text-balance">
                {view === "Day" ? <>
                  <span className="text-[22px] sm:text-2xl">{headerLabel.split(" ")[0]}</span>{" "}
                  <span className="block min-[500px]:inline text-[14px] min-[500px]:text-lg font-semibold whitespace-nowrap">{headerLabel.slice(headerLabel.indexOf(" ") + 1)}</span>
                </> : headerLabel}
              </h2>
              <button aria-label="Successivo" className="size-11 grid place-items-center border border-line rounded-xl shrink-0 hover:bg-surface-muted" onClick={() => shiftDate(1)}><ChevronRight size={18}/></button>
            </div>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex flex-1 max-xl:basis-full xl:max-w-sm gap-1 bg-surface-muted border border-line rounded-xl p-1">
                {([["Day", "Giorno"], ["Week", "Settimana"], ["Month", "Mese"]] as const).map(([v, label]) => (
                  <button key={v} aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={`flex-1 min-h-10 px-2 rounded-lg text-xs font-semibold ${view === v ? "bg-accent text-white" : "text-ink-muted hover:bg-line"}`}>
                    {label}
                  </button>
                ))}
              </div>
              <button className="px-1 sm:px-3 min-h-11 text-xs font-bold rounded-xl hover:bg-surface-muted" onClick={() => {setSelectedDate(todayISO); setView("Day");}}>Oggi</button>
              {canReadReminders && <button className="xl:hidden text-xs font-semibold min-h-11 px-1" onClick={() => document.getElementById("promemoria")?.focus()}>
                Promemoria · {activeReminders.length}
              </button>}
              {canCreate && <button aria-label="Nuovo appuntamento" onClick={openAddModal} className="flex items-center justify-center gap-1 min-h-11 px-2 sm:px-3 rounded-xl text-xs bg-accent text-white">
                <Plus size={16}/> <span>Nuovo<span className="hidden min-[470px]:inline"> appuntamento</span></span>
              </button>}
            </div>
            <div role="group" aria-label="Filtra appuntamenti per stato"
              className="flex flex-wrap justify-center gap-0.5 sm:gap-2 -my-1 text-[11px] min-[380px]:text-xs font-semibold">
              {(Object.keys(appointmentStates) as AppointmentStatus[]).map(key => {
                const state = appointmentStates[key];
                const active = statusFilter === key;
                return (
                  <button key={key} type="button" aria-pressed={active} data-finder={state.label}
                    onClick={() => filterBy(active ? null : key)}
                    className="flex min-h-10 items-center justify-center gap-1 sm:gap-2 px-1 min-[365px]:px-2 sm:px-3 rounded-xl hover:bg-surface-muted aria-pressed:bg-white aria-pressed:shadow-sm"
                    style={active ? { boxShadow: `inset 0 0 0 2px ${state.color}` } : undefined}>
                    {active ? <CheckCircle2 size={12} color={state.color} aria-hidden="true"/> :
                      <span className="size-2.5 rounded-full" style={{ backgroundColor: state.color }}/>}
                    {state.label}
                  </button>
                );
              })}
            </div>
            {statusFilter && eventsHook.data && !eventsHook.error && (
              <div className="flex items-center justify-center flex-wrap gap-x-3 text-xs -mt-1">
                <span role="status">{events.length === 0 ? "Nessun risultato" :
                  events.length === 1 ? "1 appuntamento" : events.length + " appuntamenti"}</span>
                <button onClick={() => filterBy(null)} className="font-semibold underline underline-offset-2 min-h-10 px-1">Mostra tutti</button>
              </div>
            )}
            {(eventsHook.loading || syncing) && <span role="status" className="text-xs text-ink-muted">Aggiornamento…</span>}
          </div>

          {eventsHook.loading ? (
            <div className="p-4">
              <Skeleton className="h-80" />
            </div>
          ) : (
            <>
              {/* Month view */}
              {view === "Month" && (
                <div>
                  <div className="grid grid-cols-7 border-b border-line">
                    {DAYS_OF_WEEK.map(d => (
                      <div key={d} className="py-2 text-center text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7">
                    {monthCells.map(cell => {
                      const cellEvents = cell.inMonth ? eventsFor(cell.date) : [];
                      return (
                        <button
                          key={cell.date}
                          aria-label={`${formatLongDate(cell.date)}, ${cellEvents.length} appuntamenti`}
                          onClick={() => cell.inMonth && openDay(cell.date)}
                          disabled={!cell.inMonth}
                          className={`min-w-0 min-h-16 sm:min-h-[92px] p-0.5 sm:p-1.5 flex flex-col gap-1 border-b border-r border-line text-left
                            ${!cell.inMonth ? "bg-surface-muted/60 cursor-default" : "hover:bg-surface-muted cursor-pointer"}`}
                        >
                          <span
                            className={`text-[11px] font-bold w-6 h-6 rounded-full flex items-center justify-center
                              ${cell.isToday ? "bg-accent text-accent-ink" : cell.inMonth ? "text-ink" : "text-ink-muted/50"}`}
                          >
                            {cell.dateNum}
                          </span>
                          {cellEvents.length > 0 && <span className="sm:hidden mx-auto bg-surface-muted rounded-full px-1.5 text-[11px] font-semibold">{cellEvents.length}</span>}
                          <div className="hidden sm:flex w-full flex-col gap-1">
                            {cellEvents.slice(0, 2).map(ev => (
                              <span
                                key={ev.id}
                                onClick={e => { e.stopPropagation(); setSelectedEventId(ev.id); }}
                                className="text-[11px] leading-tight px-1 py-1 bg-white rounded border-l-[3px] truncate font-semibold"
                                style={{ borderColor: statusOf(ev).color }}
                              >
                                <span className="sr-only">{statusOf(ev).label} </span>{ev.time} {ev.title}
                              </span>
                            ))}
                            {cellEvents.length > 2 && (
                              <span className="text-[11px] font-semibold text-ink-muted">+{cellEvents.length - 2} altri</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Week view */}
              {view === "Week" && (
                <div className="grid md:grid-cols-7">
                  {weekCells.map((cell, i) => (
                    <div key={cell.date} className="min-w-0 p-3 md:p-1.5 grid grid-cols-[48px_minmax(0,1fr)] md:flex md:flex-col gap-1.5 border-b md:border-r border-line last:border-r-0 md:min-h-[220px]">
                      <div className="text-center mb-1">
                        <p className={`text-[10px] font-bold uppercase tracking-wider ${cell.isToday ? "text-accent-text" : "text-ink-muted"}`}>
                          {DAYS_OF_WEEK[i]}
                        </p>
                        <button
                          onClick={() => openDay(cell.date)}
                          className={`text-sm font-bold mt-0.5 size-10 rounded-full flex items-center justify-center mx-auto
                            ${cell.isToday ? "bg-accent text-accent-ink" : "bg-transparent text-ink hover:bg-surface-muted"}`}
                        >
                          {cell.dateNum}
                        </button>
                      </div>
                      <div className="space-y-1.5 min-w-0">
                      {!eventsFor(cell.date).length && <button className="md:hidden w-full py-4 text-left text-xs text-ink-muted" onClick={() => openDay(cell.date)}>{statusFilter ? "Nessun risultato" : "Nessun appuntamento"}</button>}
                      {eventsFor(cell.date).map(ev => (
                        <EventChip key={ev.id} event={ev} onClick={() => setSelectedEventId(ev.id)} />
                      ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Day view */}
              {view === "Day" && (!statusFilter || events.length > 0) && (
                <div className="p-5 space-y-2.5">

                  {!statusFilter && eventsFor(selectedDate).length === 0 && (
                    <p className="text-xs text-ink-muted italic">Nessun evento in agenda per questo giorno.</p>
                  )}
                  {eventsFor(selectedDate).map(ev => (
                    <EventChip key={ev.id} event={ev} onClick={() => setSelectedEventId(ev.id)} expanded />
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {eventsHook.error && <ErrorState message="Impossibile caricare gli eventi." onRetry={reloadEvents} />}

        {/* Selected event detail */}
        {selectedEvent && (
          <div key={selectedEvent.id} ref={revealDetail} className="bg-surface rounded-2xl border border-line p-4 flex items-start gap-3">
            <span className="w-2.5 h-2.5 rounded-full mt-1 flex-shrink-0" style={{ backgroundColor: statusOf(selectedEvent).color }} />
            <EventDetail event={selectedEvent} onStatus={appointmentStatus => mutateEvents(prev =>
              prev?.map(e => e.id === selectedEvent.id ? { ...e, appointmentStatus } : e) ?? null)} deleting={deleting} onDelete={canCreate ? () => deleteEvent(selectedEvent) : undefined} />
            <button
              onClick={() => setSelectedEventId(null)}
              className="p-1 rounded-lg text-ink-muted hover:bg-surface-muted flex-shrink-0"
              aria-label="Chiudi dettaglio"
            >
              <X size={14} />
            </button>
          </div>
        )}
      </div>

      {/* ── Sidebar column ── */}
      <div className="flex flex-col gap-4 min-w-0">
        {/* Sync status */}
        <div className="bg-surface rounded-2xl border border-line p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-bold text-ink">Calendari</p>
            <button
              onClick={() => void syncNow()}
              disabled={syncing || !anyConnected}
              className="flex items-center gap-1 text-[10px] font-semibold text-ink-muted hover:text-ink disabled:opacity-50 transition-colors"
            >
              <RefreshCw size={11} className={syncing ? "animate-spin" : ""} /> Sincronizza ora
            </button>
          </div>
          <div className="space-y-2">
            <SyncRow
              label="Google Calendar"
              provider={googleStatus}
              loadingStatus={statusHook.loading}
              busy={Boolean(providerBusy.google)}
              onClick={() => handleProviderClick("google")}
            />
            <SyncRow
              label="Apple Calendar"
              provider={appleStatus}
              loadingStatus={statusHook.loading}
              busy={Boolean(providerBusy.apple)}
              onClick={() => handleProviderClick("apple")}
            />
          </div>
          {statusHook.error && <p className="mt-2 text-[10px] text-red-800">{statusHook.error}</p>}
        </div>

        {canReadReminders && <RemindersCard state={remindersHook} canWrite={canCheck}/>}
      </div>

      {/* ── Add Event modal (Nuovo appuntamento) ── */}
      {canCreate && showAddModal && (
        <div className="fixed inset-0 z-50 bg-sidebar/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-label="Nuovo appuntamento" className="bg-surface rounded-2xl border-2 border-line-strong w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 shadow-xl">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-line">
              <p className="text-base font-bold text-ink">Nuovo appuntamento</p>
              <button
                onClick={closeAddModal}
                className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors"
                title="Chiudi"
                aria-label="Chiudi"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label htmlFor="event-title" className="block text-xs font-bold text-ink mb-1">{terms.clientSingular} & Prestazione</label>
                <input
                  id="event-title"
                  value={form.title}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                  placeholder="Es. Mario Rossi — Visita di controllo"
                  className="w-full rounded-xl px-3 py-2 text-sm bg-surface border border-line-strong text-ink placeholder:text-ink-muted font-semibold outline-none focus:border-accent focus:ring-1 focus:ring-accent"
                />
              </div>

              {appointmentTypes.length > 0 && (
                <div>
                  <label htmlFor="event-type" className="block text-xs font-bold text-ink mb-1">Tipo di appuntamento</label>
                  <select
                    id="event-type"
                    value={form.appointmentTypeId}
                    onChange={e => {
                      const type = appointmentTypes.find(x => x.id === e.target.value);
                      setForm(f => ({
                        ...f,
                        appointmentTypeId: e.target.value,
                        endTime: type && !f.endEdited ? addMinutesToTime(f.startTime, type.durationMinutes) : f.endTime,
                      }));
                    }}
                    className="w-full rounded-xl px-3 py-2 text-sm bg-surface border border-line-strong text-ink font-semibold outline-none focus:border-accent focus:ring-1 focus:ring-accent cursor-pointer"
                  >
                    <option value="">Nessuno</option>
                    {appointmentTypes.map(type => (
                      <option key={type.id} value={type.id}>
                        {type.label} · {type.durationMinutes} min
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="event-date" className="block text-xs font-bold text-ink mb-1">Data</label>
                <input
                  id="event-date"
                  type="date"
                  value={form.date}
                  onChange={e => setForm({ ...form, date: e.target.value })}
                  className="w-full rounded-xl px-3 py-2 text-sm bg-surface border border-line-strong text-ink font-semibold outline-none focus:border-accent focus:ring-1 focus:ring-accent"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="event-Inizio" className="block text-xs font-bold text-ink mb-1">Inizio</label>
                  <input id="event-Inizio"
                    type="time"
                    value={form.startTime}
                    onChange={e => {
                      const startTime = e.target.value;
                      const type = appointmentTypes.find(x => x.id === form.appointmentTypeId);
                      let endTime = form.endTime;
                      if (type && !form.endEdited) endTime = addMinutesToTime(startTime, type.durationMinutes);
                      else if (startTime >= form.endTime) endTime = addMinutesToTime(startTime, 60);
                      setForm({ ...form, startTime, endTime });
                    }}
                    className="w-full rounded-xl px-3 py-2 text-sm bg-surface border border-line-strong text-ink font-semibold outline-none focus:border-accent focus:ring-1 focus:ring-accent"
                  />
                </div>
                <div>
                  <label htmlFor="event-Fine" className="block text-xs font-bold text-ink mb-1">Fine</label>
                  <input id="event-Fine"
                    type="time"
                    value={form.endTime}
                    onChange={e => setForm({ ...form, endTime: e.target.value, endEdited: true })}
                    className="w-full rounded-xl px-3 py-2 text-sm bg-surface border border-line-strong text-ink font-semibold outline-none focus:border-accent focus:ring-1 focus:ring-accent"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="event-source" className="block text-xs font-bold text-ink mb-1">Calendario</label>
                <select
                  id="event-source"
                  value={form.source}
                  onChange={e => setForm({ ...form, source: e.target.value as EventSource })}
                  className="w-full rounded-xl px-3 py-2 text-sm bg-surface border border-line-strong text-ink font-bold outline-none focus:border-accent focus:ring-1 focus:ring-accent cursor-pointer"
                >
                  <option value="Manual" className="text-ink font-semibold">Manuale (studio)</option>
                  <option value="Google Calendar" disabled={!googleConnected} className="text-ink font-semibold">
                    Google Calendar Studio{googleConnected ? "" : " (non connesso)"}
                  </option>
                  <option value="Apple Calendar" disabled={!appleConnected} className="text-ink font-semibold">
                    Apple Calendar{appleConnected ? "" : " (non connesso)"}
                  </option>
                </select>
              </div>

              <AssetSelect value={form.assetId} onChange={assetId => setForm({ ...form, assetId })} />

              <div>
                <label htmlFor="event-description" className="block text-xs font-bold text-ink mb-1">Note</label>
                <textarea
                  id="event-description"
                  value={form.description}
                  onChange={e => setForm({ ...form, description: e.target.value })}
                  placeholder="Dettagli e note (opzionale)"
                  rows={3}
                  className="w-full rounded-xl px-3 py-2 text-sm bg-surface border border-line-strong text-ink placeholder:text-ink-muted font-medium outline-none focus:border-accent focus:ring-1 focus:ring-accent resize-none"
                />
              </div>
            </div>

            {formError && <p className="mt-3 text-xs font-semibold text-red-800">{formError}</p>}

            <div className="flex items-center justify-end gap-2.5 mt-5 pt-3 border-t border-line">
              <button
                onClick={closeAddModal}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-ink bg-surface-muted border border-line-strong hover:bg-line transition-colors"
              >
                Annulla
              </button>
              <button
                onClick={() => void submitNewEvent()}
                disabled={submitting}
                className="px-4 py-2 rounded-xl text-xs font-bold text-accent-ink bg-accent hover:bg-accent-hover shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting ? "Salvataggio…" : "Fissa appuntamento"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Apple connect modal ── */}
      {showAppleModal && (
        <div className="fixed inset-0 z-50 bg-sidebar/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={submitApple}
            className="bg-surface rounded-2xl border-2 border-line-strong w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 shadow-xl space-y-3.5"
          >
            <div className="flex items-center justify-between pb-2 border-b border-line">
              <p className="text-base font-bold text-ink">Collega Apple Calendar</p>
              <button
                type="button"
                onClick={() => setShowAppleModal(false)}
                className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors"
                aria-label="Chiudi"
              >
                <X size={16} />
              </button>
            </div>

            <div>
              <label htmlFor="apple-id" className="block text-xs font-bold text-ink mb-1">Apple ID</label>
              <input
                id="apple-id"
                type="email"
                autoComplete="username"
                value={appleForm.appleId}
                onChange={e => setAppleForm({ ...appleForm, appleId: e.target.value })}
                placeholder="nome@icloud.com"
                className="w-full rounded-xl px-3 py-2 text-sm bg-surface border border-line-strong text-ink placeholder:text-ink-muted outline-none focus:border-accent focus:ring-1 focus:ring-accent"
              />
            </div>

            <div>
              <label htmlFor="apple-password" className="block text-xs font-bold text-ink mb-1">Password specifica per app</label>
              <input
                id="apple-password"
                type="password"
                autoComplete="off"
                value={appleForm.appPassword}
                onChange={e => setAppleForm({ ...appleForm, appPassword: e.target.value })}
                placeholder="xxxx-xxxx-xxxx-xxxx"
                className="w-full rounded-xl px-3 py-2 text-sm bg-surface border border-line-strong text-ink placeholder:text-ink-muted outline-none focus:border-accent focus:ring-1 focus:ring-accent"
              />
              <p className="mt-1 text-[11px] text-ink-muted">
                Non è la password del tuo Apple ID: generala su{" "}
                <a href="https://account.apple.com" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent-text underline">
                  account.apple.com
                </a>
                .
              </p>
            </div>

            <div>
              <label htmlFor="apple-calendar" className="block text-xs font-bold text-ink mb-1">Nome calendario (opzionale)</label>
              <input
                id="apple-calendar"
                type="text"
                value={appleForm.calendarName}
                onChange={e => setAppleForm({ ...appleForm, calendarName: e.target.value })}
                placeholder="Es. Studio"
                className="w-full rounded-xl px-3 py-2 text-sm bg-surface border border-line-strong text-ink placeholder:text-ink-muted outline-none focus:border-accent focus:ring-1 focus:ring-accent"
              />
            </div>

            {appleError && <p className="text-xs font-semibold text-red-800">{appleError}</p>}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-line">
              <button
                type="button"
                onClick={() => setShowAppleModal(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-ink bg-surface-muted border border-line-strong hover:bg-line transition-colors"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={appleSubmitting}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-accent-ink bg-accent hover:bg-accent-hover shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {appleSubmitting && <LoaderCircle size={12} className="animate-spin" />}
                {appleSubmitting ? "Collegamento…" : "Collega"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ─── Sub-components ─────────────────────────────────────────────────────────

function EventChip({ event, onClick, expanded }: { event: CalendarEventData; onClick: () => void; expanded?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`w-full text-left rounded-lg bg-white border-l-[3px] hover:bg-surface-muted ${expanded ? "px-4 py-3" : "px-0.5 sm:px-1.5 py-2"}`}
      style={{ borderColor: statusOf(event).color }}
    >
      <div className="flex items-center flex-wrap gap-1">
        <p className={expanded ? "font-bold text-sm" : "font-semibold text-[10px] sm:text-[11px]"}>{event.time}{expanded && event.endTime && " – "+event.endTime}</p>
        {event.isAiGenerated && (
          <span className="hidden sm:flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-pink text-white">
            <Bot size={11} /> AI
          </span>
        )}
        <span className={expanded ? "ml-auto text-[11px] font-semibold text-ink-muted" : "sr-only"}>{statusOf(event).label}</span>
      </div>
      <p className={expanded ? "text-sm font-semibold mt-1" : "text-[11px] truncate mt-1"}>{event.title}</p>
      {expanded && <p className="text-xs mt-1 text-ink-muted">{event.description}</p>}
    </button>
  );
}

function EventDetail({ event, deleting, onDelete, onStatus }: { onStatus: (value: keyof typeof appointmentStates) => void; event: CalendarEventData; deleting: boolean; onDelete?: () => void }) {
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  async function changeStatus(value: string) {
    if (!isAppointmentStatus(value)) return;
    setSaving(true);
    setFailure("");
    try {
      await apiFetch("/api/calendar/events/" + encodeURIComponent(event.id), {
        method: "PATCH", body: JSON.stringify({ appointmentStatus: value }),
      });
      onStatus(value);
    } catch (err) {
      setFailure(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }
  const SourceIcon = SOURCE_META[event.source].icon;
  const timeLabel = event.endTime ? `${event.time}–${event.endTime}` : event.time;
  return (
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-1.5 mb-0.5">
        <p data-finder="record" className="text-sm font-semibold text-ink">{event.title}</p>
        {event.isAiGenerated && (
          <span className="flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800">
            <Bot size={8} /> Prenotato da IA
          </span>
        )}
      </div>
      <p className="text-xs text-ink-muted mb-1.5 flex items-center gap-1">
        <SourceIcon size={11} /> {formatLongDate(event.date)} · {timeLabel} · {event.source === "Manual" ? "Studio" : event.source}
      </p>
      <p className="text-xs text-ink-muted">{event.description}</p>
      {onDelete ? <label className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
        Stato appuntamento
        <select className="rounded-xl border border-line bg-white px-3 min-h-11 text-base"
          disabled={saving || deleting} value={event.appointmentStatus ?? "pending"}
          onChange={e => changeStatus(e.target.value)}>
          {Object.entries(appointmentStates).map(([key, state]) => <option key={key} value={key}>{state.label}</option>)}
        </select>
      </label> : <p className="mt-2 text-xs font-semibold">{statusOf(event).label}</p>}
      {saving && <p role="status" className="text-xs">Salvataggio…</p>}
      {failure && <p role="alert" className="text-xs text-red-800">{failure}</p>}
      {onDelete && <button
        onClick={onDelete}
        disabled={deleting || saving}
        className="mt-2.5 flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-red-800 border border-red-200 bg-red-50 hover:bg-red-100 transition-colors disabled:opacity-60"
      >
        <Trash2 size={11} /> {deleting ? "Eliminazione…" : "Elimina appuntamento"}
      </button>}
    </div>
  );
}

function SyncRow({
  label,
  provider,
  loadingStatus,
  busy,
  onClick,
}: {
  label: string;
  provider: ProviderStatus | undefined;
  loadingStatus: boolean;
  busy: boolean;
  onClick: () => void;
}) {
  const rowStatus: "connected" | "disconnected" | "syncing" = busy ? "syncing" : provider?.connected ? "connected" : "disconnected";
  const notConfigured = !loadingStatus && provider !== undefined && !provider.configured;
  const disabled = loadingStatus || notConfigured || busy;

  const meta = loadingStatus
    ? { icon: RefreshCw, color: "text-ink-muted", bg: "bg-surface-muted border-line", text: "Verifica…" }
    : notConfigured
    ? { icon: XCircle, color: "text-ink-muted", bg: "bg-surface-muted border-line", text: "Non configurato" }
    : rowStatus === "connected"
    ? { icon: CheckCircle2, color: "text-emerald-700", bg: "bg-emerald-50 border-emerald-200", text: "Sincronizzato" }
    : rowStatus === "syncing"
    ? { icon: RefreshCw, color: "text-amber-800", bg: "bg-amber-50 border-amber-200", text: "In corso…" }
    : { icon: XCircle, color: "text-ink-muted", bg: "bg-surface-muted border-line", text: "Non connesso" };
  const Icon = meta.icon;

  const lastSync = provider?.lastSync
    ? new Date(provider.lastSync).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <div className="space-y-1">
      <button
        onClick={onClick}
        disabled={disabled}
        title={notConfigured ? "Credenziali mancanti: vedi .env.example" : undefined}
        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-left transition-colors ${meta.bg}
          ${disabled ? "cursor-default" : "hover:brightness-95"}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Calendar size={13} className="text-ink-muted flex-shrink-0" />
          <span className="text-xs font-semibold text-ink truncate">{label}</span>
        </div>
        <span className={`flex items-center gap-1 text-[10px] font-bold flex-shrink-0 ${meta.color}`}>
          <Icon size={11} className={rowStatus === "syncing" ? "animate-spin" : ""} />
          {meta.text}
        </span>
      </button>
      {notConfigured && (
        <p className="text-[10px] text-ink-muted px-1">Integrazione non disponibile</p>
      )}
      {rowStatus === "connected" && (provider?.account || lastSync || provider?.calendarName) && (
        <p className="text-[10px] text-ink-muted px-1 truncate">
          {provider?.account}
          {provider?.calendarName && ` · ${provider.calendarName}`}
          {provider?.account && lastSync && " · "}
          {lastSync && `ultimo sync ${lastSync}`}
        </p>
      )}
      {provider?.error && <p className="text-[10px] text-red-800 px-1">{provider.error}</p>}
    </div>
  );
}
