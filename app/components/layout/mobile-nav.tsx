"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ellipsis } from "lucide-react";
import { useMe } from "@/app/hooks/use-me";
import { useTerms } from "@/app/hooks/use-terms";
import { TodayMark } from "@/app/components/brand/brand-wordmark";
import { currentNavItem, visibleNavItems, navText, type NavArea } from "@/app/constants/navigation";
import type { SidebarBadges } from "@/app/types/api";

interface MobileNavProps {
  area: NavArea;
  badges: SidebarBadges | null;
  isMenuOpen: boolean;
  onOpenMenu: () => void;
}

/** Barra rapida su mobile: le prime voci visibili di navigation.ts, il resto è nel menu. */
export default function MobileNav({ area, badges, isMenuOpen, onOpenMenu }: MobileNavProps) {
  const pathname = usePathname();
  const { data: me } = useMe();
  const terms = useTerms();
  // Su tablet c'è spazio per due voci in più
  const phoneCount = area === "studio" ? 4 : 3;
  const direct = visibleNavItems(area, me).slice(0, area === "studio" ? 6 : phoneCount);
  const activeHref = currentNavItem(area, pathname)?.href;

  return (
    <nav aria-label="Navigazione rapida" className="lg:hidden fixed inset-x-0 bottom-0 flex bg-surface border-t border-line z-30 pb-[env(safe-area-inset-bottom)]">
      {direct.map(({ href, label, icon: Icon, badge }, index) => (
        <Link key={href} href={href} aria-current={activeHref === href ? "page" : undefined}
          className={`${index < phoneCount ? "flex" : "hidden md:flex"} flex-col items-center justify-center gap-1 flex-1 min-w-0 h-16 text-[10px] font-semibold text-ink-muted aria-[current=page]:text-accent`}>
          {area === "studio" && href === "/" ? <TodayMark /> : (
            <span className="relative">
              <Icon size={20} />
              {badge === "chat" && !!badges?.chat && (
                <span className="absolute -top-1.5 -right-3 min-w-4 rounded-full bg-pink px-1 text-[10px] leading-4 text-white ring-2 ring-surface">
                  {badges.chat > 99 ? "99+" : badges.chat}
                </span>
              )}
            </span>
          )}
          <span className="truncate max-w-full">{navText(label, terms)}</span>
        </Link>
      ))}
      <button onClick={onOpenMenu} aria-expanded={isMenuOpen} data-active={!direct.slice(0, phoneCount).some(i => i.href === activeHref)}
        data-tablet-active={!direct.some(i => i.href === activeHref)}
        className="max-md:data-[active=true]:text-accent md:data-[tablet-active=true]:text-accent flex flex-col items-center justify-center gap-1 flex-1 text-[10px] font-semibold">
        <Ellipsis size={20} />Altro
      </button>
    </nav>
  );
}
