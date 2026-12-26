import type { NextRequest } from "next/server";
import { apiOk, handleApiError } from "@/lib/api";
import { getClient, updateClient } from "@/lib/data/clients";
import { can } from "@/lib/auth/permissions";
import { withPermission } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { parseClientCode, parseUpdateClientInput, readJsonObject } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** `?stampa=1`: solo anagrafica, senza dati sensibili (foglio del preventivo). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const code = parseClientCode((await params).id);
    const printing = request.nextUrl.searchParams.get("stampa") === "1";
    const client = await withPermission("clients:read", (tx, { companyId, permissions }) =>
      getClient(tx, companyId, code, !printing && can(permissions, "sensitive:read")),
    );
    if (!client) throw new NotFoundError("Cliente non trovato");
    return apiOk(client);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const code = parseClientCode((await params).id);
    const patch = parseUpdateClientInput(await readJsonObject(request));
    return apiOk(
      await withPermission("clients:write", (tx, { companyId, permissions }) =>
        updateClient(tx, companyId, code, patch, {
          read: can(permissions, "sensitive:read"),
          write: can(permissions, "sensitive:write"),
        }),
      ),
    );
  } catch (err) {
    return handleApiError(err);
  }
}
