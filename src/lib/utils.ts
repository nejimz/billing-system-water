import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function localeForCurrency(currency: string) {
  switch (currency.toUpperCase()) {
    case "PHP":
      return "en-PH";
    case "EUR":
      return "en-IE";
    case "GBP":
      return "en-GB";
    case "JPY":
      return "ja-JP";
    case "SGD":
      return "en-SG";
    case "MYR":
      return "en-MY";
    case "IDR":
      return "id-ID";
    case "THB":
      return "th-TH";
    case "AUD":
      return "en-AU";
    default:
      return "en-US";
  }
}

/** Format integer minor units (cents/centavos) using org currency. */
export function formatMoney(cents: number, currency = "PHP") {
  const code = currency.toUpperCase();
  try {
    return new Intl.NumberFormat(localeForCurrency(code), {
      style: "currency",
      currency: code,
    }).format(cents / 100);
  } catch {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(cents / 100);
  }
}

export function formatMajor(amount: number, currency = "PHP") {
  const code = currency.toUpperCase();
  try {
    return new Intl.NumberFormat(localeForCurrency(code), {
      style: "currency",
      currency: code,
    }).format(amount);
  } catch {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(amount);
  }
}

export function formatM3(value: number | string) {
  const n = typeof value === "string" ? Number(value) : value;
  return `${n.toFixed(3)} m³`;
}

export const CURRENCY_OPTIONS = [
  { code: "PHP", label: "PHP — Philippine Peso" },
  { code: "USD", label: "USD — US Dollar" },
  { code: "EUR", label: "EUR — Euro" },
  { code: "GBP", label: "GBP — British Pound" },
  { code: "SGD", label: "SGD — Singapore Dollar" },
  { code: "MYR", label: "MYR — Malaysian Ringgit" },
  { code: "IDR", label: "IDR — Indonesian Rupiah" },
  { code: "THB", label: "THB — Thai Baht" },
  { code: "AUD", label: "AUD — Australian Dollar" },
  { code: "JPY", label: "JPY — Japanese Yen" },
] as const;
