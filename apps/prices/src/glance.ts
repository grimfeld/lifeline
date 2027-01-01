import { useProducts } from "./data/repo";

/** What Prices says at a glance, for a Module to show (ADR 0100: the shell reads it, no App imports another). */
export interface PricesGlance {
  /** How many Products there are. */
  products: number;
}

/** Prices' glance figures, worked out when read and live as its Documents change. */
export function usePricesGlance(): PricesGlance {
  return { products: useProducts().length };
}
