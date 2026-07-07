import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ShipmentRecord } from './shipmentGrouper';

function stamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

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

function csvCell(value: string): string {
  if (!value) return '';
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportShipmentsCsv(shipments: ShipmentRecord[]) {
  const header = [
    'HBS Number',
    'Master Bill',
    'Origin',
    'Destination',
    'Currency',
    'Shipper Name',
    'Consignee Name'
  ].join(',');

  const body = shipments.map(s => {
    return [
      csvCell(s.hbsNumber || ''),
      csvCell(s.mbi || ''),
      csvCell(s.origin || ''),
      csvCell(s.destination || ''),
      csvCell(s.currency || ''),
      csvCell(s.shipper || ''),
      csvCell(s.consignee || '')
    ].join(',');
  }).join('\r\n');

  download(`shipments-report-${stamp()}.csv`, 'text/csv;charset=utf-8', `${header}\r\n${body}`);
}

export function exportShipmentsPdf(shipments: ShipmentRecord[]) {
  const doc = new jsPDF('landscape');
  
  doc.setFontSize(18);
  doc.text('Cargo Intelligence Report', 14, 22);
  doc.setFontSize(11);
  doc.setTextColor(100);
  doc.text(`Generated on ${new Date().toLocaleString()} - ${shipments.length} records`, 14, 30);

  const head = [['HBS Number', 'Master Bill', 'Origin', 'Destination', 'Currency', 'Shipper', 'Consignee']];
  const body = shipments.map(s => [
    s.hbsNumber || 'N/A',
    s.mbi || 'N/A',
    s.origin || 'N/A',
    s.destination || 'N/A',
    s.currency || 'N/A',
    s.shipper || 'N/A',
    s.consignee || 'N/A'
  ]);

  autoTable(doc, {
    startY: 36,
    head: head,
    body: body,
    theme: 'striped',
    headStyles: { fillColor: [26, 58, 107] }, // Navy to match theme
    styles: { fontSize: 9, cellPadding: 3 },
  });

  doc.save(`shipments-report-${stamp()}.pdf`);
}
