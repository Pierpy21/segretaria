"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { can } from "@/lib/auth/permissions";
import { Plus, Bell, ChevronRight, Menu, Search, UserRound } from "lucide-react";
import { useMe } from "@/app/hooks/use-me";
import { useApiData } from "@/app/hooks/use-api-data";
import { PracticeButton, PracticePanel } from "./practice";
import { TodayMark, BrandWordmark } from "@/app/components/brand/brand-wordmark";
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
  const [panel, setPanel] = useState<"search" | "alerts" | "create" | null>(null);
  const [query, setQuery] = useState("");
  const items = visibleNavItems(area, me);
  const pathname = usePathname();
  const params = useSearchParams();
  const actions = [
    { path: "/agenda", permission: "calendar:write", label: "Nuovo appuntamento" },
    { path: "/attivita", permission: "tasks:write", label: "Nuova attività" },
    { path: "/clienti", permission: "clients:write", label: `Nuovo ${terms.clientSingular.toLowerCase()}` },
    { path: "/preventivi", permission: "quotes:write", label: `Nuovo ${terms.quoteSingular.toLowerCase()}` },
    { path: "/magazzino", permission: "inventory:write", label: `Nuovo ${terms.itemSingular.toLowerCase()}` },
  ] as const;
  const shortcuts = actions.flatMap(action => {
    const item = items.find(i => i.href.endsWith(action.path));
    if (!item || !can(me?.permissions, action.permission)) return [];
    // La shell rimonta il modulo al cambio dei parametri anche riaprendo la stessa azione.
    const value = pathname === item.href && params.get("nuovo") === "1" ? "2" : "1";
    return [{ ...action, icon: item.icon, href: item.href + "?nuovo=" + value }];
  });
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
  const search = (
    <button onClick={e => { setOpener(e.currentTarget); setPanel("search"); }} aria-label="Cerca"
      className="flex items-center justify-center gap-2 rounded-xl bg-surface border border-line hover:border-line-strong size-10 lg:px-3 text-ink-muted text-[13px] lg:w-40 xl:w-60">
      <Search size={18}/><span className="hidden lg:inline">Cerca…</span>
      <kbd className="ml-auto hidden lg:block text-[11px] border border-line px-1.5 py-0.5 rounded-md font-sans">⌘ K</kbd>
    </button>
  );

  return <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-y-3 lg:flex lg:flex-wrap lg:gap-3">
    <div className="lg:hidden flex gap-1 sm:gap-2 items-center">
      <button onClick={onMenuClick} className="grid place-items-center size-10" aria-label="Apri menu"><Menu size={22}/></button>
      {search}
    </div>
    <Link href={area === "studio" ? "/" : "/contabile"} className="lg:hidden flex justify-center"><BrandWordmark/></Link>
    <div className="min-w-0 max-lg:order-3 max-lg:col-span-3 lg:flex-1 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <h1 className="font-bold text-[25px] sm:text-[30px] xl:text-[34px] tracking-[-.045em] leading-tight">{title}<span className="text-pink">.</span></h1>
        <p className={`text-ink-muted mt-1 text-xs sm:text-sm font-medium ${pathname !== "/" ? "max-lg:hidden" : ""}`}>{subtitle}</p>
      </div>
      <PracticeButton/>
    </div>
    <div className="flex items-center gap-1 sm:gap-2 justify-end">
      <div className="hidden lg:block">{search}</div>
      <button onClick={e => { setOpener(e.currentTarget); setPanel("alerts"); }} aria-label="Notifiche"
        className="relative grid place-items-center size-10 bg-surface border border-line hover:border-line-strong rounded-xl">
        <Bell size={19}/>{!!alerts.length && <span className="absolute right-2 top-2 size-2.5 border-2 border-surface rounded-full bg-pink"/>}
      </button>
      {!!shortcuts.length && <button aria-label="Crea" title="Crea" onClick={e => { setOpener(e.currentTarget); setPanel("create"); }}
        className="shrink-0 flex gap-1.5 items-center justify-center size-10 lg:w-auto lg:px-3 rounded-xl bg-accent text-white text-xs">
        <Plus size={19}/><span className="hidden lg:block">Crea</span>
      </button>}
    </div>
    <PracticePanel/>
    {panel && <Modal title={panel === "search" ? "Cerca" : panel === "create" ? "Crea" : "Notifiche"} opener={opener} onClose={close}>
      {panel === "search" && <input data-autofocus value={query} onChange={e => setQuery(e.target.value)} className="w-full border border-line rounded-xl p-3 text-sm" placeholder={clients ? `Cerca sezioni o ${terms.clientPlural.toLowerCase()}` : "Cerca sezioni"}/>}
      {panel === "create" ? <div className="divide-y divide-line">
        {shortcuts.map(({label,href,icon:Icon}) => <Link key={href} href={href} onClick={close}
          className="flex items-center gap-3 py-4 px-2 text-sm font-semibold rounded-lg hover:bg-surface-muted">
          <Icon className="text-pink" size={19}/>{label}<ChevronRight size={17} className="ml-auto"/>
        </Link>)}
      </div> : <div className="divide-y divide-line text-sm">
        {records.map(c => <Link key={c.id} onClick={close} className="flex gap-3 items-center p-3 hover:bg-surface-muted" href={`${clients?.href}?id=${encodeURIComponent(c.id)}`}><UserRound size={17}/>{c.name}</Link>)}
        {links.map(({label,href,icon:Icon,badge}) => <Link key={href} onClick={close} className="flex gap-3 items-center p-3 hover:bg-surface-muted" href={href}>{href === "/" && area === "studio" ? <TodayMark/> : <Icon size={17}/>}<span className="flex-1">{navText(label,terms)}</span>
          {panel === "alerts" && badge && <strong className="text-accent">{badges?.[badge]}</strong>}<ChevronRight size={16}/></Link>)}
        {!links.length && !records.length && <p className="p-3 text-ink-muted">{panel === "alerts" ? "Nessuna notifica" : results.loading ? "Ricerca…" : results.error || "Nessun risultato"}</p>}
      </div>}
    </Modal>}
  </header>;
}
