"use client";

import { usePractice } from "../layout/practice";

import { usePathname, useSearchParams } from "next/navigation";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft, Calendar, ChevronDown, ChevronRight, LoaderCircle, Plus, Search, Shield, SlidersHorizontal, X,
} from "lucide-react";
import { apiFetch } from "@/app/lib/api-client";
import { useApiData } from "@/app/hooks/use-api-data";
import { refreshBadges } from "@/app/hooks/use-sidebar-badges";
import { useMe } from "@/app/hooks/use-me";
import { useTerms } from "@/app/hooks/use-terms";
import { can } from "@/lib/auth/permissions";
import { Skeleton, SkeletonRows, ErrorState } from "@/app/components/ui/async-state";
import { SECTOR_OPTIONS } from "@/app/constants/sectors";
import ClientAttributesForm from "@/app/components/modules/client-attributes-form";
import { ClientQuotes } from "@/app/components/modules/quote-print";
import { BTN_PRIMARY, BTN_SMALL } from "@/app/components/modules/settings-shared";
import ClientAssetsSection from "@/app/components/modules/client-assets-section";
import type { ClientAttributes, ClientResponse, CreateClientInput, Sector } from "@/app/types/api";

interface ClientForm {
  name: string;
  /** "" = non indicato */
  gender: "" | "F" | "M";
  dateOfBirth: string; // YYYY-MM-DD dal input date, "" = non indicata
  phone: string;
  email: string;
  address: string;
  fiscalCode: string;
  clientType: Sector;
  attributes: ClientAttributes;
}

const EMPTY_FORM: ClientForm = {
  name: "",
  gender: "",
  dateOfBirth: "",
  phone: "",
  email: "",
  address: "",
  fiscalCode: "",
  clientType: "generico",
  attributes: {},
};

const ROW = "grid items-center gap-x-4 gap-y-1 px-4 xl:px-5 grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.1fr)_minmax(0,.8fr)_1.25rem] xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1.1fr)_minmax(0,.8fr)_minmax(0,.9fr)_1.25rem]";
const FOLD = "group bg-surface rounded-2xl border border-line px-4 text-sm";
const SUMMARY = "flex items-center gap-2.5 min-h-14 font-bold list-none [&::-webkit-details-marker]:hidden [&>svg:first-child]:text-pink [&>svg:last-child]:ml-auto group-open:[&>svg:last-child]:rotate-180";
const DATA = "grid sm:grid-cols-2 gap-4 [&_dt]:text-xs [&_dt]:text-ink-muted [&_dd]:font-semibold [&_a]:underline [&_a]:underline-offset-2";

const INPUT_CLASS =
  "w-full rounded-xl px-3 py-2 text-sm bg-surface border border-line-strong outline-none focus:border-accent focus:ring-1 focus:ring-accent";

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Operazione non riuscita. Riprova.";
}

/** "1995-06-14" → "14 giugno 1995" (formato usato nelle schede) */
function formatBirthDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
}

/** Campi obbligatori per il tipo Client; quelli clinici partono vuoti e si completano in seguito */
function buildNewClient(f: ClientForm): CreateClientInput {
  return {
    name: f.name.trim(),
    gender: f.gender || null,
    avatar: "",
    dateOfBirth: f.dateOfBirth ? formatBirthDate(f.dateOfBirth) : null,
    phone: f.phone.trim(),
    email: f.email.trim(),
    address: f.address.trim(),
    fiscalCode: f.fiscalCode.trim().toUpperCase(),
    clientType: f.clientType,
    attributes: f.attributes,
    recommendation: "",
    insurance: { provider: "Privato", policyNumber: "", type: "Nessuna", expiration: "" },
    previousVisit: { date: "", doctor: "", summary: "Nessuna visita precedente", details: "" },
    treatments: [],
  };
}

/** Foto del cliente oppure iniziali se la foto manca */
function ClientAvatar({ client, className }: { client: Pick<ClientResponse, "name" | "avatar" | "initials">; className: string }) {
  return (
    <span className={`relative rounded-full overflow-hidden flex-shrink-0 bg-surface-muted flex items-center justify-center ${className}`}>
      {client.avatar ? (
        <Image src={client.avatar} alt={client.name} fill unoptimized className="object-cover" sizes="48px" />
      ) : (
        <span className="text-[11px] font-bold text-ink-muted">{client.initials}</span>
      )}
    </span>
  );
}

interface ClientAttributesCardProps {
  client: ClientResponse;
  canWrite: boolean;
  canWriteSensitive: boolean;
  onSaved: (client: ClientResponse) => void;
}

/** Campi del settore: modificabili con clients:write (i sensibili con sensitive:write), in sola lettura per gli altri. */
function ClientAttributesCard({ client, canWrite, canWriteSensitive, onSaved }: ClientAttributesCardProps) {
  const [draft, setDraft] = useState<ClientAttributes | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function save() {
    if (!draft) return;
    setSaving(true);
    setSaveError(null);
    try {
      const updated = await apiFetch<ClientResponse>(`/api/clients/${encodeURIComponent(client.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ attributes: draft }),
      });
      onSaved(updated);
      setDraft(null);
    } catch (err) {
      setSaveError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="pb-4">
      <div className="flex justify-end">
        {canWrite && draft === null && (
          <button
            onClick={() => setDraft({ ...client.attributes })}
            className={`${BTN_SMALL} mb-2`}
          >
            Modifica
          </button>
        )}
      </div>

      <ClientAttributesForm
        clientType={client.clientType}
        values={draft ?? client.attributes}
        onChange={(key, value) => setDraft(d => ({ ...(d ?? client.attributes), [key]: value }))}
        readOnly={draft === null}
        canEditSensitive={canWriteSensitive}
      />

      {draft && (
        <div className="flex items-center justify-end gap-2 mt-3 pt-3 border-t border-line">
          <button
            type="button"
            onClick={() => {
              setDraft(null);
              setSaveError(null);
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-ink bg-surface-muted border border-line-strong hover:bg-line"
          >
            Annulla
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-accent-ink bg-accent hover:bg-accent-hover disabled:opacity-60"
          >
            {saving && <LoaderCircle size={12} className="animate-spin" />}
            Salva campi
          </button>
        </div>
      )}
      {saveError && <p role="alert" className="mt-2 text-xs font-semibold text-red-800">{saveError}</p>}
    </div>
  );
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function ClientsPage() {
  const practice = usePractice();
  const pathname = usePathname();
  const params = useSearchParams();
  const clientsHook = useApiData<ClientResponse[]>("/api/clients");
  const clients = clientsHook.data ?? [];
  const { data: me } = useMe();
  const terms = useTerms();
  // Le API omettono i dati sensibili senza sensitive:read: le sezioni sensibili restano nascoste
  const canWrite = can(me?.permissions, "clients:write");
  const canSensitive = can(me?.permissions, "sensitive:read");
  const canWriteSensitive = can(me?.permissions, "sensitive:write");
  const hasAssets = me?.modules.assets === true;

  const [selectedClientId, setSelectedClientId] = useState<string | null>(params.get("id"));
  const [viewMode, setViewMode] = useState<"detail" | "list">(params.get("id") ? "detail" : "list");
  const [searchQuery, setSearchQuery] = useState("");

  const [showNewModal, setShowNewModal] = useState(params.has("nuovo"));
  const emptyForm: ClientForm = { ...EMPTY_FORM, clientType: me?.company?.sector ?? EMPTY_FORM.clientType };
  const [form, setForm] = useState<ClientForm>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Dettaglio completo dal server; nel frattempo si usa la riga della lista
  const detailHook = useApiData<ClientResponse>(
    viewMode === "detail" && selectedClientId ? `/api/clients/${encodeURIComponent(selectedClientId)}` : null
  );
  const listItem = clients.find(c => c.id === selectedClientId) ?? null;
  const currentClient: ClientResponse | null =
    detailHook.data && detailHook.data.id === selectedClientId ? detailHook.data : listItem;

  const query = searchQuery.trim().toLowerCase();
  const filteredClients = clients.filter(
    c =>
      c.name.toLowerCase().includes(query) ||
      c.id.toLowerCase().includes(query) ||
      c.phone.includes(searchQuery.trim()) ||
      c.email.toLowerCase().includes(query) ||
      c.fiscalCode.toLowerCase().includes(query)
  );

  function openDetail(id: string) {
    document.querySelector("main")?.scrollTo({top: 0});
    setSelectedClientId(id);
    setViewMode("detail");
  }

  function openCreate() {
    setForm(emptyForm);
    setFormError(null);
    setShowNewModal(true);
  }

  function handleClientSaved(updated: ClientResponse) {
    clientsHook.mutate(list => (list ?? []).map(c => (c.id === updated.id ? updated : c)));
    detailHook.mutate(() => updated);
  }

  async function submitClient(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError("Inserisci nome e cognome.");
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      const created = await apiFetch<ClientResponse>("/api/clients", {
        method: "POST",
        body: JSON.stringify(buildNewClient(form)),
      });
      clientsHook.mutate(list => [...(list ?? []), created]);
      refreshBadges();
      setShowNewModal(false);
      openDetail(created.id);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const newClientModal = canWrite && showNewModal && (
    <div className="fixed inset-0 z-50 bg-sidebar/40 flex items-center justify-center p-4">
      <form role="dialog" aria-modal="true" aria-label={terms.clientSingular} onSubmit={submitClient} className="bg-surface rounded-2xl border border-line w-full max-w-md p-5 space-y-3.5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-2 border-b border-line">
          <p className="text-sm font-bold text-ink">Nuovo {terms.clientSingular}</p>
          <button type="button" onClick={() => setShowNewModal(false)} className="p-1 rounded-lg text-ink-muted hover:bg-surface-muted" aria-label="Chiudi">
            <X size={15} />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="c-name" className="block text-xs font-bold text-ink mb-1">Nome e cognome</label>
            <input
              id="c-name"
              value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="c-dob" className="block text-xs font-bold text-ink mb-1">Data di nascita</label>
            <input
              id="c-dob"
              type="date"
              value={form.dateOfBirth}
              onChange={e => setForm({ ...form, dateOfBirth: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="c-gender" className="block text-xs font-bold text-ink mb-1">Sesso</label>
            <select
              id="c-gender"
              value={form.gender}
              onChange={e => setForm({ ...form, gender: e.target.value as "" | "F" | "M" })}
              className={INPUT_CLASS}
            >
              <option value="">Non indicato</option>
              <option value="F">Femmina</option>
              <option value="M">Maschio</option>
            </select>
          </div>
          <div>
            <label htmlFor="c-phone" className="block text-xs font-bold text-ink mb-1">Telefono</label>
            <input
              id="c-phone"
              type="tel"
              value={form.phone}
              onChange={e => setForm({ ...form, phone: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="c-email" className="block text-xs font-bold text-ink mb-1">Email</label>
            <input
              id="c-email"
              type="email"
              value={form.email}
              onChange={e => setForm({ ...form, email: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="c-address" className="block text-xs font-bold text-ink mb-1">Indirizzo</label>
            <input
              id="c-address"
              value={form.address}
              onChange={e => setForm({ ...form, address: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="c-cf" className="block text-xs font-bold text-ink mb-1">Codice fiscale</label>
            <input
              id="c-cf"
              value={form.fiscalCode}
              onChange={e => setForm({ ...form, fiscalCode: e.target.value })}
              className={`${INPUT_CLASS} uppercase`}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="c-type" className="block text-xs font-bold text-ink mb-1">Tipo cliente</label>
            <select
              id="c-type"
              value={form.clientType}
              onChange={e => setForm({ ...form, clientType: e.target.value as Sector, attributes: {} })}
              className={INPUT_CLASS}
            >
              {SECTOR_OPTIONS.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <ClientAttributesForm
              clientType={form.clientType}
              values={form.attributes}
              onChange={(key, value) => setForm(f => ({ ...f, attributes: { ...f.attributes, [key]: value } }))}
              canEditSensitive={canWriteSensitive}
            />
          </div>
        </div>
        {formError && <p className="text-xs font-semibold text-red-800">{formError}</p>}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-line">
          <button
            type="button"
            onClick={() => setShowNewModal(false)}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-ink bg-surface-muted border border-line-strong hover:bg-line"
          >
            Annulla
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-accent-ink bg-accent hover:bg-accent-hover shadow-sm disabled:opacity-60"
          >
            {submitting && <LoaderCircle size={12} className="animate-spin" />}
            Salva {terms.clientSingular}
          </button>
        </div>
      </form>
    </div>
  );

  // ── Stato iniziale: caricamento / errore / elenco vuoto ──
  if (viewMode === "list" && clientsHook.loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16" />
        <div className="bg-surface rounded-2xl border border-line p-4">
          <SkeletonRows rows={5} className="h-12" />
        </div>
      </div>
    );
  }

  // Nell'area contabile i collegamenti restano nell'area e non si creano appuntamenti
  const base = pathname.startsWith("/contabile") ? "/contabile" : "";
  const treatments = currentClient?.treatments ?? [];
  const insurance = currentClient?.insurance;
  const hasInsurance = insurance && (insurance.policyNumber || insurance.provider || insurance.type);
  const singular = terms.clientSingular.toLowerCase();

  return (
    <div className="space-y-4 text-sm wrap-anywhere">
      {clientsHook.error && <ErrorState message={clientsHook.error} onRetry={clientsHook.reload} />}

      {viewMode === "list" ? (
        <section className="bg-surface rounded-2xl border border-line overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 p-4">
            <label className="flex items-center gap-2 w-full sm:w-80 min-h-11 px-3 rounded-xl bg-white border border-line-strong focus-within:border-pink">
              <Search size={17} className="shrink-0 text-pink" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                aria-label={`Cerca ${terms.clientPlural.toLowerCase()}`}
                onChange={e => {
                  const value = e.target.value;
                  setSearchQuery(value);
                  if (value.trim().length >= 2) practice(1);
                  if (!value) practice(2);
                }}
                placeholder="Nome, codice, telefono o email"
                className="flex-1 min-w-0 outline-none"
              />
            </label>
            <span aria-live="polite" className="mr-auto text-xs text-ink-muted">
              {filteredClients.length} {query ? `di ${clients.length}` : clients.length === 1 ? singular : terms.clientPlural.toLowerCase()}
            </span>
            {canWrite && (
              <button className={BTN_PRIMARY} onClick={openCreate}><Plus size={16} /> Nuovo {singular}</button>
            )}
          </div>

          {filteredClients.length ? <>
            <div className={`${ROW} max-md:hidden py-2.5 bg-surface-muted border-y border-line text-xs font-semibold`} aria-hidden="true">
              <span>{terms.clientSingular}</span><span>Contatti</span><span>Data di nascita</span><span className="max-xl:hidden">Convenzione</span>
            </div>
            <ul className="divide-y divide-line max-md:border-t border-line">
              {filteredClients.map(c => (
                <li key={c.id}>
                  <button className={`${ROW} w-full py-3.5 text-left hover:bg-pink/5`} onClick={() => openDetail(c.id)}>
                    <span className="flex items-center gap-3 min-w-0">
                      <ClientAvatar client={c} className="size-10 border border-line" />
                      <span className="min-w-0"><strong className="block">{c.name}</strong><small className="text-ink-muted">{c.id}</small></span>
                    </span>
                    <span className="max-md:row-start-2 max-md:pl-13 font-medium">{c.phone || "—"}<small className="block font-normal text-ink-muted">{c.email}</small></span>
                    <span className="max-md:hidden">{c.dateOfBirth || "—"}</span>
                    <span className="max-xl:hidden">{c.insurance?.provider || "—"}</span>
                    <ChevronRight className="max-md:col-start-2 max-md:row-start-1 text-pink" size={18} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </> : !clientsHook.error && (
            <div className="px-4 py-10 text-center border-t border-line">
              <p>{query ? "Nessun risultato per questa ricerca." : "Nessuna scheda in anagrafica."}</p>
              {query && <button className="mt-2 underline" onClick={() => { setSearchQuery(""); practice(2); }}>Cancella ricerca</button>}
            </div>
          )}
        </section>
      ) : <>
        <div className="flex flex-wrap items-center gap-2">
          <button className="flex items-center gap-1.5 min-h-11 px-2 rounded-xl text-xs font-semibold hover:bg-line" onClick={() => setViewMode("list")}><ArrowLeft size={16} /> Elenco</button>
          {clients.length > 0 && (
            <select className="min-w-0 max-sm:order-last max-sm:w-full max-w-full min-h-10 px-2 rounded-xl border border-line bg-surface text-xs" aria-label={`Cambia ${singular}`} value={selectedClientId ?? ""} onChange={e => openDetail(e.target.value)}>
              {clients.map(c => <option key={c.id} value={c.id}>{c.name} · {c.id}</option>)}
            </select>
          )}
          {can(me?.permissions, "calendar:write") && !base && (
            <Link className={`${BTN_PRIMARY} ml-auto`} href="/agenda?nuovo=1"><Plus size={15} /> Nuovo appuntamento</Link>
          )}
        </div>

        {currentClient ? (
          <div key={currentClient.id} className="grid md:grid-cols-[minmax(0,.86fr)_minmax(0,1.4fr)] gap-4 items-start">
            <section className="bg-surface rounded-2xl border border-line p-4 sm:p-5">
              <div className="flex items-center gap-3 pb-4 mb-4 border-b border-line">
                <ClientAvatar client={currentClient} className="size-14 border border-line" />
                <div><h2 data-finder="record" className="text-xl leading-tight">{currentClient.name}</h2><small className="text-ink-muted">{currentClient.id}</small></div>
              </div>
              <dl className={`${DATA} md:grid-cols-1`}>
                <div>
                  <dt>Data di nascita</dt>
                  <dd>{currentClient.dateOfBirth || "—"}{currentClient.age != null && ` · ${currentClient.age} anni`}</dd>
                </div>
                <div><dt>Codice fiscale</dt><dd>{currentClient.fiscalCode || "—"}</dd></div>
                <div>
                  <dt>Telefono</dt>
                  <dd>{currentClient.phone
                    ? <a href={`tel:${currentClient.phone.replace(/[^+0-9]/g, "")}`}>{currentClient.phone}</a> : "—"}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{currentClient.email ? <a href={`mailto:${currentClient.email}`}>{currentClient.email}</a> : "—"}</dd>
                </div>
                <div><dt>Indirizzo</dt><dd>{currentClient.address || "—"}</dd></div>
                {currentClient.gender && <div><dt>Sesso</dt><dd>{currentClient.gender}</dd></div>}
              </dl>
            </section>

            <div className="space-y-3 min-w-0">
              {can(me?.permissions, "quotes:read") && <ClientQuotes client={currentClient} base={base} />}

              {canSensitive && (
                <details className={FOLD} id="prestazioni">
                  <summary className={SUMMARY}><Calendar size={17} /> Storico prestazioni <span className="text-xs font-medium text-ink-muted">{treatments.length}</span><ChevronDown size={17} /></summary>
                  <div className="pb-4 space-y-3">
                    {currentClient.recommendation && <p className="p-3 rounded-xl bg-surface-muted">{currentClient.recommendation}</p>}
                    {currentClient.previousVisit?.details && (
                      <div className="p-3 rounded-xl bg-surface-muted">
                        <strong>Visita precedente</strong>
                        <small className="block text-ink-muted">{[currentClient.previousVisit.date, currentClient.previousVisit.doctor].filter(Boolean).join(" · ")}</small>
                        <p className="mt-2">{currentClient.previousVisit.details}</p>
                      </div>
                    )}
                    {treatments.length ? (
                      <ul className="divide-y divide-line">
                        {treatments.map(t => (
                          <li key={t.id} className="flex justify-between gap-3 py-3">
                            <div><strong>{t.treatment}</strong><small className="block text-ink-muted">{t.date} · {t.doctor}</small></div>
                            <div className="shrink-0 text-right"><b>{t.cost}</b><small className="block text-ink-muted">{t.status}</small></div>
                          </li>
                        ))}
                      </ul>
                    ) : <p>Nessuna prestazione registrata.</p>}
                  </div>
                </details>
              )}

              {hasInsurance && (
                <details className={FOLD}>
                  <summary className={SUMMARY}><Shield size={17} /> Convenzione e tessera <ChevronDown size={17} /></summary>
                  <dl className={`${DATA} pb-4`}>
                    <div><dt>Convenzione</dt><dd>{insurance.provider || "—"}</dd></div>
                    <div><dt>Tipo</dt><dd>{insurance.type || "—"}</dd></div>
                    {insurance.policyNumber && <div><dt>Tessera</dt><dd>{insurance.policyNumber}</dd></div>}
                    {insurance.expiration && <div><dt>Scadenza</dt><dd>{insurance.expiration}</dd></div>}
                  </dl>
                </details>
              )}

              <details className={FOLD}>
                <summary className={SUMMARY}><SlidersHorizontal size={17} /> Campi personalizzati <ChevronDown size={17} /></summary>
                <ClientAttributesCard
                  client={currentClient}
                  canWrite={canWrite}
                  canWriteSensitive={canWriteSensitive}
                  onSaved={handleClientSaved}
                />
              </details>

              {/* Modulo "assets" attivo; la sezione non si mostra se lo studio non ha campi per i beni */}
              {hasAssets && (
                <ClientAssetsSection clientId={currentClient.id} canWrite={canWrite} canWriteSensitive={canWriteSensitive} />
              )}
            </div>
          </div>
        ) : detailHook.error ? (
          <ErrorState message="Impossibile caricare la scheda." onRetry={detailHook.reload} />
        ) : (
          <Skeleton className="h-96" />
        )}
      </>}

      {newClientModal}
    </div>
  );
}
