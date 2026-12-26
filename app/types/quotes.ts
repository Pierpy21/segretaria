export type QuoteStatus = "pending_ai" | "quote_sent" | "approved" | "declined";

export interface Quote {
  id: string;
  client: string;
  type: string;
  date: string;
  status: QuoteStatus;
  amount: string;
  description: string;
  isAiGenerated: boolean;
  /** Bene del cliente collegato */
  assetId?: string | null;
  /** Codice della scheda cliente, se il collegamento è certo (GET /api/quotes?anagrafica=1) */
  clientCode?: string;
}

export interface StatusMeta {
  label: string;
  bg: string;
  text: string;
  icon: React.ElementType;
}
