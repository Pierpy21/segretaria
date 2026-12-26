import { apiOk, handleApiError } from "@/lib/api";
import { findRecords } from "@/lib/data/finder";
import { withCompany } from "@/lib/db";
import { readJsonObject, reqString } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Ricerca di AriA. POST: il testo cercato può contenere nomi e non deve finire nell'URL e nei log. */
export async function POST(request: Request) {
  try {
    const query = reqString(await readJsonObject(request), "query", "Ricerca", 120);
    return apiOk(await withCompany((tx, ctx) => findRecords(tx, ctx, query)));
  } catch (err) {
    return handleApiError(err);
  }
}
