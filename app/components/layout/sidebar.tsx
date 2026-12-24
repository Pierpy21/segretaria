"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ellipsis, LogOut, Plus, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useMe, roleLabel, initialsOf } from "@/app/hooks/use-me";
import type { SidebarBadges } from "@/app/types/api";
import { currentNavItem, visibleNavItems, navText, type NavArea } from "@/app/constants/navigation";
import { useTerms } from "@/app/hooks/use-terms";
import { fullNameOf } from "@/lib/person-name";
import { TodayMark, BrandWordmark } from "@/app/components/brand/brand-wordmark";
import { ProfileDialog } from "./profile-dialog";
import { can } from "@/lib/auth/permissions";

const groups = [
  { title: "Panoramica", paths: ["/", "/agenda", "/chat", "/attivita"] },
  { title: "Gestione", paths: ["/clienti", "/preventivi", "/magazzino"] },
  { title: "Studio", paths: ["/contabile", "/impostazioni"] },
];

interface SidebarProps {
  area: NavArea;
  badges: SidebarBadges | null;
  isOpen: boolean;
  onClose: () => void;
  onOpen: () => void;
}

export default function Sidebar({ area, isOpen, onClose, onOpen, badges }: SidebarProps) {
  const pathname = usePathname();
  const { data: me } = useMe();
  const terms = useTerms();
  const [profile, setProfile] = useState<HTMLElement | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const items = visibleNavItems(area, me);
  const activeHref = currentNavItem(area, pathname)?.href;
  const displayName = me && (fullNameOf(me.user) ?? me.user.email);
  const sections = area === "studio" ? groups : [{title: "Area contabile", paths: items.map(x => x.href)}];
  const direct = (area === "studio" ? ["/", "/agenda", "/chat", "/clienti"] : sections[0].paths.slice(0,3))
    .flatMap(path => items.filter(item => item.href === path));

  useEffect(() => {
    if (!isOpen) return;
    const desktop = window.matchMedia("(min-width: 64rem)");
    desktop.addEventListener("change", onClose);
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("keydown", escape); desktop.removeEventListener("change", onClose); };
  }, [isOpen, onClose]);

  async function signOut() {
    setSigningOut(true);
    try {
      await createSupabaseBrowserClient().auth.signOut();
    } finally {
      window.location.href = process.env.NEXT_PUBLIC_OFFLINE_PREVIEW === "1" ? "#/" : "/login";
    }
  }

  return <>
    {isOpen && <button aria-label="Chiudi pannello" onClick={onClose} className="fixed inset-0 z-40 bg-ink/35 backdrop-blur-xs lg:hidden" />}
    <aside className={`fixed inset-y-0 left-0 z-50 w-64 lg:w-[232px] xl:w-[254px] shrink-0 flex flex-col bg-sidebar border-r border-line lg:static lg:visible ${isOpen ? "shadow-xl" : "invisible"}`}>
      <div className="flex items-center justify-center pt-8 pb-7">
        <Link href={area === "studio" ? "/" : "/contabile"} onClick={onClose}><BrandWordmark /></Link>
        <button aria-label="Chiudi menu" className="lg:hidden absolute right-3 top-3 p-1" onClick={onClose}><X size={18}/></button>
      </div>
      <nav className="flex-1 overflow-y-auto px-4 pb-4" aria-label="Menu principale">
        {area === "studio" && can(me?.permissions,"calendar:write") &&
          <Link href="/agenda?nuovo=1" onClick={onClose} className="flex justify-center gap-1.5 items-center bg-accent hover:bg-accent-hover text-white rounded-xl h-12 text-[13px] xl:text-sm font-semibold">
            <Plus size={19}/> Nuovo appuntamento
          </Link>}
        {sections.map(({title, paths}) => {
          const links = paths.flatMap(path => items.filter(item => item.href === path));
          if (!links.length) return null;
          return <div key={title} className="mt-6">
            <p className="px-3 mb-2 text-[10px] uppercase tracking-[.14em] font-bold text-ink-muted">{title}</p>
            {links.map(({href, label, icon: Icon, badge}) => {
              const count = badge && badges ? badges[badge] : 0;
              const active = activeHref === href;
              return <Link key={href} href={href} onClick={onClose} aria-current={active ? "page" : undefined}
                className={`flex gap-3 items-center min-h-11 rounded-xl px-3 mb-0.5 text-[14px] ${active ? "text-pink bg-surface font-bold shadow-xs" : "text-ink hover:bg-ink/5 font-medium"}`}>
                {area === "studio" && href === "/" ? <TodayMark/> : <Icon size={19} strokeWidth={active ? 2.2 : 1.8} className="shrink-0"/>}
                <span className="flex-1">{navText(label, terms)}</span>
                {count > 0 && <span className={`text-[11px] text-center font-semibold rounded-full min-w-5 px-1.5 leading-5 ${badge === "chat" ? "bg-accent text-white" : "bg-ink/7 text-ink-muted"}`}>{count > 99 ? "99+" : count}</span>}
              </Link>;
            })}
          </div>;
        })}
      </nav>
      <div className="flex items-center p-4 gap-1 border-t border-line">
        <button onClick={e => setProfile(e.currentTarget)} className="min-w-0 flex flex-1 items-center gap-2.5 text-left p-1 rounded-xl hover:bg-ink/5" aria-label="Il tuo profilo">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink text-brand-ink text-sm font-bold">{initialsOf(displayName)}</span>
          <span className="min-w-0"><span className="block truncate text-[13px] font-semibold">{displayName}</span>
            <span className="block truncate text-xs text-ink-muted">{roleLabel(me)}</span></span>
        </button>
        <button onClick={signOut} aria-label="Esci" title="Esci" disabled={signingOut} className="p-2 text-ink-muted rounded-lg hover:bg-ink/5"><LogOut size={17}/></button>
      </div>
    </aside>
    {profile && me && <ProfileDialog opener={profile} me={me} onClose={() => setProfile(null)} />}
    <nav aria-label="Navigazione rapida" className="lg:hidden fixed inset-x-0 bottom-0 flex bg-surface border-t border-line z-30 pb-[env(safe-area-inset-bottom)]">
      {direct.map(({href,label,icon:Icon}) => <Link key={href} href={href} aria-current={activeHref === href ? "page" : undefined}
        className="flex flex-col items-center justify-center gap-1 flex-1 min-w-0 h-16 text-[10px] font-semibold text-ink-muted aria-[current=page]:text-accent">
        {href === "/" ? <TodayMark/> : <span className="relative">
          <Icon size={20}/>
          {href === "/chat" && !!badges?.chat && <span className="absolute -top-1.5 -right-3 min-w-4 rounded-full bg-pink px-1 text-[10px] leading-4 text-white ring-2 ring-surface">{badges.chat > 99 ? "99+" : badges.chat}</span>}
        </span>}<span className="truncate max-w-full">{href === "/" ? "Oggi" : navText(label,terms)}</span>
      </Link>)}
      <button onClick={onOpen} aria-expanded={isOpen} data-active={!direct.some(i => i.href === activeHref)} className="data-[active=true]:text-accent flex flex-col items-center justify-center gap-1 flex-1 text-[10px] font-semibold"><Ellipsis size={20}/>Altro</button>
    </nav>
  </>;
}
