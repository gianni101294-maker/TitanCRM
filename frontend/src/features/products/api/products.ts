import client from "@/api/client";

export type Currency = "PEN" | "USD";

export interface Product {
  id: number;
  sku: string | null;
  client_code: string | null;
  name: string;
  description: string | null;
  brand: string | null;
  category: string | null;
  unit: string;
  currency: Currency;
  /** Vacío si el usuario no puede ver costos. */
  cost: string | null;
  price: string;
  is_active: boolean;
  updated_at: string;
}

export type ProductSave = Omit<Product, "id" | "updated_at">;

export interface ProductQuery {
  search?: string;
  brand?: string;
  category?: string;
  active?: boolean;
  without_price?: boolean;
  offset?: number;
  limit?: number;
}

export const IMPORT_FIELDS = [
  "sku",
  "client_code",
  "name",
  "description",
  "brand",
  "category",
  "unit",
  "currency",
  "cost",
  "price",
  "quantity",
] as const;

export type ImportField = (typeof IMPORT_FIELDS)[number];
export type ImportMapping = Partial<Record<ImportField, number>>;

export interface SheetPreview {
  name: string;
  header_row: number;
  columns: string[];
  rows: string[][];
  mapping: ImportMapping;
  currency: Currency | null;
}

export interface ImportOptions {
  sheet: string;
  header_row: number;
  mapping: ImportMapping;
  currency: Currency;
  brand?: string | null;
  markup_percent?: string | null;
  dry_run?: boolean;
  customer_id?: number | null;
}

export interface ImportIssue {
  row: number;
  message: string;
}

export interface ImportResult {
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
  without_price: number;
  issues: ImportIssue[];
  dry_run: boolean;
}

export interface OrderLine {
  row: number;
  product_id: number | null;
  sku: string | null;
  name: string;
  unit: string;
  quantity: string;
  unit_price: string;
  unit_cost: string | null;
  cost_currency: Currency | null;
  currency: Currency;
  price_source: "excel" | "catalog" | "none";
}

export interface OrderResult {
  lines: OrderLine[];
  issues: ImportIssue[];
}

export async function getProducts(query: ProductQuery) {
  const { data } = await client.get<{ items: Product[]; total: number }>(
    "/products",
    { params: query },
  );
  return data;
}

export async function getProductFilters() {
  const { data } = await client.get<{ brands: string[]; categories: string[] }>(
    "/products/filters",
  );
  return data;
}

export async function saveProduct(product: ProductSave, id?: number) {
  const { data } = id
    ? await client.put<Product>(`/products/${id}`, product)
    : await client.post<Product>("/products", product);
  return data;
}

export async function deleteProduct(id: number) {
  await client.delete(`/products/${id}`);
}

async function upload<T>(path: string, file: File, options?: ImportOptions) {
  const form = new FormData();
  form.append("file", file);
  if (options) form.append("options", JSON.stringify(options));
  const { data } = await client.post<T>(path, form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export const previewImport = (file: File) =>
  upload<SheetPreview[]>("/products/import/preview", file);

export const importProducts = (file: File, options: ImportOptions) =>
  upload<ImportResult>("/products/import", file, options);

export const readOrder = (file: File, options: ImportOptions) =>
  upload<OrderResult>("/products/order-lines", file, options);
