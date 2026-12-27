import client from "@/api/client";
import type { Currency } from "@/features/products/api/products";

export interface CompanySettings {
  company_name: string;
  tax_id: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  currency: Currency;
  exchange_rate: string | null;
  tax_percent: string;
  validity_days: number;
  terms: string | null;
  /** Vacío si el usuario no puede ver costos. */
  min_markup_percent: string | null;
  default_markup_percent: string | null;
}

export async function getCompanySettings() {
  return (await client.get<CompanySettings>("/settings/company")).data;
}

export async function saveCompanySettings(settings: CompanySettings) {
  return (await client.put<CompanySettings>("/settings/company", settings)).data;
}

export interface CategoryMarkup {
  category: string;
  markup_percent: string;
}

export async function getCategoryMarkups() {
  return (await client.get<CategoryMarkup[]>("/settings/markups")).data;
}

export async function saveCategoryMarkups(rules: CategoryMarkup[]) {
  return (await client.put<CategoryMarkup[]>("/settings/markups", rules)).data;
}

/** Devuelve null si no se subió un logo propio. */
export async function getLogo() {
  const { data, status } = await client.get<Blob>("/settings/logo", { responseType: "blob" });
  return status === 204 ? null : data;
}

export async function uploadLogo(file: File) {
  const form = new FormData();
  form.append("file", file);
  await client.put("/settings/logo", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
}

export async function deleteLogo() {
  await client.delete("/settings/logo");
}
