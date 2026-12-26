"use client";

import { usePractice } from "../layout/practice";

import { CheckCircle2, Clock3, FileText, Wallet } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import QuotesTable from "@/app/components/quotas-table";
import { Skeleton, ErrorState } from "@/app/components/ui/async-state";
import { quoteStatusMap } from "@/app/constants/quotes";
import { useApiData } from "@/app/hooks/use-api-data";
import { useTerms } from "@/app/hooks/use-terms";
import { formatEuro, parseAmount } from "@/app/lib/amount";
import type { Quote } from "@/app/types/quotes";

const sumOf = (list: Quote[]) => list.reduce((sum, q) => sum + (parseAmount(q.amount) ?? 0), 0);

/** Riepilogo economico per il contabile: KPI sui preventivi e ultimi preventivi. */
export default function AccountantSummaryPage() {
  const practice = usePractice();
  const router = useRouter();
  const [filter, setFilter] = useState("Totale");
  const quotesHook = useApiData<Quote[]>("/api/quotes");
  const terms = useTerms();
  const quotePlural = terms.quotePlural;

  if (quotesHook.loading) return <Skeleton className="h-72" />;
  if (quotesHook.error) return <ErrorState message="Impossibile caricare il riepilogo." onRetry={quotesHook.reload} />;

  const quotes = quotesHook.data ?? [];
  const approved = quotes.filter(q => q.status === "approved");
  const awaiting = quotes.filter(q => q.status === "quote_sent");
  const pendingAi = quotes.filter(q => q.status === "pending_ai");

  const groups = [
    { label: "Totale", items: quotes, Icon: Wallet },
    { label: "Accettati", items: approved, Icon: CheckCircle2 },
    { label: "In attesa", items: awaiting, Icon: Clock3 },
    { label: "Bozze AI", items: pendingAi, Icon: FileText },
  ];
  const selected = groups.find(g => g.label === filter) ?? groups[0];

  const statusMap = quoteStatusMap(terms);

  return (
    <div className="space-y-5">
      <div role="group" aria-label={quotePlural} className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-4">
        {groups.map(({label, items, Icon}) => <button key={label} data-finder={label} aria-pressed={filter === label}
          onClick={() => { setFilter(label); if (label === "Accettati") practice(1); if (label === "Totale") practice(2); }}
          className={`text-left border rounded-2xl p-4 ${filter === label ? "bg-cocoa text-brand-ink border-cocoa" : "bg-surface border-line hover:border-line-strong"}`}>
          <span className="flex items-center gap-1.5 font-semibold text-xs"><Icon size={16} className={filter === label ? "text-blush" : "text-pink"}/>{label} · {items.length}</span>
          <span className="block mt-2 text-xl font-bold tracking-tight">{formatEuro(sumOf(items))}</span>
        </button>)}
      </div>
      <QuotesTable key={filter} data={selected.items} statusMap={statusMap} onView={q => router.push(`/contabile/preventivi?id=${encodeURIComponent(q.id)}`)} />
    </div>
  );
}
