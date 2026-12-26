"use client";

import { usePractice } from "../layout/practice";

import { useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useApiData } from "@/app/hooks/use-api-data";
import { useMe } from "@/app/hooks/use-me";
import { ErrorState, Skeleton } from "@/app/components/ui/async-state";
import { can } from "@/lib/auth/permissions";
import type { SettingsResponse } from "@/app/types/api";
import type { SettingsUpdater } from "@/app/components/modules/settings-shared";
import SectorCard from "@/app/components/modules/settings-sector-card";
import ModulesCard from "@/app/components/modules/settings-modules-card";
import TermsCard from "@/app/components/modules/settings-terms-card";
import AppointmentTypesCard from "@/app/components/modules/settings-appointment-types-card";
import RolesCard from "@/app/components/modules/settings-roles-card";
import MembersCard from "@/app/components/modules/settings-members-card";
import InventoryItemTypesCard from "@/app/components/modules/settings-inventory-types-card";
import InventoryCategoriesCard from "@/app/components/modules/settings-inventory-categories-card";

/** Impostazioni dello studio: settore, moduli, terminologia, tipi di appuntamento, magazzino, ruoli e membri. */
export default function SettingsPage() {
  const practice = usePractice();
  const params = useSearchParams();
  const [group, setGroup] = useState(params.get("gruppo") ?? "Studio");
  const { data: me, loading: meLoading } = useMe();
  const canManage = can(me?.permissions, "settings:manage");
  const canManageMembers = can(me?.permissions, "members:manage");
  const canWriteInventory = can(me?.permissions, "inventory:write");

  // Nessuna richiesta finché non si sa che l'utente può gestire lo studio
  const settingsHook = useApiData<SettingsResponse>(canManage ? "/api/settings" : null);
  const { data: settings, loading, error, reload, mutate } = settingsHook;

  const onChange: SettingsUpdater = useCallback(
    update => mutate(prev => (prev ? update(prev) : prev)),
    [mutate]
  );

  if (meLoading) return <Skeleton className="h-72" />;
  if (!canManage) {
    return <ErrorState message="Solo il titolare può modificare le impostazioni dello studio." />;
  }
  if (loading) return <Skeleton className="h-72" />;
  if (error || !settings) {
    return <ErrorState message="Impossibile caricare le impostazioni." onRetry={reload} />;
  }

  const groups = [
    { name: "Studio", content: <><SectorCard settings={settings} onChange={onChange} /><ModulesCard settings={settings} onChange={onChange} /><TermsCard settings={settings} onChange={onChange} /></> },
    { name: "Agenda", content: <AppointmentTypesCard settings={settings} onChange={onChange} /> },
    { name: "Team", content: canManageMembers && <><MembersCard /><RolesCard modules={settings.modules} /></> },
    { name: "Magazzino", content: settings.modules.inventory && <><InventoryItemTypesCard />{canWriteInventory && <InventoryCategoriesCard />}</> },
  ].filter(g => g.content);
  const active = groups.some(g => g.name === group) ? group : "Studio";
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2" role="group" aria-label="Gruppo di impostazioni">
        {groups.map(g => <button key={g.name} aria-pressed={active === g.name}
          className={`px-3 min-h-11 rounded-xl font-semibold text-xs sm:text-sm ${active === g.name ? "bg-accent text-white" : "bg-surface border border-line hover:border-line-strong"}`}
          onClick={() => { setGroup(g.name); if (g.name === "Agenda") practice(1); if (g.name === "Studio") practice(2); }}>{g.name}</button>)}
      </div>
      {groups.map(g => <div key={g.name} className={active === g.name ? "settings-group grid grid-cols-1 xl:grid-cols-2 gap-4 items-start" : "hidden"}>{g.content}</div>)}
    </div>
  );
}
