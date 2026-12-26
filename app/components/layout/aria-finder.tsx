"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, RotateCcw, Search } from "lucide-react";
import { AriaHead } from "./practice";
import { navText, visibleNavItems } from "@/app/constants/navigation";
import { useMe } from "@/app/hooks/use-me";
import { apiFetch } from "@/app/lib/api-client";
import { appointmentStates } from "@/app/lib/appointment-status";
import { finderWords, matchesWords, normalizeText } from "@/app/lib/finder";
import type { FinderHit } from "@/app/types/api";
import { can } from "@/lib/auth/permissions";

/** Parole da evidenziare all'arrivo: restano in memoria, non finiscono nell'URL. */
let pending: { nonce: string; words: string[] } | undefined;

/** Posizione [inizio, fine) della prima corrispondenza in text.trim(), accenti compresi */
function matchRange(text: string, words: string[]): [number, number] | undefined {
  if (!words.length) return;
  const plain = normalizeText(text);
  for (const word of [words.join(" "), ...words]) {
    const index = plain.indexOf(word);
    if (!word || index < 0) continue;
    let start = index;
    let end = index + word.length;
    const source = text.trim();
    // Testo in forma NFD: i segni combinanti sono caratteri in più rispetto a plain
    for (let i = 0; i <= end && i < source.length; i++) {
      if (!/[\u0300-\u036f]/.test(source[i])) continue;
      if (i <= start) start++;
      end++;
    }
    return [start, end];
  }
}

function Highlight({ text, words }: { text: string; words: string[] }) {
  const range = matchRange(text, words);
  if (!range) return text;
  const source = text.trim();
  return <>{source.slice(0, range[0])}<span className="rounded bg-blush/40">{source.slice(...range)}</span>{source.slice(range[1])}</>;
}

/** Evidenzia per un momento la parola trovata (o l'intero comando). Ritorna la pulizia. */
function spotlight(element: HTMLElement, words: string[]): () => void {
  const glow = ["outline-2", "outline-pink", "bg-pink/10", "rounded-lg"];
  const marks: HTMLElement[] = [];
  const anchor = element.matches(".truncate") && element.parentElement ? element.parentElement : element;
  if (!element.matches("button,input")) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let first: Text | undefined;
    let found: Text | undefined;
    let range: [number, number] | undefined;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node as Text;
      if (!text.data.trim()) continue;
      first ??= text;
      range = matchRange(text.data, words);
      if (range) { found = text; break; }
    }
    const text = found ?? first;
    if (text) {
      const selection = document.createRange();
      const offset = text.data.length - text.data.trimStart().length;
      selection.setStart(text, offset + (range?.[0] ?? 0));
      selection.setEnd(text, offset + (range?.[1] ?? text.data.trim().length));
      const box = element.getBoundingClientRect();
      const origin = anchor.getBoundingClientRect();
      for (const rect of Array.from(selection.getClientRects())) {
        if (!rect.width || rect.left >= box.right) continue;
        const mark = document.createElement("span");
        mark.className = "absolute pointer-events-none";
        mark.classList.add(...glow);
        mark.setAttribute("aria-hidden", "true");
        Object.assign(mark.style, {
          top: rect.top - origin.top - anchor.clientTop - 1 + "px",
          left: rect.left - origin.left - anchor.clientLeft - 4 + "px",
          width: Math.min(rect.right, box.right) - rect.left + 8 + "px",
          height: rect.height + 2 + "px",
        });
        marks.push(mark);
      }
    }
  }
  const target = marks.length ? anchor : element;
  const classes = marks.length ? ["relative"] : glow;
  const added = classes.filter(name => !target.classList.contains(name));
  target.classList.add(...added);
  target.append(...marks);
  return () => {
    target.classList.remove(...added);
    marks.forEach(mark => mark.remove());
  };
}

/** Dopo un risultato (?luce=elemento&ricerca=id) porta in vista ed evidenzia l'elemento, appena compare. */
export function useFinderTarget() {
  const params = useSearchParams();
  const path = usePathname();
  const target = params.get("luce");
  const nonce = params.get("ricerca");
  useEffect(() => {
    if (!target || !nonce) return;
    let clear: (() => void) | undefined;
    let clearTimer: number | undefined;

    function matches(element: HTMLElement): boolean {
      if (target === "heading") return element.matches("main header h1");
      return element.dataset.finder === target || element.id === target || (
        element.tagName === "BUTTON"
        && normalizeText(element.getAttribute("aria-label") || element.textContent || "") === normalizeText(target ?? "")
      );
    }
    function locate(): boolean {
      const candidates = document.querySelectorAll<HTMLElement>(
        "main h1, [data-finder], main button, main h2[id], main #promemoria",
      );
      for (const element of candidates) {
        if (!matches(element)) continue;
        const details = element.closest("details");
        if (details) details.open = true;
        if (!element.getClientRects().length) continue;
        const words = pending?.nonce === nonce ? pending.words : [];
        if (pending?.nonce === nonce) pending = undefined;
        element.scrollIntoView({
          block: "center",
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        });
        clear = spotlight(element, words);
        clearTimer = window.setTimeout(clear, 1800);
        return true;
      }
      return false;
    }

    const observer = new MutationObserver(() => { if (locate()) observer.disconnect(); });
    const frame = requestAnimationFrame(() => {
      if (!locate()) observer.observe(document.body, {
        childList: true, subtree: true, attributes: true, attributeFilter: ["class"],
      });
    });
    const giveUp = window.setTimeout(() => observer.disconnect(), 8000);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      clearTimeout(giveUp);
      clearTimeout(clearTimer);
      clear?.();
    };
  }, [target, nonce, path]);
}

/** Prima parola che limita la ricerca a una sezione: "clienti rossi" */
const SECTION_WORDS: Record<string, string> = {
  appuntamenti: "/agenda", appuntamento: "/agenda", agenda: "/agenda", promemoria: "/promemoria",
  chat: "/chat", messaggi: "/chat", messaggio: "/chat", clienti: "/clienti", pazienti: "/clienti",
  preventivi: "/preventivi", preventivo: "/preventivi", attivita: "/attivita", magazzino: "/magazzino",
};

interface AriaFinderProps {
  close: () => void;
  /** Assente se la pagina non ha una guida */
  restart?: () => void;
}

export function AriaFinder({ close, restart }: AriaFinderProps) {
  const { data: me } = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState<{ query: string; hits: FinderHit[]; error?: boolean }>();
  const [attempt, setAttempt] = useState(0);
  const text = query.trim();
  const words = finderWords(text);
  const section = words.length > 1 && Object.hasOwn(SECTION_WORDS, words[0]) ? SECTION_WORDS[words[0]] : undefined;
  const search = section ? words.slice(1).join(" ") : text;
  const active = words.length > 0;

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const hits = await apiFetch<FinderHit[]>("/api/finder", {
          method: "POST", body: JSON.stringify({ query: search }), signal: controller.signal,
        });
        if (!controller.signal.aborted) setAnswer({ query: text, hits });
      } catch {
        if (!controller.signal.aborted) setAnswer({ query: text, hits: [], error: true });
      }
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [text, search, active, attempt]);

  if (!me) return null;

  const studio = me.profile === "contabile" ? [] : visibleNavItems("studio", me);
  const accounting = me.profile === "staff" ? [] : visibleNavItems("contabile", me);
  const items = pathname.startsWith("/contabile") ? [...accounting, ...studio] : [...studio, ...accounting];
  const sections = new Map<string, { path: string; label: string }>();
  const results: FinderHit[] = [];

  for (const item of items) {
    if (item.area === "contabile" && item.href === "/") continue;
    const key = item.href.replace(/^\/contabile\//, "/");
    if (sections.has(key)) continue;
    const label = navText(item.label, me.terms);
    sections.set(key, { path: item.href, label });
    const synonyms = key === "/" ? "home dashboard" : key === "/agenda" ? "calendario appuntamenti" : "";
    if (matchesWords(words, label, key, navText(item.title, me.terms), synonyms)) {
      results.push({ label, detail: "Sezione", path: item.href, target: "heading" });
    }
  }

  function command(key: string, label: string, target = label, group = "", synonyms = "") {
    const item = sections.get(key);
    if (!item || !active || !matchesWords(words, label, synonyms, group, item.label)) return;
    results.push({
      label, target,
      detail: item.label + (group ? " · " + group : " · Comando"),
      path: item.path + (group ? "?gruppo=" + group : ""),
    });
  }
  for (const label of ["Giorno", "Settimana", "Mese", ...Object.values(appointmentStates).map(s => s.label)]) command("/agenda", label);
  if (can(me.permissions, "reminders:read")) command("/agenda", "Promemoria", "promemoria");
  for (const label of ["Tutte", "Non lette", "AI Attiva"]) command("/chat", label);
  for (const label of ["Tutte", "Solo AI", "Personale"]) command("/attivita", label);
  for (const [target, label] of Object.entries({
    all: "Tutti", pending_ai: "Bozze AI", quote_sent: "Inviati", approved: "Accettati", declined: "Rifiutati",
  })) command("/preventivi", label, target);
  command("/magazzino", "Solo sotto scorta", "below", "", "riordino");
  for (const label of ["Totale", "Accettati", "In attesa", "Bozze AI"]) command("/contabile", label);
  for (const [key, label, permission] of [
    ["/agenda", "Nuovo appuntamento", "calendar:write"],
    ["/attivita", "Nuova attività", "tasks:write"],
    ["/clienti", "Nuovo " + me.terms.clientSingular, "clients:write"],
    ["/preventivi", "Nuovo " + me.terms.quoteSingular, "quotes:write"],
    ["/magazzino", "Nuovo " + me.terms.itemSingular, "inventory:write"],
  ] as const) if (can(me.permissions, permission)) command(key, label, label, "", "crea aggiungi");

  const setting = (label: string, id: string, group = "Studio") => command("/impostazioni", label, "settings-" + id, group);
  setting("Settore", "sector");
  setting("Terminologia", "terms");
  setting("Moduli", "modules");
  setting("Tipi di appuntamento", "appointment-types", "Agenda");
  if (can(me.permissions, "members:manage")) {
    setting("Membri e inviti", "members", "Team");
    setting("Ruoli e permessi", "roles", "Team");
  }
  if (me.modules.inventory) {
    setting("Tipi di articolo", "inventory-types", "Magazzino");
    if (can(me.permissions, "inventory:write")) setting("Categorie", "inventory-categories", "Magazzino");
  }

  const ready = answer?.query === text;
  if (active && ready) for (const hit of answer.hits) {
    const key = "/" + hit.path.split(/[/?]/)[1];
    const isReminder = hit.target.startsWith("rem-");
    if (section && section !== (isReminder ? "/promemoria" : key)) continue;
    const item = sections.get(key);
    if (!item) continue;
    results.push({
      ...hit,
      path: item.path + hit.path.slice(key.length),
      detail: [item.label, hit.detail].filter(Boolean).join(" · "),
    });
  }
  const rank = (hit: FinderHit) => normalizeText(hit.label) === words.join(" ") ? 0 : matchesWords(words, hit.label) ? 1 : 2;
  if (active) results.sort((a, b) => rank(a) - rank(b));

  function open(hit: FinderHit) {
    close();
    const nonce = String(Date.now());
    pending = { nonce, words: finderWords(search) };
    window.setTimeout(() => { if (pending?.nonce === nonce) pending = undefined; }, 10_000);
    router.push(hit.path + (hit.path.includes("?") ? "&" : "?") + new URLSearchParams({ luce: hit.target, ricerca: nonce }));
  }

  return <div className="space-y-3">
    <div className="flex items-center gap-3">
      <AriaHead className="w-14" active/>
      <p className="text-sm font-semibold">Cosa vuoi trovare? Cerco in tutte le sezioni a cui hai accesso.</p>
    </div>
    <label className="flex gap-2 items-center rounded-xl border border-line p-3 focus-within:border-pink">
      <Search size={18} className="text-pink"/>
      <input autoFocus data-autofocus type="search" maxLength={120} value={query} onChange={e => setQuery(e.target.value)}
        onKeyDown={e => { if (e.key === "Enter" && active && results.length && !e.nativeEvent.isComposing) open(results[0]); }}
        aria-label="Cerca in SegretarIA" placeholder="Nome, messaggio, pulsante…"
        className="min-w-0 flex-1 outline-none text-base bg-transparent"/>
    </label>
    <div role="status" className="text-xs font-semibold text-ink-muted">
      {!active ? "Vai a una sezione"
        : !ready ? "Cerco…"
        : answer.error ? <button onClick={() => { setAnswer(undefined); setAttempt(n => n + 1); }}>Dati non disponibili. Riprova</button>
        : results.length ? results.length + (results.length === 1 ? " risultato" : " risultati")
        : "Non ho trovato nulla. Prova con un nome o una parola più breve."}
    </div>
    <div key={text} className="overflow-y-auto max-h-[42dvh] divide-y divide-line">
      {results.map(hit => <button key={hit.path + "#" + hit.target} type="button" onClick={() => open(hit)}
        className="w-full flex items-center text-left gap-2 px-3 py-2.5 rounded-xl hover:bg-surface-muted focus-visible:bg-surface-muted">
        <span className="min-w-0 flex-1">
          <strong className="block truncate text-sm"><Highlight text={hit.label} words={words}/></strong>
          <span className="block text-xs text-ink-muted truncate"><Highlight text={hit.detail} words={words}/></span>
        </span>
        <ArrowUpRight size={16} className="text-pink"/>
      </button>)}
    </div>
    {restart && <button className="flex items-center gap-2 text-xs font-semibold py-2" onClick={restart}>
      <RotateCcw size={15}/>Rifai la guida di questa sezione
    </button>}
  </div>;
}
