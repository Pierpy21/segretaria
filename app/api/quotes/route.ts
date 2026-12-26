import type { NextRequest } from "next/server";
import { apiOk, handleApiError } from "@/lib/api";
import { can } from "@/lib/auth/permissions";
import { createQuote, listQuotes, listQuotesWithClients } from "@/lib/data/quotes";
import { withPermission } from "@/lib/db";
import { parseQuoteInput, readJsonObject } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** `?anagrafica=1` aggiunge il codice della scheda cliente (solo con clients:read). */
export async function GET(request: NextRequest) {
  try {
    const withClients = request.nextUrl.searchParams.get("anagrafica") === "1";
    return apiOk(
      await withPermission("quotes:read", (tx, { companyId, permissions }) =>
        withClients && can(permissions, "clients:read")
          ? listQuotesWithClients(tx, companyId)
          : listQuotes(tx, companyId),
      ),
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const input = parseQuoteInput(await readJsonObject(request));
    return apiOk(await withPermission("quotes:write", (tx, { companyId }) => createQuote(tx, companyId, input)), 201);
  } catch (err) {
    return handleApiError(err);
  }
}
