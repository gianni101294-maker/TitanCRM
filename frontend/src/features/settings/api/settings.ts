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
}

export async function getCompanySettings() {
  return (await client.get<CompanySettings>("/settings/company")).data;
}

export async function saveCompanySettings(settings: CompanySettings) {
  return (await client.put<CompanySettings>("/settings/company", settings)).data;
}
