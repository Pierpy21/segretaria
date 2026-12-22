import { createRoot } from "react-dom/client";
import { useEffect } from "react";
import { usePathname, useSearchParams } from "./navigation";
import AppShell from "@/app/components/layout/app-shell";
import Dashboard from "@/app/components/modules/dashboard-page";
import Calendar from "@/app/components/modules/calendar-page";
import Clients from "@/app/components/modules/clients-page";
import Messaging from "@/app/components/modules/messaging-page";
import Tasks from "@/app/components/modules/maintenance-page";
import Quotes from "@/app/components/modules/quotes-page";
import Inventory from "@/app/components/modules/inventory-page";
import Item from "@/app/components/modules/inventory-item-page";
import Accounting from "@/app/components/modules/accountant-summary-page";
import Settings from "@/app/components/modules/settings-page";

const pages: Record<string, React.ComponentType> = {
  "/": Dashboard, "/agenda": Calendar, "/clienti": Clients,
  "/chat": Messaging, "/attivita": Tasks, "/preventivi": Quotes,
  "/impostazioni": Settings, "/magazzino": Inventory, "/contabile": Accounting,
  "/contabile/clienti": Clients, "/contabile/preventivi": Quotes,
};
function Demo() {
  const path = usePathname();
  const params = useSearchParams();
  const Page = pages[path] ?? Dashboard;
  useEffect(() => {
    if (location.hash.endsWith("#promemoria")) document.getElementById("promemoria")?.scrollIntoView();
  },[params]);
  return <AppShell area={path.startsWith("/contabile") ? "contabile" : "studio"}>
    {path.startsWith("/magazzino/") ? <Item id={decodeURIComponent(path.split("/")[2])}/> : <Page/>}
  </AppShell>;
}
createRoot(document.getElementById("root")!).render(<Demo/>);
