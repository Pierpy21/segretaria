"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, FileText, ListChecks, MessageCircle, Plus, Sparkles } from "lucide-react";
import { SummaryArt, type SummaryKind } from "@/app/components/dashboard/summary-art";
import { Skeleton, ErrorState } from "@/app/components/ui/async-state";
import { DAYS_OF_WEEK } from "@/app/constants/calendar";
import { useApiData } from "@/app/hooks/use-api-data";
import { useMe } from "@/app/hooks/use-me";
import { useTerms } from "@/app/hooks/use-terms";
import { apiFetch } from "@/app/lib/api-client";
import { addDays, buildWeek, formatLongDate, getVisibleRange, toISODate } from "@/app/lib/calendar-dates";
import { formatEuro, parseAmount } from "@/app/lib/amount";
import { can } from "@/lib/auth/permissions";
import type { CalendarEventData, ReminderData } from "@/app/types/calendar";
import type { ChatListItem } from "@/app/types/messaging";
import type { Quote } from "@/app/types/quotes";
import type { BoardTask } from "@/app/types/api";

const card = "min-w-0 overflow-hidden rounded-[24px] border border-line bg-surface";
const row = "flex items-center gap-3 w-full py-3.5 text-left hover:bg-ink/[.035] rounded-none";
const empty = "py-7 text-center text-sm text-ink-muted";
const detail = (path: string, id: string) => path + "?id=" + encodeURIComponent(id);

function Content({state, children, count}: {
  state: {loading: boolean; error: string | null; reload: () => void};
  children: ReactNode;
  count: number;
}) {
  if (state.loading) return <Skeleton className="h-28"/>;
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload}/>;
  return count ? children : <p className={empty}>Nessun elemento da mostrare</p>;
}

function SectionTitle({icon, title, action, href}: {icon: ReactNode; title: string; action: string; href: string}) {
  return <div className="flex items-center gap-2 flex-wrap justify-between px-4 sm:px-6 pt-5 pb-2">
    <h2 className="flex items-center gap-2 text-[18px] sm:text-[20px] font-bold">{icon}{title}</h2>
    <Link href={href} className="flex items-center gap-1.5 text-[12px] sm:text-[13px] font-semibold hover:underline underline-offset-4">{action}<ArrowRight size={16} className="text-pink"/></Link>
  </div>;
}

function Metric({kind, title, href, value, caption}: {
  kind: SummaryKind; title: string; href: string; value: number | null; caption: string;
}) {
  return <Link href={href} className="summary-metric group flex items-center justify-between gap-1 px-3 py-4 sm:px-6 sm:py-6 hover:bg-white/5">
    <div>
      <span className="flex items-center gap-1 text-[30px] sm:text-[44px] leading-none tracking-[-.05em] font-bold">
        {value ?? "–"}<ArrowUpRight size={15} className="self-start mt-1 text-blush"/>
      </span>
      <span className="block text-[12px] sm:text-[15px] lg:text-[13px] xl:text-[15px] font-semibold mt-2">{title}</span>
      <span className="block text-[10px] sm:text-xs min-[900px]:text-[11px] 2xl:text-xs text-brand-ink-muted mt-0.5">{value == null ? "–" : caption}</span>
    </div>
    <SummaryArt kind={kind}/>
  </Link>;
}

function Reminders({canWrite}: {canWrite:boolean}) {
  const reminders = useApiData<ReminderData[]>("/api/reminders");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const list = (reminders.data ?? []).filter(r => r.status === "active").sort((a,b) => a.time.localeCompare(b.time));
  async function complete(id: string) {
    setBusy(true);
    setError(false);
    try {
      const updated = await apiFetch<ReminderData>("/api/reminders/" + encodeURIComponent(id), {method:"PATCH", body:JSON.stringify({status:"resolved"})});
      reminders.mutate(items => (items ?? []).map(r => r.id === id ? updated : r));
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <section className={card}>
    <SectionTitle icon={<Clock3 size={20}/>} title="Promemoria" action="Vedi tutti" href="/agenda#promemoria"/>
    <div className="px-4 sm:px-6 pb-2 divide-y divide-line">
      {error && <p role="alert" className="text-sm text-danger">Modifica non riuscita. Riprova.</p>}
      <Content state={reminders} count={list.length}>
        {list.slice(0,4).map(r => <div key={r.id} className="flex items-center gap-3 py-4">
          {canWrite && <button className="group shrink-0 rounded-full border border-line-strong hover:bg-pink hover:border-pink size-5 grid place-items-center" disabled={busy} onClick={() => complete(r.id)} aria-label={`Completa ${r.text}`}><Check size={14} className="opacity-0 text-white group-hover:opacity-100"/></button>}
          <span className="flex-1 text-[13px] font-medium">{r.text}</span>
          <time className="font-mono text-xs text-ink-muted">{r.time}</time>
        </div>)}
      </Content>
    </div>
  </section>;
}

export default function DashboardPage() {
  const terms = useTerms();
  const { data: me, loading, error, reload } = useMe();
  const [today] = useState(() => toISODate(new Date()));
  const [date, setDate] = useState(today);
  const week = getVisibleRange("Week", date);
  const days = buildWeek(date,today);
  const calendar = can(me?.permissions,"calendar:read");
  const messaging = can(me?.permissions,"chat:read");
  const activity = can(me?.permissions,"tasks:read");
  const quoting = can(me?.permissions,"quotes:read");
  const range = getVisibleRange("Week",today);
  const weekUrl = (period: typeof range) => `/api/calendar/events?from=${period.from}&to=${period.to}`;
  const events = useApiData<CalendarEventData[]>(calendar ? weekUrl(week) : null);
  const currentWeek = useApiData<CalendarEventData[]>(calendar && range.from !== week.from ? weekUrl(range) : null);
  const scheduled = range.from === week.from ? events.data : currentWeek.data;
  const messages = useApiData<ChatListItem[]>(messaging ? "/api/conversations" : null);
  const tasks = useApiData<BoardTask[]>(activity ? "/api/tasks" : null);
  const quotes = useApiData<Quote[]>(quoting ? "/api/quotes" : null);

  if (loading) return <Skeleton className="h-36"/>;
  if (error) return <ErrorState message={error} onRetry={reload}/>;
  const appointments = (events.data ?? []).filter(e => e.date === date).sort((a,b) => a.time.localeCompare(b.time));
  const unread = (messages.data ?? []).reduce((n,c) => n+c.unread,0);
  const active = (tasks.data ?? []).filter(t => t.columnId !== "done");
  const urgent = active.filter(t => t.priority === "high");
  const pending = (quotes.data ?? []).filter(q => q.status === "pending_ai" || q.status === "quote_sent");
  const total = pending.reduce((n,q) => n+(parseAmount(q.amount) ?? 0),0);
  const count = [calendar,messaging,activity,quoting].filter(Boolean).length;
  const dayLink = "/agenda?giorno=" + date;
  const grid = "grid gap-5 xl:gap-6 " + (calendar && (messaging || can(me?.permissions,"reminders:read")) ? "min-[900px]:grid-cols-[minmax(0,1.42fr)_minmax(325px,1fr)]" : "");
  return <div className="space-y-5 xl:space-y-6">
    {count > 0 && <section aria-label="Riepilogo" className={`grid rounded-[24px] bg-cocoa text-brand-ink overflow-hidden divide-brand-ink/15 [&>*]:border-brand-ink/15 ${count === 4 ? "grid-cols-2 min-[900px]:grid-cols-4 [&>*:nth-child(even)]:border-l [&>*:nth-child(n+3)]:border-t min-[900px]:[&>*:nth-child(n+3)]:border-t-0 min-[900px]:divide-x" : "sm:grid-flow-col sm:auto-cols-fr sm:divide-x"}`}>
      {calendar && <Metric kind="agenda" title="Appuntamenti" href={`/agenda?giorno=${today}`} value={scheduled?.filter(e => e.date === today).length ?? null} caption={`Oggi · ${scheduled?.length} in settimana`}/>}
      {messaging && <Metric kind="chat" title="Messaggi" href="/chat?filtro=non-letti" value={messages.data ? unread : null} caption="Da leggere"/>}
      {activity && <Metric kind="tasks" title={terms.tasksLabel} href="/attivita" value={tasks.data ? active.length : null} caption={`${urgent.length} ad alta priorità`}/>}
      {quoting && <Metric kind="quotes" title={terms.quotePlural} href="/preventivi" value={quotes.data ? pending.length : null} caption={`${formatEuro(total)} in attesa`}/>}
    </section>}
    <div className={grid}>
      {calendar && <section className={card}>
        <SectionTitle icon={<CalendarDays size={21}/>} title="Agenda" action="Apri agenda" href={dayLink}/>
        <div className="px-3 sm:px-6 pb-4">
          <div className="flex items-center justify-between gap-1 py-3 border-b border-line">
            <button aria-label="Settimana precedente" onClick={() => setDate(addDays(date,-7))} className="py-3 sm:px-1 rounded-lg hover:bg-ink/5"><ChevronLeft size={17}/></button>
            {days.map((day,i) => <button key={day.date} aria-label={formatLongDate(day.date)} aria-pressed={day.date===date} onClick={() => setDate(day.date)}
              className={`flex-1 max-w-[64px] py-2 grid justify-items-center rounded-[14px] ${day.date === date ? "bg-pink text-white" : day.isToday ? "ring-1 ring-pink" : "hover:bg-ink/5"}`}>
              <span className="text-[11px] sm:text-xs font-medium">{DAYS_OF_WEEK[i]}</span>
              <span className="text-lg sm:text-xl font-bold leading-tight tracking-tight">{day.dateNum}</span>
              <span className={`size-1 rounded-full mt-1 ${events.data?.some(e => e.date === day.date) ? day.date === date ? "bg-white" : "bg-pink" : ""}`}/>
            </button>)}
            <button aria-label="Settimana successiva" onClick={() => setDate(addDays(date,7))} className="py-3 sm:px-1 rounded-lg hover:bg-ink/5"><ChevronRight size={17}/></button>
          </div>
          {date !== today && <div className="flex justify-between py-3 text-xs font-semibold"><span>{formatLongDate(date)}</span><button className="underline" onClick={() => setDate(today)}>Torna a oggi</button></div>}
          <div className="divide-y divide-line">
            <Content state={events} count={appointments.length}>
              {appointments.map(e => <Link key={e.id} href={dayLink+"&id="+encodeURIComponent(e.id)} className={row}>
                <span className="w-14 sm:w-16 text-center shrink-0"><span className="block text-[14px] sm:text-[15px] font-bold tabular-nums">{e.time}</span><span className="block text-[12px] text-ink-muted tabular-nums">{e.endTime}</span></span>
                <span className="w-1 h-10 rounded-full shrink-0" style={{background:e.color}}/>
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] sm:text-[15px] font-semibold truncate">{e.title}</span>
                  {e.description && <span className="block truncate text-[12px] sm:text-[13px] text-ink-muted mt-0.5">{e.description}</span>}
                </span>
                {e.isAiGenerated && <span className="flex gap-1 px-2 py-1 bg-white border border-line rounded-full items-center text-[11px] font-semibold"><Sparkles size={13} className="text-pink"/>AI</span>}
                <ChevronRight className="text-ink-muted shrink-0" size={16}/>
              </Link>)}
            </Content>
          </div>
          {can(me?.permissions,"calendar:write") && <Link className="flex items-center justify-center gap-2 text-sm font-semibold py-3 border border-dashed border-line-strong hover:bg-ink/5 rounded-xl mt-3" href={dayLink+"&nuovo=1"}><Plus size={16}/>Nuovo appuntamento</Link>}
        </div>
      </section>}
      <div className="min-w-0 space-y-5 xl:space-y-6">
        {messaging && <section className={card}>
          <SectionTitle icon={<MessageCircle size={21}/>} title="Messaggi" action="Apri chat" href="/chat"/>
          <div className="px-4 sm:px-6 pb-2 divide-y divide-line">
            <Content state={messages} count={messages.data?.length ?? 0}>
              {messages.data?.slice(0,4).map((c,i) => <Link key={c.id} href={detail("/chat",c.id)} className={row}>
                <span className={`size-10 rounded-full grid place-items-center font-semibold text-[13px] shrink-0 ${["bg-pink text-white","bg-brand/10","bg-brand-ink border border-line","bg-brand text-white"][i]}`}>{c.initials}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2"><span className="font-semibold truncate text-[14px]">{c.name}</span>
                    {c.ai && <Sparkles aria-label="AI" className="text-pink" size={14}/>}
                    <span className="ml-auto text-[11px] text-ink-muted">{c.time}</span></span>
                  <span className="mt-1 flex items-center gap-2"><span className="truncate text-[13px] text-ink-muted">{c.snippet}</span>
                    {c.unread>0 && <span className="ml-auto shrink-0 rounded-full bg-pink text-white text-center min-w-[19px] px-1 leading-[19px] text-[11px] font-bold">{c.unread}</span>}</span>
                </span>
              </Link>)}
            </Content>
          </div>
        </section>}
        {can(me?.permissions,"reminders:read") && <Reminders canWrite={can(me?.permissions,"reminders:write")}/>}
      </div>
    </div>
    <div className={`grid gap-5 xl:gap-6 ${activity && quoting ? "min-[900px]:grid-cols-2" : ""}`}>
      {activity && <section className={card}>
        <SectionTitle icon={<ListChecks size={21}/>} title={terms.tasksLabel} action="Apri bacheca" href="/attivita"/>
        <div className="px-5 pb-3 divide-y divide-line"><Content state={tasks} count={active.length}>
          {active.slice(0,5).map(t => <Link key={t.id} href={detail("/attivita",t.id)} className={row}>
            <span className={`size-2 rounded-full shrink-0 ${t.priority === "high" ? "bg-pink" : "bg-brand/35"}`}/><span className="flex-1 text-sm font-medium">{t.title}</span><ChevronRight size={15}/>
          </Link>)}
        </Content></div>
      </section>}
      {quoting && <section className={card}>
        <SectionTitle icon={<FileText size={20}/>} title={terms.quotePlural} action="Vedi tutti" href="/preventivi"/>
        <div className="px-5 pb-3 divide-y divide-line"><Content state={quotes} count={pending.length}>
          {pending.slice(0,5).map(q => <Link key={q.id} href={detail("/preventivi",q.id)} className={row}>
            <span className="flex-1 min-w-0"><span className="block font-semibold text-sm">{q.client}</span><span className="block truncate text-xs text-ink-muted">{q.type}</span></span>
            <span className="text-sm font-semibold">{q.amount}</span><ChevronRight size={15}/>
          </Link>)}
        </Content>
        {can(me?.permissions,"quotes:write") && <Link className="flex items-center justify-center gap-2 text-sm font-semibold py-3 hover:bg-ink/5 rounded-xl" href="/preventivi?nuovo=1"><Plus size={16}/>Nuovo {terms.quoteSingular.toLowerCase()}</Link>}
        </div>
      </section>}
    </div>
  </div>;
}
