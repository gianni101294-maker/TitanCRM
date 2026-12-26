import type { Currency, OrderLine, Product } from "@/features/products/api/products";
import type { Quote } from "./api/quotes";

export interface Line {
  key: string;
  id: number | null;
  product_id: number | null;
  sku: string | null;
  name: string;
  unit: string;
  quantity: string;
  unit_price: string;
  unit_cost: string | null;
  /** Calculado por el servidor al guardar. */
  below_minimum: boolean;
}

let nextKey = 0;
const newKey = () => `n${(nextKey += 1)}`;

export const round = (value: number, digits = 2) =>
  Number(`${Math.round(Number(`${value}e${digits}`))}e-${digits}`) || 0;

/** Devuelve null si hace falta tipo de cambio y no lo hay. */
export function convertPrice(
  price: number,
  from: Currency,
  to: Currency,
  exchangeRate: number,
): number | null {
  if (from === to) return price;
  if (!(exchangeRate > 0)) return null;
  return round(from === "USD" ? price * exchangeRate : price / exchangeRate, 4);
}

export const linesFromQuote = (quote: Quote): Line[] =>
  quote.items.map((item) => ({
    ...item,
    key: `i${item.id}`,
    quantity: String(Number(item.quantity)),
    unit_price: String(Number(item.unit_price)),
  }));

export const emptyLine = (): Line => ({
  key: newKey(),
  id: null,
  product_id: null,
  sku: null,
  name: "",
  unit: "und",
  quantity: "1",
  unit_price: "",
  unit_cost: null,
  below_minimum: false,
});

export const lineFromProduct = (product: Product, price: number): Line => ({
  ...emptyLine(),
  product_id: product.id,
  sku: product.sku,
  name: product.name,
  unit: product.unit,
  unit_price: String(price),
});

export const lineFromOrder = (
  order: OrderLine,
  price: number,
  cost: number | null,
): Line => ({
  ...emptyLine(),
  product_id: order.product_id,
  sku: order.sku,
  name: order.name,
  unit: order.unit,
  quantity: String(Number(order.quantity)),
  unit_price: String(price),
  unit_cost: cost === null ? null : String(cost),
});

export const lineTotal = (line: Line) =>
  round(Number(line.quantity) * Number(line.unit_price));

export function calculateTotals(lines: Line[], discountPercent: number, taxPercent: number) {
  const subtotal = round(lines.reduce((sum, line) => sum + lineTotal(line), 0));
  const discount = round((subtotal * discountPercent) / 100);
  const tax = round(((subtotal - discount) * taxPercent) / 100);
  return { subtotal, discount, tax, total: round(subtotal - discount + tax) };
}
