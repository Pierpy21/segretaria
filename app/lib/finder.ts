// Ricerca di AriA: testo e parole condivisi da UI, API e anteprima. Nessuna dipendenza server.
import type { FinderHit } from "@/app/types/api";

export type FinderSection =
  | "/agenda" | "/clienti" | "/preventivi" | "/attivita" | "/promemoria" | "/magazzino" | "/chat";

/** Minuscole, senza accenti né spazi ai lati */
export function normalizeText(value: string): string {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

/** Parole utili della domanda: "AriA, dove si trova la chat?" → ["chat"] */
export function finderWords(query: string): string[] {
  return normalizeText(query)
    .replace(/^(?:aria[, ]+)?(?:(?:mi )?(?:cerca(?:mi)?|trova(?:mi)?|mostra(?:mi)?|dove (?:si trova|e)))\s+/, "")
    .replace(/[?]+$/, "")
    .split(/\s+/)
    .filter(word => word && !/^(?:il|lo|la|le|gli|di|del|della|per|un|una|in|su|pulsante|bottone)$/.test(word));
}

/** Tutte le parole compaiono in almeno uno dei testi */
export function matchesWords(words: string[], ...texts: string[]): boolean {
  const text = normalizeText(texts.join(" "));
  return words.every(word => text.includes(word));
}

/** Risultato con il percorso della pagina e l'elemento (data-finder) da mettere in evidenza */
export function finderHit(
  section: FinderSection,
  id: string,
  label: string,
  detail: string,
  options: { day?: string; messageId?: string } = {},
): FinderHit {
  const target = options.messageId
    ? `msg-${options.messageId}`
    : section === "/promemoria" ? `rem-${id}` : section === "/attivita" ? "task" : "record";
  const params = new URLSearchParams({ id });
  if (options.day) params.set("giorno", options.day);
  const path = section === "/promemoria"
    ? "/agenda"
    : section === "/magazzino" ? `${section}/${encodeURIComponent(id)}` : `${section}?${params}`;
  return { label, detail, path, target };
}
