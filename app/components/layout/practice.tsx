"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { CheckCircle2, Compass, X } from "lucide-react";
import { visibleNavItems, type NavArea } from "@/app/constants/navigation";
import { useMe } from "@/app/hooks/use-me";
import { can } from "@/lib/auth/permissions";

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
interface Practice {
  open: boolean;
  toggle: () => void;
  restart: () => void;
  complete: (step: Step) => void;
  exercise: Exercise;
  completed: number;
}

const Context = createContext<Practice | null>(null);
const noop = () => {};
export const usePracticeOpen = () => useContext(Context)?.open ?? false;
export const usePractice = () => useContext(Context)?.complete ?? noop;

export function PracticeProvider({ area, children }: { area: NavArea; children: ReactNode }) {
  const { data: me } = useMe();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [completed, setCompleted] = useState(0);
  const current = visibleNavItems(area, me).some(item => item.href === path);
  const exercise = exercises[path.replace(/^\/contabile\//, "/")];
  const available = current && exercise && (path !== "/" || can(me?.permissions, "calendar:read"));
  const value: Practice | null = available ? {
    open, exercise, completed,
    toggle: () => {
      setOpen(!open);
      setCompleted(0);
    },
    restart: () => setCompleted(0),
    complete: open ? step => setCompleted(prev => step === prev + 1 ? step : prev) : noop,
  } : null;
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function PracticeButton() {
  const p = useContext(Context);
  if (!p) return null;
  return <button aria-expanded={p.open} onClick={p.toggle} className="shrink-0 flex gap-1.5 items-center justify-center rounded-xl border border-transparent px-2.5 sm:px-4 h-10 bg-blush text-guide-ink hover:border-current font-bold text-sm">
    <Compass size={18}/>Guida
  </button>;
}

export function PracticePanel() {
  const p = useContext(Context);
  if (!p?.open) return null;
  const [title, first, second, feedback] = p.exercise;
  const done = p.completed === 2;
  return <section aria-label="Impara facendo" className="order-last col-span-full w-full rounded-2xl bg-blush text-guide-ink p-4 sm:px-5">
    <div className="flex items-center gap-3">
      <span className="text-sm font-bold">{done ? "2 su 2" : "Passaggio " + (p.completed + 1) + " di 2"}</span>
      <div className="flex gap-1 flex-1 max-w-24" aria-hidden="true">
        {[1, 2].map(n => <span key={n} className={n <= p.completed ? "flex-1 rounded-full h-1.5 bg-current" : "flex-1 rounded-full h-1.5 bg-white/70"}/>)}
      </div>
      <button onClick={p.toggle} aria-label="Chiudi guida" className="ml-auto size-11 grid place-items-center -my-3 -mr-2"><X size={21}/></button>
    </div>
    <div role="status" aria-atomic="true" className="mt-2">
      <h2 className="font-extrabold text-xl leading-tight flex items-center gap-2">{done ? <><CheckCircle2 size={21}/>Guida completata</> : title}</h2>
      <p className="text-base sm:text-lg font-semibold leading-snug mt-1 max-w-prose">{done ? feedback : p.completed ? second : first}</p>
    </div>
    {done && <div className="flex gap-5 mt-3 text-base font-bold">
      <button onClick={p.toggle} className="min-h-11 px-5 bg-white rounded-xl">Fine</button>
      <button onClick={p.restart} className="min-h-11 underline underline-offset-4">Riprova</button>
    </div>}
  </section>;
}
