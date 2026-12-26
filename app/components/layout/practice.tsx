"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, RotateCcw, Search, X } from "lucide-react";
import { visibleNavItems, type NavArea } from "@/app/constants/navigation";
import { useMe } from "@/app/hooks/use-me";
import { can } from "@/lib/auth/permissions";

/** Guida di AriA: benvenuto → dove trovarla → esercizio della sezione. */
type Exercise = [title: string, first: string, second: string, feedback: string];

const exercises: Record<string, Exercise> = {
  "/": ["Organizza la settimana", "Nell’agenda qui sotto, scegli un giorno diverso da oggi.", "Ora tocca «Torna a oggi» sotto le date.", "Sei di nuovo sulla giornata di oggi. Puoi controllare altre date senza uscire dalla panoramica."],
  "/agenda": ["Filtra gli appuntamenti", "Scegli uno stato nella legenda per filtrare gli appuntamenti.", "Controlla quanti appuntamenti restano. Tocca «Mostra tutti» per togliere il filtro.", "Hai ripristinato l’agenda completa. I filtri funzionano anche in Settimana e Mese."],
  "/chat": ["Trova i messaggi da leggere", "Nell’elenco delle conversazioni, tocca «Non lette».", "Tocca «Tutte» per includere anche le chat già lette.", "Hai ritrovato tutte le conversazioni senza cambiare lo stato di lettura."],
  "/attivita": ["Distingui le attività del team", "Tocca «Personale» per vedere le attività dello staff.", "Tocca «Tutte» per includere anche le attività dell’AI.", "Ora puoi confrontare il lavoro del team con quello dell’AI."],
  "/clienti": ["Cerca una scheda", "Nell’elenco, digita almeno due lettere nel campo di ricerca.", "Osserva il numero di risultati e cancella il testo della ricerca.", "Hai ripristinato l’elenco. Puoi cercare anche per codice o telefono."],
  "/preventivi": ["Controlla gli invii", "Tocca «Inviati» per vedere le proposte in attesa di risposta.", "Tocca «Tutti» per rivedere anche bozze e proposte già valutate.", "Hai ripristinato l’elenco completo."],
  "/magazzino": ["Prepara il riordino", "Attiva «Solo sotto scorta» sotto la ricerca.", "Ora disattiva «Solo sotto scorta» per rivedere gli altri articoli.", "Hai controllato le scorte senza modificare le quantità."],
  "/impostazioni": ["Esplora le impostazioni", "Tocca la scheda «Agenda» qui sotto per vedere i tipi di appuntamento.", "Tocca «Studio» per tornare alle impostazioni generali.", "Ora sai dove trovare la durata degli appuntamenti e le impostazioni dello studio."],
  "/contabile": ["Confronta gli importi", "Tocca «Accettati» nel riepilogo.", "Prendi nota dell’importo e tocca «Totale» per confrontarlo con tutte le proposte.", "Il totale include anche le proposte ancora in attesa di risposta."],
};

type Step = 1 | 2;
type Mode = "welcome" | "here" | "guide" | "closed";
interface Practice {
  mode: Mode;
  show: (mode: Mode) => void;
  complete: (step: Step) => void;
  /** Assente nelle pagine senza esercizio (es. dettaglio articolo) */
  exercise: Exercise | undefined;
  completed: number;
}

const Context = createContext<Practice | null>(null);
const noop = () => {};
export const usePractice = () => useContext(Context)?.complete ?? noop;

const MODES: readonly string[] = ["welcome", "here", "guide", "closed"];
const OFFLINE = process.env.NEXT_PUBLIC_OFFLINE_PREVIEW === "1";
/** Riserva quando localStorage non è disponibile (navigazione privata, anteprima locale) */
const memory = new Map<string, Mode>();

function savedMode(key: string): Mode {
  if (typeof window === "undefined") return "closed";
  const current = memory.get(key);
  if (current || OFFLINE) return current ?? "welcome";
  try {
    const saved = window.localStorage.getItem(key);
    return saved && MODES.includes(saved) ? saved as Mode : "welcome";
  } catch {
    return "welcome";
  }
}

function saveMode(key: string, mode: Mode) {
  memory.set(key, mode);
  if (OFFLINE) return;
  try {
    window.localStorage.setItem(key, mode);
  } catch {
    // Resta in memoria fino al ricaricamento
  }
}

export function PracticeProvider({ area, children }: { area: NavArea; children: ReactNode }) {
  const { data: me } = useMe();
  const path = usePathname();
  const [state, setState] = useState<{ key: string; mode: Mode } | null>(null);
  const [completed, setCompleted] = useState(0);
  const key = `segretaria.aria.practice.${me?.company?.id}.${me?.user.id}`;
  const mode: Mode = state?.key === key ? state.mode : me?.company ? savedMode(key) : "closed";
  const available = visibleNavItems(area, me).some(item => item.href === path)
    && (path !== "/" || can(me?.permissions, "calendar:read"));
  const exercise = available ? exercises[path.replace(/^\/contabile\//, "/")] : undefined;

  function show(next: Mode) {
    setState({ key, mode: next });
    setCompleted(0);
    saveMode(key, next);
  }

  const value: Practice | null = me?.company ? {
    mode, show, exercise, completed,
    complete: mode === "guide" && exercise ? step => setCompleted(prev => step === prev + 1 ? step : prev) : noop,
  } : null;
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Comandi della guida per la ricerca */
export function useGuideControls() {
  const guide = useContext(Context);
  return {
    restart: guide?.exercise ? () => guide.show("guide") : undefined,
    closeGuide: () => guide?.show("closed"),
  };
}

export function AriaName() {
  return <span className="whitespace-nowrap font-extrabold tracking-tight">Ar<span className="text-pink">iA</span></span>;
}

/** Testolina di AriA: si solleva quando la guida o la ricerca è aperta */
export function AriaHead({ className, active = false }: { className: string; active?: boolean }) {
  return <span aria-hidden="true" className={`block shrink-0 aspect-[1000/760] bg-contain bg-center bg-no-repeat transition-transform motion-reduce:transition-none ${
    active ? "bg-[url(/aria/testa-attiva.svg)] -translate-y-0.5" : "bg-[url(/aria/testa.svg)]"} ${className}`}/>;
}

const MOODS = {
  felice: "bg-[url(/aria/felice.webp)]",
  curiosa: "bg-[url(/aria/curiosa.webp)]",
  sorpresa: "bg-[url(/aria/sorpresa.webp)]",
};
const ACTION = "inline-flex items-center justify-center gap-1.5 min-h-11 rounded-xl px-3 text-sm font-semibold hover:bg-line";
const ACTION_MAIN = "inline-flex items-center justify-center gap-1.5 min-h-11 rounded-xl px-4 text-sm font-bold bg-brand text-white hover:bg-brand-hover";

interface AriaProps {
  onSearch: (opener: HTMLElement) => void;
}

/** La testolina: porta avanti la guida oppure, a guida chiusa o finita, apre la ricerca. */
export function AriaTrigger({ onSearch, searching }: AriaProps & { searching: boolean }) {
  const guide = useContext(Context);
  if (!guide) return null;
  const open = guide.mode !== "closed";
  const asks = !open || guide.completed === 2;
  const label = asks ? "Chiedi ad AriA"
    : guide.mode === "guide" ? "Chiudi la guida di AriA"
    : guide.mode === "welcome" ? "Continua con AriA" : "Inizia la guida con AriA";
  return <button type="button" className="shrink-0 inline-flex items-center gap-1.5 h-11 pl-2 pr-3 rounded-xl bg-blush text-brand text-lg leading-none font-extrabold tracking-tight active:scale-95" aria-expanded={searching || open}
    aria-controls={open && !asks ? "aria-guide" : undefined} aria-label={label} title={label}
    aria-haspopup={asks ? "dialog" : undefined}
    onClick={e => asks
      ? onSearch(e.currentTarget)
      : guide.show(guide.mode === "welcome" ? "here" : guide.mode === "here" ? "guide" : "closed")}>
    <AriaHead className="w-8" active={searching || open}/><span>AriA</span>
  </button>;
}

export function AriaCard({ onSearch }: AriaProps) {
  const guide = useContext(Context);
  if (!guide || guide.mode === "closed") return null;
  const { mode, exercise, completed, show } = guide;
  const done = completed === 2;
  const mood: keyof typeof MOODS = mode === "welcome" || done ? "felice" : mode === "here" || completed ? "sorpresa" : "curiosa";
  return <section id="aria-guide" aria-label="Guida di AriA"
    className="relative order-last col-span-full w-full grid grid-cols-[5.5rem_minmax(0,1fr)] sm:grid-cols-[8rem_minmax(0,1fr)] xl:grid-cols-[8rem_minmax(0,1fr)_auto] items-center gap-x-4 sm:gap-x-6 gap-y-3 rounded-[24px] border border-pink/20 bg-linear-to-r from-pink/15 to-surface p-4 pr-11 sm:px-6">
    <div aria-hidden="true" className={`h-28 sm:h-32 sm:max-xl:row-span-2 bg-contain bg-center bg-no-repeat ${MOODS[mood]}`}/>
    <div role="status" aria-atomic="true" className="min-w-0 max-w-prose text-sm sm:text-base font-medium leading-snug">
      {mode === "welcome" ? <>
        <p className="mb-1 text-xs font-bold text-ink-muted">La tua assistente</p>
        <p><strong className="block mb-1 text-xl sm:text-3xl font-extrabold tracking-tight">Ciao, io sono <AriaName/>.</strong> Sarò la tua spalla che ti accompagnerà lungo la guida!</p>
      </> : mode === "here" ? <>
        <h2 className="mb-1 text-xl sm:text-2xl leading-tight">Mi troverai sempre disponibile qui</h2>
        <p>Tocca la mia testolina per iniziare la guida. Quando hai finito, toccala di nuovo per cercare in tutta SegretarIA.</p>
      </> : exercise ? <>
        <div className="flex items-center gap-1.5 mb-1 text-xs font-bold text-ink-muted"><AriaName/> · {done ? "2 su 2" : `Passaggio ${completed + 1} di 2`}
          <progress className="max-sm:hidden w-16 h-1.5 appearance-none overflow-hidden rounded-full bg-white [&::-webkit-progress-bar]:bg-white [&::-webkit-progress-value]:bg-pink [&::-moz-progress-bar]:bg-pink" aria-hidden="true" max={2} value={completed}/>
        </div>
        <h2 className="mb-1 text-xl sm:text-2xl leading-tight">{done ? "Guida completata" : exercise[0]}</h2>
        <p>{exercise[completed + 1]}{done && " Ora tocca la mia testolina per cercare in tutta SegretarIA."}</p>
      </> : <>
        <h2 className="mb-1 text-xl sm:text-2xl leading-tight"><AriaName/></h2>
        <p>Apri una sezione dal menu per iniziare un esercizio, oppure usa la ricerca.</p>
      </>}
    </div>
    <div className="max-sm:col-span-full flex flex-wrap items-center gap-1.5">
      {mode !== "guide" ? (
        <button className={ACTION_MAIN} onClick={() => show(mode === "welcome" ? "here" : "guide")}>
          {mode === "welcome" ? "Piacere, AriA!" : "Inizia la guida"} <ArrowRight size={17}/>
        </button>
      ) : done ? <>
        <button className={ACTION_MAIN} onClick={() => show("closed")}>Fine</button>
        <button className={ACTION} onClick={() => show("guide")}>Riprova</button>
      </> : <>
        <button className={ACTION} onClick={e => onSearch(e.currentTarget)}><Search size={16}/> Cerca</button>
        <button className={ACTION} aria-label="Rivedi la presentazione" title="Rivedi la presentazione" onClick={() => show("welcome")}><RotateCcw size={16}/></button>
      </>}
    </div>
    <button className="absolute top-1 right-1 size-10 grid place-items-center rounded-xl hover:bg-line" onClick={() => show("closed")} aria-label="Chiudi guida"><X size={19}/></button>
  </section>;
}
