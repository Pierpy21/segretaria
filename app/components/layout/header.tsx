"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, ChevronRight, Menu, Search, UserRound } from "lucide-react";
import { useMe } from "@/app/hooks/use-me";
import { useApiData } from "@/app/hooks/use-api-data";
import { BrandWordmark } from "@/app/components/brand/brand-wordmark";
import { useTerms } from "@/app/hooks/use-terms";
import { navText, visibleNavItems, type NavArea } from "@/app/constants/navigation";
import type { ClientResponse, SidebarBadges } from "@/app/types/api";
import { Modal } from "@/app/components/ui/modal";

interface HeaderProps {
  onMenuClick: () => void;
  area: NavArea;
  title: string;
  subtitle: string;
  badges: SidebarBadges | null;
}

export default function Header({ onMenuClick, area, title, subtitle, badges }: HeaderProps) {
  const { data: me } = useMe();
  const terms = useTerms();
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [panel, setPanel] = useState<"search" | "alerts" | null>(null);
  const [query, setQuery] = useState("");
  const items = visibleNavItems(area, me);
  const clients = items.find(item => item.href.endsWith("/clienti"));
  const matches = (text: string) => text.toLowerCase().includes(query.trim().toLowerCase());
  const results = useApiData<ClientResponse[]>(panel === "search" && clients && query.trim() ? "/api/clients" : null);
  const alerts = items.filter(i => i.badge && badges?.[i.badge]);
  const links = panel === "alerts" ? alerts : items.filter(i => matches(navText(i.label,terms)));
  const records = (results.data ?? []).filter(c => matches(c.name) || matches(c.phone)).slice(0,6);
  const close = () => {setPanel(null); setQuery("");};
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpener(document.activeElement instanceof HTMLElement ? document.activeElement : null);
        setPanel("search");
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  return <header className="flex flex-wrap items-center gap-2 sm:gap-3">
    <button onClick={onMenuClick} className="lg:hidden p-1 -ml-1" aria-label="Apri menu"><Menu size={22}/></button>
    <Link href={area === "studio" ? "/" : "/contabile"} className="lg:hidden mr-auto ml-1"><BrandWordmark/></Link>
    <div className="min-w-0 max-lg:order-last max-lg:w-full lg:flex-1">
      <h1 className="font-bold text-[25px] sm:text-[30px] xl:text-[34px] tracking-[-.045em] leading-tight">{title}<span className="text-pink">.</span></h1>
      <p className="text-ink-muted mt-1 text-[11px] sm:text-sm font-medium">{subtitle}</p>
    </div>
    <button onClick={e => { setOpener(e.currentTarget); setPanel("search"); }} aria-label="Cerca" className="flex items-center gap-2 rounded-xl bg-surface border border-line hover:border-line-strong p-2.5 sm:px-4 text-ink-muted text-[13px] sm:w-56 xl:w-72">
      <Search size={18}/><span className="hidden sm:inline">Cerca…</span><kbd className="ml-auto hidden sm:block text-[11px] border border-line px-1.5 py-0.5 rounded-md font-sans">⌘ K</kbd>
    </button>
    <button onClick={e => { setOpener(e.currentTarget); setPanel("alerts"); }} aria-label="Notifiche" className="relative p-2.5 sm:p-3 bg-surface border border-line hover:border-line-strong rounded-xl">
      <Bell size={19}/>{!!alerts.length && <span className="absolute right-2 top-2 size-2.5 border-2 border-surface rounded-full bg-pink"/>}
    </button>
    {panel && <Modal title={panel === "search" ? "Cerca" : "Notifiche"} opener={opener} onClose={close}>
      {panel === "search" && <input data-autofocus value={query} onChange={e => setQuery(e.target.value)} className="w-full border border-line rounded-xl p-3 text-sm" placeholder={clients ? `Cerca sezioni o ${terms.clientPlural.toLowerCase()}` : "Cerca sezioni"}/>}
      <div className="divide-y divide-line text-sm">
        {records.map(c => <Link key={c.id} onClick={close} className="flex gap-3 items-center p-3 hover:bg-surface-muted" href={`${clients?.href}?id=${encodeURIComponent(c.id)}`}><UserRound size={17}/>{c.name}</Link>)}
        {links.map(({label,href,icon:Icon,badge}) => <Link key={href} onClick={close} className="flex gap-3 items-center p-3 hover:bg-surface-muted" href={href}><Icon size={17}/><span className="flex-1">{navText(label,terms)}</span>
          {panel === "alerts" && badge && <strong className="text-accent">{badges?.[badge]}</strong>}<ChevronRight size={16}/></Link>)}
        {!links.length && !records.length && <p className="p-3 text-ink-muted">{panel === "alerts" ? "Nessuna notifica" : results.loading ? "Ricerca…" : results.error || "Nessun risultato"}</p>}
      </div>
    </Modal>}
  </header>;
}
