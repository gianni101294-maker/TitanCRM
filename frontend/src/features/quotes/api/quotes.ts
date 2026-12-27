import client from "@/api/client";
import type { Currency } from "@/features/products/api/products";

export type QuoteStatus = "draft" | "sent" | "accepted" | "rejected";

export const QUOTE_STATUS: Record<
  QuoteStatus,
  { label: string; color: "default" | "info" | "success" | "error" }
> = {
  draft: { label: "Borrador", color: "default" },
  sent: { label: "Enviada", color: "info" },
  accepted: { label: "Aceptada", color: "success" },
  rejected: { label: "Rechazada", color: "error" },
};

export interface QuoteSummary {
  id: number;
  number: string;
  title: string;
  status: QuoteStatus;
  customer_id: number;
  customer_name: string;
  opportunity_id: number | null;
  currency: Currency;
  issue_date: string;
  valid_until: string;
  created_by_name: string | null;
  subtotal: string;
  discount: string;
  tax: string;
  total: string;
}

export interface QuoteItem {
  id: number;
  product_id: number | null;
  sku: string | null;
  name: string;
  unit: string;
  quantity: string;
  unit_price: string;
  line_total: string;
  below_minimum: boolean;
  unit_cost: string | null;
}

export interface Quote extends QuoteSummary {
  contact_name: string;
  exchange_rate: string | null;
  validity_days: number;
  discount_percent: string;
  tax_percent: string;
  terms: string | null;
  items: QuoteItem[];
  margin: string | null;
  margin_percent: string | null;
  items_without_cost: number | null;
}

export interface QuoteSave {
  title: string;
  customer_id: number;
  opportunity_id: number | null;
  currency: Currency;
  exchange_rate: string | null;
  issue_date: string;
  validity_days: number;
  discount_percent: string;
  tax_percent: string;
  terms: string | null;
  items: {
    id: number | null;
    product_id: number | null;
    sku: string | null;
    name: string;
    unit: string;
    quantity: string;
    unit_price: string;
    unit_cost: string | null;
  }[];
}

export async function getQuotes() {
  return (await client.get<QuoteSummary[]>("/quotes")).data;
}

export async function getQuote(id: number) {
  return (await client.get<Quote>(`/quotes/${id}`)).data;
}

export async function saveQuote(quote: QuoteSave, id?: number) {
  const { data } = id
    ? await client.put<Quote>(`/quotes/${id}`, quote)
    : await client.post<Quote>("/quotes", quote);
  return data;
}

export async function setQuoteStatus(id: number, status: QuoteStatus) {
  return (await client.patch<Quote>(`/quotes/${id}/status`, { status })).data;
}

/** Precio de venta de un material con la ganancia que corresponde al cliente. */
export async function getPrice(productId: number, customerId: number | null) {
  const { data } = await client.post<{ price: string; currency: Currency }>("/quotes/price", {
    product_id: productId,
    customer_id: customerId,
  });
  return data;
}

export async function deleteQuote(id: number) {
  await client.delete(`/quotes/${id}`);
}
