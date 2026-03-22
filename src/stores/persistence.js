/**
 * persistence.js — Zustand persist config for business data stores
 *
 * WHY THIS FILE EXISTS:
 * All 6 business stores reset to INITIAL_* on every F5.
 * A user who adds 50 items, 200 sales entries, and 10 employees
 * loses everything on page refresh.
 *
 * SOLUTION: Zustand `persist` middleware with localStorage.
 *
 * WHY localStorage AND NOT IndexedDB:
 * - localStorage is synchronous — zero delay on startup, theme/data
 *   applies before first render (no flash)
 * - IndexedDB is async — requires a loading state before data is ready
 * - Our data volume is small: ~50 branches, ~500 sales/month = well
 *   under the 5-10MB typical localStorage limit
 * - If we exceed localStorage limits (QuotaExceededError), the storage
 *   error handler in useErrorHandler.js catches and warns the user
 *
 * WHY NOT ONE BIG KEY:
 * Persisting all stores under one key means ANY store change rewrites
 * the entire serialized blob. Separate keys means only the changed
 * store is re-serialized.
 *
 * KEY NAMES:
 *   ocash-branches     → useBranchStore
 *   ocash-catalog      → useCatalogStore
 *   ocash-operations   → useOperationsStore
 *   ocash-warehouse    → useWarehouseStore
 *   ocash-finance      → useFinanceStore
 *   ocash-hr           → useHRStore
 *
 * VERSION FIELD:
 * Each store has a `version` number. If we change the data shape in
 * future, we increment the version and provide a `migrate` function
 * so existing localStorage data is gracefully transformed.
 *
 * WHAT IS NOT PERSISTED:
 * - Actions/functions (Zustand handles this — partialize strips them)
 * - Computed getters (recalculated on load)
 * - branchFilter (intentionally resets to 'ALL' on each session)
 */

import { persist, createJSONStorage } from 'zustand/middleware';

/**
 * withPersist — wraps a store creator with persist middleware
 *
 * @param {string} name        localStorage key
 * @param {Function} stateCreator  the (set, get) => ({...}) function
 * @param {Function} partialize    (state) => subset to persist
 * @param {number} version        bump when shape changes
 * @param {Function} [migrate]    (oldState, version) => newState
 */
export function withPersist(name, stateCreator, partialize, version = 1, migrate) {
  return persist(stateCreator, {
    name,
    storage: createJSONStorage(() => localStorage),
    version,
    partialize,
    ...(migrate ? { migrate } : {}),
    // onRehydrateStorage: called after data is loaded from localStorage
    onRehydrateStorage: () => (state, error) => {
      if (error) {
        console.warn(`[O-Cash] Failed to rehydrate ${name}:`, error);
      }
    },
  });
}

/**
 * PERSIST_VERSIONS — increment when a store's data shape changes.
 * Provides a central place to track schema versions.
 */
export const PERSIST_VERSIONS = {
  branches:   1,
  catalog:    1,
  operations: 1,
  warehouse:  1,
  finance:    1,
  hr:         1,
};
