// Pharmacy API client — inventory (`/api/inventory/`, `+ /low-stock/`) and
// point-of-sale bills (`/api/sales/`, `+ /summary/`), PRD §11.2 / §23.3. Routed
// through useDjangoApi().request so DEMO_BYPASS serves them from
// src/api/demoData.ts and 400/403/404/409 surface as typed ApiErrors.
//
// The prescription queue lives in src/api/prescriptions.ts, not here.
//
// RBAC (core.permissions): inventory reads need a doctor OR pharmacy account
// (a doctor's read is cross-pharmacy on purpose — stock checks); inventory
// writes and every `/api/sales/` call are pharmacy-only and scoped to the
// caller's own pharmacy. A pharmacy account with no linked Pharmacy row gets
// 403 "no pharmacy linked to this account" — surface that detail verbatim, it
// is a setup problem the user can act on, not a transient failure.
//
// KNOWN BACKEND GAP (do not paper over): `POST /api/inventory/` does not stamp
// `pharmacy` on the new row, and the pharmacy-scoped list filters on it — so an
// added item comes back 201 but then disappears from `listInventory()` and can
// never be billed by `createSale` (which matches own-pharmacy items only). Show
// the created item from the 201 response and say plainly that it is not yet
// linked to a pharmacy; never fake it into the list.
//
// Lists are DRF-paginated on the wire; `.results` is unwrapped here (same as
// src/api/admin.ts) so screens work with plain arrays. Every money value is a
// DECIMAL STRING (DRF default) — never parse it into a float for display.
import { useCallback } from 'react';

import { useDjangoApi } from './django';
import type {
  InventoryItemDto,
  Paginated,
  PaymentMode,
  SaleDto,
  SalesSummaryDto,
} from './types';

/** Filters for `GET /api/inventory/`. `search` matches name/brand/category. */
export interface InventoryFilters {
  search?: string;
  category?: string;
  brand?: string;
  /** Hide zero-quantity rows (POS typeahead). */
  inStock?: boolean;
}

/** Body for `POST /api/inventory/`. Money fields are decimal strings. */
export interface NewInventoryItemInput {
  name: string;
  quantity: number;
  price: string;
  brand?: string;
  category?: string;
  /** Defaults to "12.00" server-side when omitted. */
  gstPercent?: string;
  lowStockThreshold?: number;
}

/** One cart line for `POST /api/sales/`. */
export interface SaleLineInput {
  inventoryItemId: number;
  /** Must be >= 1; the server 400s otherwise. */
  qty: number;
}

/**
 * Body for `POST /api/sales/`. Passing `prescriptionId` also marks that
 * prescription filled in the same transaction (409 if it already was, 404 if it
 * belongs to another pharmacy). Stock is decremented server-side; a rejected
 * sale decrements nothing.
 */
export interface NewSaleInput {
  items: SaleLineInput[];
  customerName?: string;
  /** Exactly 10 digits when present, else the server 400s. */
  customerPhone?: string;
  paymentMode?: PaymentMode;
  /** Decimal string, e.g. "20.00". May not exceed the pre-discount total. */
  discount?: string;
  prescriptionId?: number;
}

// Same shape as the module-private helper in doctors.ts (kept private there, so
// not importable). No URL lib on RN — encodeURIComponent only.
function queryString(pairs: Record<string, string | undefined>): string {
  const parts = Object.entries(pairs)
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

export function usePharmacyApi() {
  const { request } = useDjangoApi();

  const listInventory = useCallback(
    async (filters: InventoryFilters = {}): Promise<InventoryItemDto[]> =>
      (
        await request<Paginated<InventoryItemDto>>(
          // `in_stock` stays snake_case: the view reads that raw query param
          // (the camelCase parser rewrites JSON bodies, not query strings).
          `/api/inventory/${queryString({
            search: filters.search,
            category: filters.category,
            brand: filters.brand,
            in_stock: filters.inStock ? '1' : undefined,
          })}`,
        )
      ).results,
    [request],
  );

  /** Items at or below their reorder threshold (`isLowStock` is true on each). */
  const listLowStock = useCallback(
    async (): Promise<InventoryItemDto[]> =>
      (await request<Paginated<InventoryItemDto>>('/api/inventory/low-stock/')).results,
    [request],
  );

  /** Pharmacy-only. See the `pharmacy` stamping gap in the header comment. */
  const addInventoryItem = useCallback(
    (input: NewInventoryItemInput) =>
      request<InventoryItemDto>('/api/inventory/', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    [request],
  );

  /**
   * Bills for the caller's own pharmacy, newest first. `date` is `'today'` or a
   * `YYYY-MM-DD` calendar date; omit for all history.
   */
  const listSales = useCallback(
    async (date?: string): Promise<SaleDto[]> =>
      (await request<Paginated<SaleDto>>(`/api/sales/${queryString({ date })}`)).results,
    [request],
  );

  /** Count + revenue across the same `date` window — aggregated server-side, so
   *  it is pagination-safe (never derive totals from `listSales`). */
  const getSalesSummary = useCallback(
    (date?: string) => request<SalesSummaryDto>(`/api/sales/summary/${queryString({ date })}`),
    [request],
  );

  /** Record a bill. A 400 carries `{detail:'insufficient stock', lines:[...]}` —
   *  render those per-line availabilities instead of a generic failure. */
  const createSale = useCallback(
    (input: NewSaleInput) =>
      request<SaleDto>('/api/sales/', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    [request],
  );

  return {
    listInventory,
    listLowStock,
    addInventoryItem,
    listSales,
    getSalesSummary,
    createSale,
  };
}
