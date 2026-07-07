import type { FhlRow } from './fhlParser';

/** Trigger a browser download for arbitrary text content. */
function download(filename: string, mime: string, content: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function stamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

/** CSV-escape a single cell. */
function csvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportCsv(rows: FhlRow[]) {
  const header = 'category,payload';
  const body = rows.map((r) => `${csvCell(r.category)},${csvCell(r.payload)}`).join('\r\n');
  download(`fhl-${stamp()}.csv`, 'text/csv;charset=utf-8', `${header}\r\n${body}`);
}

export function exportJson(rows: FhlRow[]) {
  download(`fhl-${stamp()}.json`, 'application/json', JSON.stringify(rows, null, 2));
}
