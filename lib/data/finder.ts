import "server-only";
import { and, asc, desc, eq, isNull, ne, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import type { CompanyTxContext, Tx } from "@/lib/db";
import {
  calendarEvents, clients, conversations, inventoryItems, messages, quotes, reminders, tasks,
} from "@/drizzle/schema";
import type { FinderHit } from "@/app/types/api";
import { finderHit, finderWords, normalizeText } from "@/app/lib/finder";
import { ALL_DAY_LABEL } from "@/app/lib/calendar-dates";
import { can } from "@/lib/auth/permissions";
import { getCalendarTimeZone } from "@/lib/calendar-sync/time";
import { dateInZone, formatEuro, formatItalianShort, timeInZone } from "./format";

const MAX_WORDS = 8;
const PER_SECTION = 8;
const DETAIL_MAX = 140;

// Stessa normalizzazione di normalizeText (minuscole, senza accenti) senza estensioni Postgres.
const ACCENTED = "àáâãäåèéêëìíîïòóôõöùúûüçñ";
const PLAIN = "aaaaaaeeeeiiiiooooouuuucn";

/** Tutte le parole presenti nell'insieme dei campi */
function contains(words: string[], ...fields: SQLWrapper[]): SQL | undefined {
  const text = sql`translate(lower(concat_ws(' ', ${sql.join(fields.map(field => sql`${field}`), sql`, `)})), ${ACCENTED}, ${PLAIN})`;
  return and(...words.map(word => sql`${text} like ${`%${word.replace(/[\\%_]/g, "\\$&")}%`}`));
}

/** Parte del testo attorno alla prima parola trovata */
function excerpt(text: string, words: string[]): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= DETAIL_MAX) return clean;
  const plain = normalizeText(clean);
  const found = words.map(word => plain.indexOf(word)).filter(index => index >= 0);
  const start = Math.max(0, (found.length ? Math.min(...found) : 0) - 20);
  return (start ? "…" : "") + clean.slice(start, start + DETAIL_MAX) + (start + DETAIL_MAX < clean.length ? "…" : "");
}

/** Cerca nelle sezioni consentite dai permessi effettivi dell'utente (moduli spenti esclusi). */
export async function findRecords(
  tx: Tx,
  { companyId, permissions }: Pick<CompanyTxContext, "companyId" | "permissions">,
  query: string,
): Promise<FinderHit[]> {
  const words = finderWords(query).slice(0, MAX_WORDS);
  if (!words.length) return [];
  const tz = getCalendarTimeZone();
  const hits: FinderHit[] = [];

  if (can(permissions, "clients:read")) {
    const rows = await tx
      .select({ code: clients.code, name: clients.name, phone: clients.phone })
      .from(clients)
      .where(and(
        eq(clients.companyId, companyId),
        contains(words, clients.name, clients.code, clients.phone, clients.email),
      ))
      .orderBy(asc(clients.name))
      .limit(PER_SECTION);
    hits.push(...rows.map(r => finderHit("/clienti", r.code, r.name, r.phone || r.code)));
  }

  if (can(permissions, "quotes:read")) {
    const fields = [quotes.client, quotes.quoteType, quotes.amount, quotes.quoteDate];
    const rows = await tx
      .select({
        id: quotes.id, client: quotes.client, type: quotes.quoteType, amount: quotes.amount, date: quotes.quoteDate,
      })
      .from(quotes)
      .where(and(
        eq(quotes.companyId, companyId),
        // La descrizione è un dato sensibile: senza permesso non deve nemmeno produrre risultati.
        contains(words, ...fields, ...(can(permissions, "sensitive:read") ? [quotes.description] : [])),
      ))
      .orderBy(desc(quotes.quoteDate))
      .limit(PER_SECTION);
    hits.push(...rows.map(r => finderHit(
      "/preventivi", r.id, r.client, [r.type, formatEuro(Number(r.amount)), formatItalianShort(r.date)].join(" · "),
    )));
  }

  if (can(permissions, "tasks:read")) {
    const rows = await tx
      .select({ id: tasks.id, title: tasks.title, description: tasks.description })
      .from(tasks)
      .where(and(
        eq(tasks.companyId, companyId),
        contains(words, tasks.title, tasks.description, sql`${tasks.customMetadata}->>'assignedTo'`),
      ))
      .orderBy(desc(tasks.updatedAt))
      .limit(PER_SECTION);
    hits.push(...rows.map(r => finderHit("/attivita", r.id, r.title, excerpt(r.description, words))));
  }

  if (can(permissions, "reminders:read")) {
    const rows = await tx
      .select({ id: reminders.id, text: reminders.text, remindAt: reminders.remindAt })
      .from(reminders)
      .where(and(
        eq(reminders.companyId, companyId),
        ne(reminders.status, "archived"),
        contains(words, reminders.text),
      ))
      .orderBy(asc(reminders.remindAt))
      .limit(PER_SECTION);
    hits.push(...rows.map(r => finderHit("/promemoria", r.id, r.text, `Promemoria · ${timeInZone(r.remindAt, tz)}`)));
  }

  if (can(permissions, "inventory:read")) {
    const rows = await tx
      .select({ id: inventoryItems.id, name: inventoryItems.name, sku: inventoryItems.sku })
      .from(inventoryItems)
      .where(and(
        eq(inventoryItems.companyId, companyId),
        isNull(inventoryItems.archivedAt),
        contains(words, inventoryItems.name, inventoryItems.sku, inventoryItems.note),
      ))
      .orderBy(asc(inventoryItems.name))
      .limit(PER_SECTION);
    hits.push(...rows.map(r => finderHit("/magazzino", r.id, r.name, r.sku)));
  }

  if (can(permissions, "chat:read")) {
    const chats = await tx
      .select({ id: conversations.id, name: conversations.name })
      .from(conversations)
      .where(and(eq(conversations.companyId, companyId), contains(words, conversations.name)))
      .orderBy(sql`${conversations.lastMessageAt} desc nulls last`)
      .limit(PER_SECTION);
    hits.push(...chats.map(r => finderHit("/chat", r.id, r.name, "Conversazione")));

    const texts = await tx
      .select({ id: messages.id, body: messages.body, conversationId: conversations.id, name: conversations.name })
      .from(messages)
      .innerJoin(conversations, and(
        eq(conversations.id, messages.conversationId),
        eq(conversations.companyId, messages.companyId),
      ))
      .where(and(
        eq(messages.companyId, companyId),
        ne(messages.senderType, "ai_draft"),
        contains(words, messages.body),
      ))
      .orderBy(desc(messages.sentAt))
      .limit(PER_SECTION);
    hits.push(...texts.map(r => finderHit(
      "/chat", r.conversationId, r.name, excerpt(r.body, words), { messageId: r.id },
    )));
  }

  if (can(permissions, "calendar:read")) {
    const rows = await tx
      .select({
        id: calendarEvents.id, title: calendarEvents.title, description: calendarEvents.description,
        startAt: calendarEvents.startAt, allDay: calendarEvents.allDay,
      })
      .from(calendarEvents)
      .where(and(
        eq(calendarEvents.companyId, companyId),
        contains(
          words, calendarEvents.title, calendarEvents.description,
          sql`to_char(${calendarEvents.startAt} at time zone ${tz}, 'YYYY-MM-DD HH24:MI')`,
        ),
      ))
      // Prima gli appuntamenti più vicini a oggi
      .orderBy(sql`abs(extract(epoch from (${calendarEvents.startAt} - now())))`)
      .limit(PER_SECTION);
    hits.push(...rows.map(r => {
      const day = dateInZone(r.startAt, tz);
      const time = r.allDay ? ALL_DAY_LABEL : timeInZone(r.startAt, tz);
      return finderHit(
        "/agenda", r.id, r.title,
        [formatItalianShort(day), time, excerpt(r.description, words)].filter(Boolean).join(" · "), { day },
      );
    }));
  }
  return hits;
}
