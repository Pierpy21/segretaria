"use client";

import { useState } from "react";
import { Search, Eye, Pencil } from "lucide-react";
import { useTerms } from "@/app/hooks/use-terms";

// Interfaccia per il singolo elemento della tabella
interface QuoteItem {
  id: string;
  client: string;
  type: string;
  date: string;
  status: string;
  amount: string;
}

// Interfaccia per le Props del componente
interface QuotesTableProps {
  data: QuoteItem[];
  statusMap: Record<string, { label: string; bg: string; text: string }>;
  onView?: (item: QuoteItem) => void; // Funzione per il tasto "Preview"
  onEdit?: (item: QuoteItem) => void; // Funzione per il tasto "Edit"
}

export default function QuotesTable({ data, statusMap, onView, onEdit }: QuotesTableProps) {
  const terms = useTerms();
  const [query, setQuery] = useState("");
  const filtered = data.filter(q => [q.client, q.id, q.type].some(value => value.toLowerCase().includes(query.trim().toLowerCase())));
  return (
    <div className="bg-surface rounded-2xl overflow-hidden flex flex-col border border-line">
      {/* Header */}
      <div className="flex flex-wrap gap-3 items-center justify-between px-5 py-4 border-b border-line">
        <div>
          <h2 className="text-sm font-semibold text-ink">{terms.quotePlural}</h2>
          <p className="text-xs text-ink-muted">{filtered.length} di {data.length}</p>
        </div>
        <label className="flex items-center gap-2 text-sm rounded-xl border border-line bg-white px-3 py-2">
          <Search size={15}/>
          <input type="search" value={query} onChange={e => setQuery(e.target.value)}
            aria-label={`Cerca ${terms.quotePlural.toLowerCase()}`} placeholder="Nome, codice o prestazione" className="w-48 max-w-full text-xs outline-none"/>
        </label>
      </div>

      {/* Table Container */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-surface-muted">
              {[terms.clientSingular, "Prestazione", "Data", "Importo", "Stato", ""].map(h => (
                <th
                  key={h}
                  className="px-4 py-2.5 text-left font-bold text-ink-muted border-b border-line"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {filtered.map((q, idx) => {
              const s = statusMap[q.status] || { label: q.status, bg: "#f5efe2", text: "#4b2d20" };
              return (
                <tr
                  key={q.id}
                  className={`transition-colors hover:bg-surface-muted
                    ${idx < filtered.length - 1 ? "border-b border-line" : ""}`}
                >
                  <td className="px-4 py-3">
                    <div className="font-semibold text-ink">{q.client}</div>
                    <div className="text-[10px] mt-0.5 text-ink-muted">{q.id}</div>
                  </td>
                  <td className="px-4 py-3 text-ink">{q.type}</td>
                  <td className="px-4 py-3 text-ink-muted">{q.date}</td>
                  <td className="px-4 py-3 font-semibold text-ink">{q.amount}</td>
                  <td className="px-4 py-3">
                    <span
                      className="px-2 py-1 rounded-full text-[10px] font-bold whitespace-nowrap [background-color:var(--status-bg)] [color:var(--status-txt)]"
                      style={{
                        ["--status-bg" as string]: s.bg,
                        ["--status-txt" as string]: s.text
                      }}
                    >
                      {s.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {/* Pulsante di View (Occhio) */}
                      {onView && <button
                        onClick={() => onView?.(q)}
                        className="p-1.5 rounded-lg text-ink-muted hover:bg-line transition-colors"
                        title="Apri scheda"
                      >
                        <Eye size={12} />
                      </button>}

                      {/* Pulsante di Edit (Matita) */}
                      {onEdit && <button
                        onClick={() => onEdit?.(q)}
                        className="p-1.5 rounded-lg text-ink-muted hover:bg-line transition-colors"
                        title="Modifica"
                      >
                        <Pencil size={12} />
                      </button>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
