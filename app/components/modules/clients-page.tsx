"use client";

import { usePractice, usePracticeOpen } from "../layout/practice";

import { useSearchParams } from "next/navigation";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Search,
  Calendar,
  Phone,
  MapPin,
  ChevronRight,
  Shield,
  ArrowLeft,
  Plus,
  UserCheck,
  CheckCircle2,
  Clock,
  Printer,
  LoaderCircle,
  X,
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
    <div className={`relative rounded-full overflow-hidden flex-shrink-0 bg-surface-muted flex items-center justify-center ${className}`}>
      {client.avatar ? (
        <Image src={client.avatar} alt={client.name} fill unoptimized className="object-cover" sizes="48px" />
      ) : (
        <span className="text-[11px] font-bold text-ink-muted">{client.initials}</span>
      )}
    </div>
  );
}

/** Badge per le sezioni con dati sensibili (etichetta dalla terminologia dello studio) */
function SensitiveTag({ label }: { label: string }) {
  return (
    <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
      {label}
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
    <div className="bg-surface rounded-2xl border border-line p-4 shadow-2xs">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h4 className="text-xs font-bold text-ink">Campi personalizzati</h4>
        {canWrite && draft === null && (
          <button
            onClick={() => setDraft({ ...client.attributes })}
            className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-white bg-accent hover:bg-accent-hover transition-colors"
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
  const guideOpen = usePracticeOpen();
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
      c.phone.includes(searchQuery.trim())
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

  return (
    <div className="space-y-4">
      {/* ── Top Bar / Header ── */}
      <div className="bg-surface rounded-2xl border border-line px-4 py-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap min-w-0 items-center gap-3">
          {viewMode === "detail" ? (
            <button
              onClick={() => setViewMode("list")}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-ink bg-surface-muted hover:bg-line hover:text-accent-text border border-line-strong transition-all shadow-xs cursor-pointer"
            >
              <ArrowLeft size={15} /> Torna all’elenco
            </button>
          ) : (
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-accent/15 text-accent-text flex items-center justify-center">
                <UserCheck size={18} />
              </div>
              <div>
                <h2 className="text-base font-bold text-ink">Elenco {terms.clientPlural}</h2>
                <p className="text-xs text-ink-muted">{clients.length} schede</p>
              </div>
            </div>
          )}

          {viewMode === "detail" && clients.length > 0 && (
            <div className="flex items-center min-w-0 gap-2 sm:pl-3 sm:border-l border-line">
              <span className="text-xs font-bold text-ink-muted">{terms.clientSingular}</span>
              <select
                aria-label={terms.clientSingular} value={selectedClientId ?? ""}
                onChange={e => openDetail(e.target.value)}
                className="min-w-0 text-xs font-bold text-ink bg-surface-muted border border-line-strong rounded-xl px-3 py-1.5 outline-none focus:border-accent cursor-pointer"
              >
                {clients.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.id})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* View mode toggle & Action buttons */}
        <div className="flex items-center gap-2">
          {canWrite && viewMode === "list" && (
            <button
              onClick={openCreate}
              className="flex min-h-11 items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-accent-ink bg-accent hover:bg-accent-hover shadow-sm transition-colors"
            >
              <Plus size={14} /> Nuovo {terms.clientSingular}
            </button>
          )}
        </div>
      </div>

      {clientsHook.error && <ErrorState message="Impossibile caricare i clienti." onRetry={clientsHook.reload} />}

      {/* ── LIST VIEW ── */}
      {viewMode === "list" && clients.length === 0 && !clientsHook.error && (
        <div className="bg-surface rounded-2xl border border-line p-10 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center mb-3">
            <UserCheck size={20} className="text-accent" />
          </div>
          <p className="text-sm font-semibold text-ink">Nessun {terms.clientSingular.toLowerCase()} registrato</p>
          <p className="text-xs text-ink-muted mt-1 mb-4">Aggiungi il primo {terms.clientSingular.toLowerCase()} per aprire la sua scheda.</p>
          {canWrite && (
            <button
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-accent-ink bg-accent hover:bg-accent-hover"
            >
              <Plus size={14} /> Aggiungi primo {terms.clientSingular.toLowerCase()}
            </button>
          )}
        </div>
      )}

      {viewMode === "list" && (clients.length > 0 || guideOpen) && (
        <div className="bg-surface rounded-2xl border border-line overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-line flex flex-wrap items-center justify-between gap-3 bg-surface-muted/50">
            <div className="flex items-center gap-2 min-w-0 w-full sm:max-w-sm bg-surface border border-line-strong rounded-xl px-3 py-2 text-xs shadow-2xs">
              <Search size={14} className="text-ink-muted" />
              <input
                type="search"
                value={searchQuery}
                aria-label={`Cerca ${terms.clientPlural.toLowerCase()}`}
                onChange={e => {
                  const value = e.target.value;
                  setSearchQuery(value);
                  const text = value.trim().toLowerCase();
                  if (text.length >= 2) practice(1);
                  if (!value) practice(2);
                }}
                placeholder="Nome, codice o telefono"
                className="min-w-0 bg-transparent outline-none flex-1 text-ink placeholder:text-ink-muted font-medium"
              />
            </div>
            <p className="text-xs font-medium text-ink-muted">
              {filteredClients.length} di {clients.length}
            </p>
          </div>

          {filteredClients.length === 0 && (
            <p className="px-5 py-8 text-center text-xs text-ink-muted">Nessun cliente corrisponde alla ricerca.</p>
          )}

          {/* Mobile Client Cards */}
          <div className="xl:hidden sm:grid sm:grid-cols-2 divide-y divide-line">
            {filteredClients.map(c => (
              <button
                key={c.id}
                onClick={() => openDetail(c.id)}
                className="w-full text-left p-4 hover:bg-ink/5 cursor-pointer transition-colors active:bg-ink/10"
              >
                <div className="flex items-center justify-between gap-3 mb-2">
                  <div className="flex items-center gap-3">
                    <ClientAvatar client={c} className="w-10 h-10 border border-line" />
                    <div>
                      <p className="font-bold text-ink text-sm leading-tight">{c.name}</p>
                      <p className="text-[11px] text-ink-muted">{[c.id, c.dateOfBirth].filter(Boolean).join(" · ")}</p>
                    </div>
                  </div>
                  <span className="shrink-0 whitespace-nowrap px-2.5 py-1 rounded-lg text-xs font-bold text-white bg-pink">
                    Apri →
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-ink-muted mt-2 pt-2 border-t border-line">
                  <span className="font-medium text-ink-muted">{c.phone}</span>
                  {canSensitive && c.recommendation && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 truncate max-w-[170px]">
                      {c.recommendation}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>

          {/* Desktop Table View */}
          <div className="hidden xl:block patient-table">
            <table className="w-full text-xs text-left">
              <thead className="bg-surface-muted border-b border-line text-ink font-bold">
                <tr>
                  <th className="px-5 py-3">{terms.clientSingular}</th>
                  <th className="px-5 py-3">ID Cartella</th>
                  <th className="px-5 py-3">Data di Nascita</th>
                  <th className="px-5 py-3">Contatti</th>
                  <th className="px-5 py-3">Convenzione / Tessera</th>
                  {canSensitive && <th className="px-5 py-3">{terms.sensitiveData}</th>}
                  <th className="px-5 py-3 text-right">Azione</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredClients.map(c => (
                  <tr
                    key={c.id}
                    onClick={() => openDetail(c.id)}
                    className="hover:bg-ink/5 cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <ClientAvatar client={c} className="w-9 h-9 border border-line" />
                        <div>
                          <button className="font-bold text-left text-ink text-sm hover:underline">{c.name}</button>
                          <p className="text-[11px] text-ink-muted">{c.fiscalCode}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-bold text-ink">{c.id}</td>
                    <td className="px-5 py-3.5 text-ink">
                      {c.dateOfBirth ? `${c.dateOfBirth}${c.age !== null ? ` (${c.age} anni)` : ""}` : "Non indicata"}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-ink">{c.phone}</p>
                      <p className="text-ink-muted text-[11px]">{c.email}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-accent/10 text-accent-text border border-accent-soft">
                        <Shield size={10} /> {c.insurance.provider}
                      </span>
                    </td>
                    {canSensitive && (
                      <td className="px-5 py-3.5">
                        <span className="inline-block px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 max-w-32 2xl:max-w-[190px] truncate">
                          {c.recommendation}
                        </span>
                      </td>
                    )}
                    <td className="px-5 py-3.5 text-right">
                      <button className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-accent hover:bg-accent-hover transition-colors">
                        Apri
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── DETAIL VIEW ── */}
      {viewMode === "detail" && !currentClient && (
        detailHook.error ? (
          <ErrorState message="Impossibile caricare la scheda del cliente." onRetry={detailHook.reload} />
        ) : (
          <Skeleton className="h-96" />
        )
      )}

      {viewMode === "detail" && currentClient && (
        <div className="patient-profile grid grid-cols-1 xl:grid-cols-[340px_minmax(0,1fr)] gap-4 items-start">
          {/* ══════════ LEFT COLUMN ══════════ */}
          <div className="flex flex-col gap-3.5 min-w-0">
            {canSensitive && (
            <div className="bg-surface rounded-2xl border border-line p-4 shadow-2xs hover:border-line-strong transition-all">
              <div className="flex items-start justify-between gap-3 mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-surface-muted flex items-center justify-center text-ink">
                    <Calendar size={13} />
                  </div>
                  <h4 className="text-xs font-bold text-ink">Nota visita precedente <SensitiveTag label={terms.sensitiveData} /></h4>
                </div>
              </div>
              <p className="text-xs font-normal text-ink-muted leading-relaxed mb-2.5">
                {currentClient.previousVisit?.details || "Nessuna nota della visita precedente."}
              </p>
              <button onClick={() => document.getElementById("prestazioni")?.focus()} className="text-xs font-bold text-accent-text hover:text-ink flex items-center gap-1 min-h-10">
                Vai allo storico <ChevronRight size={13} />
              </button>
            </div>

            )}

            {/* 2. Client Identity Card */}
            <div className="order-first bg-surface rounded-2xl border border-line p-4 shadow-2xs">
              {/* Header profile */}
              <div className="flex items-center gap-3 mb-3">
                <div className="relative">
                  <ClientAvatar client={currentClient} className="w-12 h-12 border-2 border-line" />
                  {currentClient.gender && (
                    <span className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-accent border-2 border-surface flex items-center justify-center text-[9px] font-bold text-accent-ink">
                      {currentClient.gender === "F" ? "♀" : "♂"}
                    </span>
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-ink leading-tight">{currentClient.name}</h3>
                  <p className="text-xs font-semibold text-ink-muted mt-0.5">{currentClient.id}</p>
                </div>
              </div>

              {/* Recommendation pill */}
              {currentClient.recommendation && (
                <div className="mb-4 bg-emerald-50/80 border border-emerald-200 rounded-xl px-3 py-2">
                  <p className="text-xs font-semibold text-emerald-800 leading-snug">
                    {currentClient.recommendation}
                  </p>
                </div>
              )}

              {/* Data fields */}
              <div className="space-y-3 pt-1 border-t border-line">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-ink-muted text-[11px] font-semibold mb-1">
                      <Calendar size={12} className="text-amber-600" />
                      <span>Data di nascita</span>
                    </div>
                    <p className="text-xs font-bold text-ink">{currentClient.dateOfBirth ?? "Non indicata"}</p>
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-ink-muted text-[11px] font-semibold mb-1">
                      <Phone size={12} className="text-emerald-600" />
                      <span>Telefono</span>
                    </div>
                    {currentClient.phone ? <a className="text-xs font-bold underline underline-offset-2" href={`tel:${currentClient.phone.replace(/[^+0-9]/g, "")}`}>{currentClient.phone}</a> : "—"}
                  </div>
                </div>

                <div>
                  <div className="flex items-center gap-1.5 text-ink-muted text-[11px] font-semibold mb-1">
                    <MapPin size={12} className="text-accent-text" />
                    <span>Indirizzo</span>
                  </div>
                  <p className="text-xs font-bold text-ink leading-snug">{currentClient.address}</p>
                </div>
              </div>
            </div>

            {/* 3. Campi del settore (attributi dinamici) */}
            <ClientAttributesCard
              key={currentClient.id}
              client={currentClient}
              canWrite={canWrite}
              canWriteSensitive={canWriteSensitive}
              onSaved={handleClientSaved}
            />

            {/* 3b. Beni del cliente (modulo "assets" attivo; la sezione non si mostra se lo studio non ha campi per i beni) */}
            {hasAssets && (
              <ClientAssetsSection
                key={currentClient.id}
                clientId={currentClient.id}
                canWrite={canWrite}
                canWriteSensitive={canWriteSensitive}
              />
            )}

            <details className="bg-surface rounded-2xl border border-line p-4 shadow-2xs overflow-hidden">
              <summary className="text-sm font-bold">Convenzione e tessera</summary>
              {/* Virtual credit-card style layout */}
              <div className="rounded-xl mt-3 p-3.5 bg-gradient-to-br from-surface-muted via-accent-soft/20 to-accent/10 border border-line mb-3 relative">
                <div className="flex items-center justify-between mb-3">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-surface text-ink border border-line-strong">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                    {currentClient.insurance.type}
                  </span>
                  <span className="text-[11px] font-bold text-ink-muted">{currentClient.insurance.provider}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <ClientAvatar client={currentClient} className="w-8 h-8 border border-line-strong" />
                  <div>
                    <p className="text-xs font-bold text-ink leading-none">{currentClient.name}</p>
                    <p className="text-[10px] font-semibold tracking-wider text-ink-muted mt-1">
                      {currentClient.insurance.policyNumber}
                    </p>
                  </div>
                </div>
              </div>

            </details>
          </div>

          {/* ══════════ RIGHT COLUMN ══════════ */}
          {canSensitive && (
          <div className="space-y-4 min-w-0">

            {/* Storico Prestazioni Cliniche & Prossimi Trattamenti */}
            <div id="prestazioni" tabIndex={-1} className="bg-surface rounded-2xl border border-line p-4 shadow-2xs">
              <div className="flex flex-wrap gap-3 items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-ink">
                    Prestazioni & {terms.quotePlural} <SensitiveTag label={terms.sensitiveData} />
                  </h3>
                  <p className="text-xs text-ink-muted">Storico delle prestazioni eseguite e degli appuntamenti programmati</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={() => window.print()} className="flex items-center gap-1 px-3 min-h-11 rounded-xl text-xs font-bold text-ink bg-surface-muted border border-line-strong hover:bg-line">
                    <Printer size={15} /> Stampa scheda
                  </button>
                  {can(me?.permissions,"calendar:write") && <Link href="/agenda?nuovo=1" className="flex items-center gap-1 px-3 min-h-11 rounded-xl text-xs font-bold text-white bg-accent">
                    <Plus size={15} /> Nuovo appuntamento
                  </Link>}
                </div>
              </div>

              {(currentClient.treatments ?? []).length === 0 ? (
                <p className="py-6 text-center text-xs text-ink-muted">Nessuna prestazione registrata.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="history-table w-full text-xs text-left">
                    <thead className="bg-surface-muted border-y border-line text-ink font-bold">
                      <tr>
                        <th className="px-4 py-2.5">Data</th>
                        <th className="px-4 py-2.5">Prestazione</th>
                        <th className="px-4 py-2.5">Operatore</th>
                        <th className="px-4 py-2.5">Importo</th>
                        <th className="px-4 py-2.5">Stato</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {(currentClient.treatments ?? []).map(t => (
                        <tr key={t.id} className="hover:bg-surface-muted/70 transition-colors">
                          <td className="px-4 py-3 font-semibold text-ink">{t.date}</td>
                          <td className="px-4 py-3 font-bold text-ink">{t.treatment}</td>
                          <td className="px-4 py-3 text-ink-muted">{t.doctor}</td>
                          <td className="px-4 py-3 font-bold text-ink">{t.cost}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border
                                ${
                                  t.status === "Completato"
                                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                    : t.status === "In corso"
                                    ? "bg-accent/10 text-accent-text border-accent-soft"
                                    : "bg-amber-50 text-amber-800 border-amber-200"
                                }`}
                            >
                              {t.status === "Completato" ? (
                                <CheckCircle2 size={10} />
                              ) : (
                                <Clock size={10} />
                              )}
                              {t.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
          )}
        </div>
      )}

      {newClientModal}
    </div>
  );
}
