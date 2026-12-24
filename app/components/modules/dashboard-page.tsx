"use client";

import { statusOf } from "@/app/lib/appointment-status";
import { usePractice } from "../layout/practice";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, FileText, ListChecks, MessageCircle, Plus, Sparkles } from "lucide-react";

import { Skeleton, ErrorState } from "@/app/components/ui/async-state";
import { DAYS_OF_WEEK } from "@/app/constants/calendar";
import { useApiData } from "@/app/hooks/use-api-data";
import { useMe } from "@/app/hooks/use-me";
import { useTerms } from "@/app/hooks/use-terms";
import RemindersCard from "./reminders-card";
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

const icons = { agenda: CalendarDays, chat: MessageCircle, tasks: ListChecks, quotes: FileText };

function Metric({kind, title, href, value, caption}: {
  kind: keyof typeof icons; title: string; href: string; value: number | null; caption: string;
}) {
  const Icon = icons[kind];
  return <Link href={href} className="summary-metric min-w-0 px-3 min-[450px]:px-5 py-4 sm:py-5 hover:bg-white/5">
    <div className="flex items-center gap-1.5 text-[13px] min-[450px]:text-[15px] font-semibold">
      <Icon size={16} className="metric-icon text-blush shrink-0"/>
      <span className="truncate">{title}</span>
      <ArrowUpRight size={15} className="ml-auto opacity-70 hidden sm:block"/>
    </div>
    <div className="summary-values">
      <span className="text-[30px] leading-none sm:text-4xl font-bold tracking-tight tabular-nums">{value ?? "–"}</span>
      <span className="summary-caption">{value == null ? "" : caption}</span>
    </div>
  </Link>;
}

export default function DashboardPage() {
  const practice = usePractice();
  const terms = useTerms();
  const { data: me, loading, error, reload } = useMe();
  const [today] = useState(() => toISODate(new Date()));
  const [date, setDate] = useState(today);
  const [expanded, setExpanded] = useState(false);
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
  const canReadReminders = can(me?.permissions,"reminders:read");
  const reminders = useApiData<ReminderData[]>(canReadReminders ? "/api/reminders" : null);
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
  const grid = "grid gap-5 xl:gap-6 " + (calendar && (messaging || canReadReminders) ? "min-[900px]:grid-cols-[minmax(0,1.42fr)_minmax(325px,1fr)]" : "");
  return <div className="space-y-5 xl:space-y-6">
    {count > 0 && <section aria-label="Riepilogo" className={`grid rounded-[24px] bg-cocoa text-brand-ink overflow-hidden divide-brand-ink/15 [&>*]:border-brand-ink/15 ${count === 4 ? "grid-cols-2 min-[900px]:grid-cols-4 [&>*:nth-child(even)]:border-l [&>*:nth-child(n+3)]:border-t min-[900px]:[&>*:nth-child(n+3)]:border-t-0 min-[900px]:divide-x" : "sm:grid-flow-col sm:auto-cols-fr sm:divide-x"}`}>
      {calendar && <Metric kind="agenda" title="Appuntamenti" href={`/agenda?giorno=${today}`} value={scheduled?.filter(e => e.date === today).length ?? null} caption={`${scheduled?.length} in settimana`}/>}
      {messaging && <Metric kind="chat" title="Messaggi" href="/chat?filtro=non-letti" value={messages.data ? unread : null} caption="da leggere"/>}
      {activity && <Metric kind="tasks" title={terms.tasksLabel} href="/attivita" value={tasks.data ? active.length : null} caption={`${urgent.length} ad alta priorità`}/>}
      {quoting && <Metric kind="quotes" title={terms.quotePlural} href="/preventivi" value={quotes.data ? pending.length : null} caption={`${formatEuro(total)} in attesa`}/>}
    </section>}
    {activity && tasks.data && tasks.data.length > 0 && <Link href={urgent.length || active.length ? detail("/attivita", (urgent[0] ?? active[0]).id) : "/attivita"}
      className="flex items-center gap-3 sm:gap-4 rounded-2xl bg-surface border border-line px-4 py-3 hover:border-line-strong">
      <span className="shrink-0 size-12 relative grid place-items-center text-xs font-bold tabular-nums">
        <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden="true">
          <circle cx="20" cy="20" r="17" fill="none" stroke="var(--line)" strokeWidth="3"/>
          <circle cx="20" cy="20" r="17" fill="none" stroke="var(--pink)" strokeLinecap="round" strokeWidth="3" pathLength="100" strokeDasharray={`${100*(1-active.length/tasks.data.length)} 100`}/>
        </svg>
        {tasks.data.length - active.length}/{tasks.data.length}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-xs font-semibold text-ink-muted">{terms.tasksLabel} completate · {urgent.length ? "Priorità alta" : active.length ? "Prossimo passo" : "Tutto fatto"}</span>
        <span className="block mt-1 text-sm font-bold line-clamp-2">{(urgent[0] ?? active[0])?.title ?? "Apri la bacheca"}</span>
      </span>
      <ChevronRight className="text-pink shrink-0" size={18}/>
    </Link>}
    <div className={grid}>
      {calendar && <section className={card}>
        <SectionTitle icon={<CalendarDays size={21}/>} title="Agenda" action="Apri agenda" href={dayLink}/>
        <div className="px-3 sm:px-6 pb-4">
          <div className="flex items-center justify-between gap-1 py-3 border-b border-line">
            <button aria-label="Settimana precedente" onClick={() => setDate(addDays(date,-7))} className="py-3 sm:px-1 rounded-lg hover:bg-ink/5"><ChevronLeft size={17}/></button>
            {days.map((day,i) => <button key={day.date} aria-label={formatLongDate(day.date)} aria-pressed={day.date===date} onClick={() => { if (day.date !== date) practice(day.date === today ? 2 : 1); setDate(day.date); setExpanded(false); }}
              className={`flex-1 max-w-[64px] py-2 grid justify-items-center rounded-[14px] ${day.date === date ? "bg-pink text-white" : day.isToday ? "ring-1 ring-pink" : "hover:bg-ink/5"}`}>
              <span className="text-[11px] sm:text-xs font-medium">{DAYS_OF_WEEK[i]}</span>
              <span className="text-lg sm:text-xl font-bold leading-tight tracking-tight">{day.dateNum}</span>
              <span className={`size-1 rounded-full mt-1 ${events.data?.some(e => e.date === day.date) ? day.date === date ? "bg-white" : "bg-pink" : ""}`}/>
            </button>)}
            <button aria-label="Settimana successiva" onClick={() => setDate(addDays(date,7))} className="py-3 sm:px-1 rounded-lg hover:bg-ink/5"><ChevronRight size={17}/></button>
          </div>
          {date !== today && <div className="flex justify-between py-3 text-xs font-semibold"><span>{formatLongDate(date)}</span><button className="underline" onClick={() => {setDate(today); practice(2);}}>Torna a oggi</button></div>}
          <div className="divide-y divide-line">
            <Content state={events} count={appointments.length}>
              {appointments.slice(0,expanded ? undefined : 3).map(e => <Link key={e.id} href={dayLink+"&id="+encodeURIComponent(e.id)} className={row}>
                <span className="w-14 sm:w-16 text-center shrink-0"><span className="block text-[14px] sm:text-[15px] font-bold tabular-nums">{e.time}</span><span className="block text-[12px] text-ink-muted tabular-nums">{e.endTime}</span></span>
                <span className="w-1 h-10 rounded-full shrink-0" style={{background:statusOf(e).color}}><span className="sr-only">{statusOf(e).label}</span></span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] sm:text-[15px] font-semibold truncate">{e.title}</span>
                  {e.description && <span className="block truncate text-[12px] sm:text-[13px] text-ink-muted mt-0.5">{e.description}</span>}
                </span>
                {e.isAiGenerated && <span className="flex gap-1 px-2 py-1 bg-white border border-line rounded-full items-center text-[11px] font-semibold"><Sparkles size={13} className="text-pink"/>AI</span>}
                <ChevronRight className="text-ink-muted shrink-0" size={16}/>
              </Link>)}
            </Content>
          </div>
          {appointments.length > 3 && <button className="py-3 text-sm font-semibold w-full hover:underline" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? "Mostra meno" : `Mostra tutti gli appuntamenti (${appointments.length})`}
          </button>}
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
        {canReadReminders && <RemindersCard state={reminders} compact canWrite={can(me?.permissions,"reminders:write")}/>}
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
