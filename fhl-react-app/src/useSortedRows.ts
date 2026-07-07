import { useMemo, useState } from 'react';
import type { FhlRow } from './fhlParser';

export type SortKey = 'category' | 'payload';
export type SortDir = 'asc' | 'desc';

/**
 * Sortable + paginated view over a list of rows.
 * Returns the current sort state, setters, and the slice for the current page.
 */
export function useSortedRows(rows: FhlRow[], pageSize = 50) {
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    if (!sortKey) return rows;
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const cmp = a[sortKey].localeCompare(b[sortKey], undefined, { sensitivity: 'base' });
      return cmp * dir;
    });
  }, [rows, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const start = safePage * pageSize;
  const pageRows = sorted.slice(start, start + pageSize);

  function toggleSort(key: SortKey) {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir('asc');
    } else if (sortDir === 'asc') {
      setSortDir('desc');
    } else {
      // third click clears sorting
      setSortKey(null);
      setSortDir('asc');
    }
    setPage(0);
  }

  return {
    sortKey,
    sortDir,
    toggleSort,
    page: safePage,
    setPage,
    pageCount,
    pageRows,
    total: sorted.length,
  };
}
