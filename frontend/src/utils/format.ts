import axios from "axios";

const SYMBOLS: Record<string, string> = { PEN: "S/", USD: "US$" };

export function formatMoney(
  value: number | string,
  currency: string,
  maximumFractionDigits = 2,
) {
  const amount = Number(value).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits,
  });
  return `${SYMBOLS[currency] ?? currency} ${amount}`;
}

/** Las fechas llegan como «aaaa-mm-dd»; se leen en hora local. */
export function formatDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function todayISO() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const detail: unknown = error.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (error.response?.status === 422) {
      return "Hay datos incompletos o con un formato no válido.";
    }
  }
  return fallback;
}
