export function money(value: number, maximumFractionDigits = 2): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits
  }).format(value);
}

export function marketPrice(value: number): string {
  const digits = value >= 100 ? 2 : value >= 1 ? 4 : 8;
  return money(value, digits);
}

export function quantity(value: number): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: value >= 1 ? 5 : 8
  }).format(value);
}

export function percent(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export function signedMoney(value: number): string {
  return `${value >= 0 ? "+" : ""}${money(value)}`;
}

export function compactNumber(value: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2
  }).format(value);
}

export function shortDate(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

export function timeOnly(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).format(new Date(value));
}
