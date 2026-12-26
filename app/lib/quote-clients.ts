const key = (name: string) => name.trim().replace(/\s+/g, " ").normalize("NFC").toLocaleLowerCase("it");

interface ClientRef { id: string; code: string; name: string }

/**
 * Codice della scheda a cui appartiene un preventivo. Il preventivo conserva il nome digitato:
 * senza client_id si collega solo se il nome è di un unico cliente; con client_id il nome deve
 * coincidere ancora. Nel dubbio nessun collegamento, per non stampare i dati di un'altra persona.
 */
export function clientCodeResolver(clients: ClientRef[]) {
  const byId = new Map<string, ClientRef>();
  const byName = new Map<string, string | undefined>();
  for (const client of clients) {
    byId.set(client.id, client);
    const name = key(client.name);
    if (name) byName.set(name, byName.has(name) ? undefined : client.code);
  }
  return (quote: { client: string; clientId?: string | null }): string | undefined => {
    const name = key(quote.client);
    if (!quote.clientId) return byName.get(name);
    const client = byId.get(quote.clientId);
    return client && key(client.name) === name ? client.code : undefined;
  };
}
