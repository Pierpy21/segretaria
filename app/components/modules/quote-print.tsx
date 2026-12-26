"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ArrowUpRight, Printer } from "lucide-react";
import { BTN_SECONDARY } from "@/app/components/modules/settings-shared";
import { ErrorState } from "@/app/components/ui/async-state";
import { Modal } from "@/app/components/ui/modal";
import { quoteStatusMap } from "@/app/constants/quotes";
import { useApiData } from "@/app/hooks/use-api-data";
import { useMe } from "@/app/hooks/use-me";
import { useTerms } from "@/app/hooks/use-terms";
import type { ClientResponse } from "@/app/types/api";
import type { Quote } from "@/app/types/quotes";

export function QuoteStatusBadge({ quote }: { quote: Quote }) {
  const status = quoteStatusMap(useTerms())[quote.status];
  return <span className="inline-block shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold" style={{ backgroundColor: status.bg, color: status.text }}>{status.label}</span>;
}

interface PrintProps {
  quote: Quote;
  client?: ClientResponse | null;
}

/** Foglio del preventivo. Le note interne (descrizione) non vengono mai stampate. */
function QuotePaper({ quote, client }: PrintProps) {
  const { data: me } = useMe();
  const terms = useTerms();
  // Dati anagrafici solo se la scheda è quella collegata al preventivo
  const person = client && client.id === quote.clientCode ? client : null;
  const details = ([
    ["Data di nascita", person?.dateOfBirth],
    ["Codice fiscale", person?.fiscalCode],
    ["Indirizzo", person?.address],
    ["Telefono", person?.phone],
    ["Email", person?.email],
  ] as const).filter(([, value]) => value?.trim());
  return <article className="bg-white text-black p-4 print:p-0 text-sm wrap-anywhere">
    <div className="flex flex-wrap justify-between gap-2 pb-3 border-b-2 border-pink"><strong>{me?.company?.name}</strong><span>{quote.date}</span></div>
    <div className="py-4">
      <small>{terms.clientSingular}</small>
      <h2 className="text-lg">{person?.name || quote.client}</h2>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 mt-3">{details.map(([label, value]) => <div key={label}><dt className="text-xs">{label}</dt><dd>{value}</dd></div>)}</dl>
    </div>
    <div className="flex flex-wrap items-baseline justify-between gap-2 py-3 border-y border-line-strong">
      <h3>{terms.quoteSingular}</h3>
      <span>{quote.id}</span>
      <strong>{quote.status === "pending_ai" ? "Bozza" : quoteStatusMap(terms)[quote.status].label}</strong>
    </div>
    <div className="flex flex-wrap justify-between gap-4 pt-4 break-inside-avoid">
      <div><small>Prestazione o servizio</small><p>{quote.type}</p></div>
      <div><small>Totale</small><strong className="block text-xl">{quote.amount}</strong></div>
    </div>
  </article>;
}

/** Pulsante di stampa; il foglio sta fuori dalla shell ed è visibile solo in stampa. */
export function QuotePrintButton({ quote, client }: PrintProps) {
  if (typeof document === "undefined") return null;
  return <>
    <button className={`${BTN_SECONDARY} inline-flex items-center gap-1.5 min-h-11`} onClick={() => window.print()}><Printer size={16}/> Stampa o PDF</button>
    {createPortal(<div data-print-sheet className="hidden print:block"><QuotePaper quote={quote} client={client}/></div>, document.body)}
  </>;
}

/** Preventivi collegati alla scheda cliente. `base` = prefisso dell'area ("" o "/contabile"). */
export function ClientQuotes({ client, base }: { client: ClientResponse; base: string }) {
  const terms = useTerms();
  const { data, loading, error, reload } = useApiData<Quote[]>("/api/quotes?anagrafica=1");
  const [preview, setPreview] = useState<{ id: string; opener: HTMLElement } | null>(null);
  const quotes = data?.filter(q => q.clientCode === client.id) ?? [];
  const selected = quotes.find(q => q.id === preview?.id);
  return <section className="bg-surface rounded-2xl border border-line px-4 pb-1 text-sm">
    <h3 className="flex items-center gap-2 min-h-14 text-sm font-bold">{terms.quotePlural}{data && <span className="text-xs font-medium text-ink-muted">{quotes.length}</span>}</h3>
    {loading ? <p role="status">Caricamento…</p>
      : error ? <ErrorState message={error} onRetry={reload}/>
      : quotes.length ? quotes.map(q => <div key={q.id} className="flex items-center gap-3 py-3 border-t border-line">
        <Link className="flex-1 min-w-0 wrap-anywhere hover:underline" href={`${base}/preventivi?id=${encodeURIComponent(q.id)}`}>
          <strong className="flex items-center gap-1">{q.type}<ArrowUpRight size={15} className="shrink-0 text-pink"/></strong>
          <span className="block text-xs text-ink-muted">{q.date} · {q.id}</span>
        </Link>
        <div className="text-right"><b className="block mb-1">{q.amount}</b><QuoteStatusBadge quote={q}/></div>
        <button aria-label={`Stampa preventivo ${q.id}`} title="Anteprima di stampa" className="shrink-0 size-11 grid place-items-center rounded-xl border border-line hover:bg-surface-muted"
          onClick={e => setPreview({ id: q.id, opener: e.currentTarget })}><Printer size={17}/></button>
      </div>)
      : <p className="pb-3 text-ink-muted">Nessun {terms.quoteSingular.toLowerCase()} associato a questa scheda.</p>}
    {selected && preview && <Modal title="Anteprima di stampa" opener={preview.opener} onClose={() => setPreview(null)}>
      <QuotePaper quote={selected} client={client}/>
      <div className="flex justify-end"><QuotePrintButton quote={selected} client={client}/></div>
    </Modal>}
  </section>;
}
