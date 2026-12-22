import { readFile } from "node:fs/promises";
import path from "node:path";

// Anteprima autonoma solo in sviluppo. Generare con npm run anteprima.
export async function GET() {
  if (process.env.NODE_ENV !== "development") return new Response(null, {status:404});
  try {
    const html = await readFile(path.join(process.cwd(),"out","SegretarIA.html"));
    return new Response(html, {headers: {
      "Content-Type":"text/html; charset=utf-8",
      "Cache-Control":"no-store",
      "X-Robots-Tag":"noindex",
    }});
  } catch {
    return new Response("Genera l’anteprima con npm run anteprima.",{status:404});
  }
}
