import { useMemo, useState } from 'react';
import type { FhlRow } from './fhlParser';
import type { ParsedFields } from './rowsToFields';
import { exportCsv, exportJson } from './exporters';
import { exportShipmentsCsv, exportShipmentsPdf } from './reportExporter';
import { categoryName } from './categoryNames';
import ShipmentExplorer from './ShipmentExplorer';
import AiInsightsTab from './AiInsightsTab';
import RoutingMap from './RoutingMap';
import { groupShipments } from './shipmentGrouper';
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend,
} from 'recharts';
import {
  analyzeCurrency,
  analyzeHtsCodes,
  analyzeCommodities,
  analyzeRoutes,
  analyzeShippers,
  analyzeConsignees,
  analyzeAirports,
  analyzeShipperCountries,
  analyzeConsigneeCountries,
  analyzePayTerms,
  countUniqueShippers,
  countUniqueConsignees,
  type Breakdown,
} from './analytics';
import { useSortedRows } from './useSortedRows';
import { useToast } from './toastContext';

interface DashboardProps {
  rows: FhlRow[];
  filtered: FhlRow[];
  parsedFields: ParsedFields;
  fileName: string;
}

const CHART_COLORS = [
  '#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6',
  '#EC4899', '#06B6D4', '#F97316', '#6366F1', '#14B8A6',
  '#E11D48', '#0EA5E9', '#A855F7', '#D946EF', '#22C55E',
];

type Tab = 'overview' | 'analytics' | 'map' | 'data' | 'explorer' | 'report' | 'ai';

// ── Chart tooltip ──

interface TooltipPayloadItem {
  name: string;
  value: number;
  color: string;
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: TooltipPayloadItem[] }) {
  if (!active || !payload?.length) return null;
  const { name, value, color } = payload[0];
  return (
    <div className="chartTooltip">
      <span className="chartTooltipDot" style={{ background: color }} />
      <span className="chartTooltipLabel">{name}</span>
      <span className="chartTooltipCount">{value}</span>
    </div>
  );
}

// ── Reusable horizontal bar panel ──

function BreakdownBarPanel({ title, data, emptyMsg, max = 8 }: {
  title: string;
  data: Breakdown[];
  emptyMsg: string;
  max?: number;
}) {
  const top = useMemo(() => data.slice(0, max), [data, max]);
  const topMax = Math.max(...top.map((d) => d.count), 1);
  return (
    <div className="chartPanel">
      {title && <h3 className="chartPanelTitle">{title} ({data.length})</h3>}
      {top.length > 0 ? (
        <ResponsiveContainer width="100%" height={Math.max(top.length * 32, 80)}>
          <BarChart
            data={top.map((d, i) => ({ ...d, fill: CHART_COLORS[i % CHART_COLORS.length] }))}
            layout="vertical"
            margin={{ top: 0, right: 24, bottom: 0, left: 56 }}
          >
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" />
            <XAxis
              type="number"
              tick={{ fontSize: 11, fill: 'var(--muted)' }}
              axisLine={{ stroke: 'var(--border)' }}
              tickLine={false}
              domain={[0, topMax]}
              allowDecimals={false}
            />
            <YAxis
              type="category"
              dataKey="label"
              tick={{ fontSize: 11, fill: 'var(--text-secondary)', fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
              width={56}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--accent-light)', opacity: 0.5 }} />
            <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={20}>
              {top.map((_, i) => (
                <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <p className="emptyMsg">{emptyMsg}</p>
      )}
      {data.length > top.length && (
        <p className="moreMsg">+ {data.length - top.length} more</p>
      )}
    </div>
  );
}

// ── Reusable donut panel ──

function BreakdownDonutPanel({ title, data, emptyMsg }: { title: string; data: Breakdown[]; emptyMsg: string }) {
  const pieData = useMemo(() =>
    data.map((d, i) => ({ name: d.label, value: d.count, fill: CHART_COLORS[i % CHART_COLORS.length] })),
    [data],
  );
  return (
    <div className="chartPanel">
      {title && <h3 className="chartPanelTitle">{title} ({data.length})</h3>}
      {pieData.length > 0 ? (
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie
              data={pieData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={45}
              outerRadius={80}
              paddingAngle={2}
              stroke="none"
              label={({ name, value }: { name?: string; value?: number }) =>
                `${name} (${value})`
              }
              labelLine={false}
            >
              {pieData.map((entry, i) => (
                <Cell key={entry.name} fill={CHART_COLORS[i % CHART_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      ) : (
        <p className="emptyMsg">{emptyMsg}</p>
      )}
    </div>
  );
}

// ── Stat card ──

function StatCard({ label, value, accent, mono, onClick, hint }: {
  label: string;
  value: React.ReactNode;
  accent?: boolean;
  mono?: boolean;
  onClick?: () => void;
  hint?: string;
}) {
  return (
    <div
      className={`statCard${onClick ? ' statCard--clickable' : ''}`}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      title={hint}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
    >
      <span className="statLabel">
        {label}
        {onClick && <span className="statCardArrow" aria-hidden="true">›</span>}
      </span>
      <span className={`statValue ${accent ? 'accent' : ''} ${mono ? 'mono' : ''}`}>{value}</span>
      {hint && <span className="statCardHint">{hint}</span>}
    </div>
  );
}

// ── Stat cards ──

function StatRow({ rows, filtered, fileName, onNavigate }: {
  rows: FhlRow[];
  filtered: FhlRow[];
  fileName: string;
  onNavigate: (tab: Tab) => void;
}) {
  const htsData = useMemo(() => analyzeHtsCodes(rows), [rows]);
  const currencyData = useMemo(() => analyzeCurrency(rows), [rows]);
  const commodityData = useMemo(() => analyzeCommodities(rows), [rows]);
  const uniqueShippers = useMemo(() => countUniqueShippers(rows), [rows]);
  const uniqueConsignees = useMemo(() => countUniqueConsignees(rows), [rows]);
  const categories = useMemo(() => new Set(rows.map((r) => r.category)).size, [rows]);

  return (
    <section className="statsRow" aria-label="Summary statistics">
      <StatCard label="Total Rows"   value={rows.length}           onClick={() => onNavigate('data')}      hint="View all rows" />
      <StatCard label="Filtered"     value={filtered.length} accent onClick={() => onNavigate('data')}      hint="View filtered rows" />
      <StatCard label="Categories"   value={categories}            onClick={() => onNavigate('overview')}  hint="View category chart" />
      <StatCard label="Shippers"     value={uniqueShippers}        onClick={() => onNavigate('analytics')} hint="View shipper breakdown" />
      <StatCard label="Consignees"   value={uniqueConsignees}       onClick={() => onNavigate('analytics')} hint="View consignee breakdown" />
      <StatCard label="HTS Codes"    value={htsData.length}        onClick={() => onNavigate('analytics')} hint="View HTS code breakdown" />
      <StatCard label="Commodities"  value={commodityData.length}  onClick={() => onNavigate('analytics')} hint="View commodity breakdown" />
      <StatCard label="Currencies"   value={currencyData.length}   onClick={() => onNavigate('analytics')} hint="View currency breakdown" />
      <StatCard label="Source"       value={fileName} mono          hint={fileName} />
    </section>
  );
}

// ── Overview tab ──

function OverviewTab({ rows, filtered, parsedFields, fileName, onNavigate }: DashboardProps & { onNavigate: (tab: Tab) => void }) {
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of rows) counts[r.category] = (counts[r.category] || 0) + 1;
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [rows]);

  const pieData = useMemo(() =>
    categoryCounts.map(([code, value], i) => ({
      name: categoryName(code), value, fill: CHART_COLORS[i % CHART_COLORS.length],
    })),
  [categoryCounts]);

  const barData = useMemo(() =>
    categoryCounts.map(([code, value]) => ({ label: categoryName(code), count: value })),
  [categoryCounts]);

  const fieldEntries = useMemo(() => {
    const entries: [string, string][] = [];
    if (parsedFields.FHL) entries.push(['Flight House Loading (FHL)', parsedFields.FHL]);
    if (parsedFields.MBI) entries.push(['Master Bill Info (MBI)', parsedFields.MBI]);
    if (parsedFields.HBS) entries.push(['House Bill Summary (HBS)', parsedFields.HBS]);
    if (parsedFields.Commodity) entries.push(['Commodity Description', parsedFields.Commodity]);
    if (parsedFields['Shipper (OCI)']) entries.push(['Shipper (SHP)', parsedFields['Shipper (OCI)']]);
    if (parsedFields['Consignee (CNE)']) entries.push(['Consignee (CNE)', parsedFields['Consignee (CNE)']]);
    if (parsedFields.CvdFields) {
      const c = parsedFields.CvdFields;
      if (c.currency) entries.push(['Currency', c.currency]);
      if (c.payTerms) entries.push(['Payment Terms', c.payTerms]);
      if (c.valueDecl) entries.push(['Value Declared', c.valueDecl]);
      if (c.commValue) entries.push(['Commercial Value', c.commValue]);
    } else if (parsedFields['Currency / Terms']) {
      entries.push(['Currency / Terms', parsedFields['Currency / Terms']]);
    }
    if (parsedFields.HtsCodes && parsedFields.HtsCodes.length > 0) {
      entries.push(['HTS Tariff Codes', parsedFields.HtsCodes.join(', ')]);
    }
    return entries;
  }, [parsedFields]);

  return (
    <>
      <StatRow rows={rows} filtered={filtered} fileName={fileName} onNavigate={onNavigate} />

      <div className="dashboardGrid">
        <section className="dashboardPanel" aria-label="Parsed fields">
          <h2 className="panelTitle">Parsed Fields</h2>
          <div className="fieldTable">
            {fieldEntries.map(([k, v]) => (
              <div className="fieldRow" key={k}>
                <span className="fieldKey mono">{k}</span>
                <span className="fieldVal mono">{String(v)}</span>
              </div>
            ))}
            {fieldEntries.length === 0 && (
              <p className="emptyMsg">No parsed fields available.</p>
            )}
          </div>
        </section>

        <section className="dashboardPanel" aria-label="Category charts">
          <h2 className="panelTitle">Category Distribution</h2>
          {pieData.length > 0 ? (
            <>
              <div className="chartWrap chartWrapDonut">
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={85}
                      paddingAngle={2}
                      stroke="none"
                      label={({ name, value }: { name?: string; value?: number }) =>
                        `${name} (${value})`
                      }
                      labelLine={false}
                    >
                      {pieData.map((entry, i) => (
                        <Cell key={entry.name} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="chartWrap chartWrapBar">
                <BreakdownBarPanel title="" data={barData} emptyMsg="" max={50} />
              </div>
            </>
          ) : (
            <p className="emptyMsg">No categories to chart.</p>
          )}
        </section>
      </div>
    </>
  );
}

// ── Analytics tab ──

function AnalyticsTab({ rows }: { rows: FhlRow[] }) {
  const htsData = useMemo(() => analyzeHtsCodes(rows), [rows]);
  const currencyData = useMemo(() => analyzeCurrency(rows), [rows]);
  const commodityData = useMemo(() => analyzeCommodities(rows), [rows]);
  const routeData = useMemo(() => analyzeRoutes(rows), [rows]);
  const shipperData = useMemo(() => analyzeShippers(rows), [rows]);
  const consigneeData = useMemo(() => analyzeConsignees(rows), [rows]);
  const airports = useMemo(() => analyzeAirports(rows), [rows]);
  const shipperCountries = useMemo(() => analyzeShipperCountries(rows), [rows]);
  const consigneeCountries = useMemo(() => analyzeConsigneeCountries(rows), [rows]);
  const payTerms = useMemo(() => analyzePayTerms(rows), [rows]);

  const hasAny =
    htsData.length > 0 || currencyData.length > 0 || commodityData.length > 0 ||
    routeData.length > 0 || shipperData.length > 0 || consigneeData.length > 0;

  if (!hasAny) {
    return <p className="emptyMsg">No analytics data available. Upload an .eml file to see breakdowns.</p>;
  }

  return (
    <section className="analyticsSection" aria-label="Data breakdowns">
      <div className="analyticsGrid">
        <div className="dashboardPanel">
          <BreakdownBarPanel title="HTS Codes" data={htsData} emptyMsg="No HTS codes found." />
        </div>
        <div className="dashboardPanel">
          <BreakdownDonutPanel title="Currency" data={currencyData} emptyMsg="No currency data." />
        </div>
        <div className="dashboardPanel">
          <BreakdownBarPanel title="Top Commodities" data={commodityData} emptyMsg="No commodity data." />
        </div>
        <div className="dashboardPanel">
          <BreakdownBarPanel title="Top Shippers" data={shipperData} emptyMsg="No shipper data." />
        </div>
        <div className="dashboardPanel">
          <BreakdownBarPanel title="Top Consignees" data={consigneeData} emptyMsg="No consignee data." />
        </div>
        <div className="dashboardPanel">
          <BreakdownBarPanel title="Routes (OCI)" data={routeData} emptyMsg="No route data." />
        </div>
        <div className="dashboardPanel">
          <BreakdownBarPanel title="Origin Airports" data={airports.origins} emptyMsg="No origin data." />
        </div>
        <div className="dashboardPanel">
          <BreakdownBarPanel title="Destination Airports" data={airports.destinations} emptyMsg="No destination data." />
        </div>
        <div className="dashboardPanel">
          <BreakdownBarPanel title="Shipper Countries" data={shipperCountries} emptyMsg="No shipper countries." />
        </div>
        <div className="dashboardPanel">
          <BreakdownBarPanel title="Consignee Countries" data={consigneeCountries} emptyMsg="No consignee countries." />
        </div>
        {payTerms.length > 0 && (
          <div className="dashboardPanel">
            <BreakdownDonutPanel title="Payment Terms (PP/CC)" data={payTerms} emptyMsg="No payment terms." />
          </div>
        )}
      </div>
    </section>
  );
}

// ── Data tab ──

function DataTab({ filtered }: { filtered: FhlRow[] }) {
  const toast = useToast();
  const {
    sortKey, sortDir, toggleSort,
    page, setPage, pageCount, pageRows, total,
  } = useSortedRows(filtered, 50);

  function copy(row: FhlRow) {
    navigator.clipboard
      ?.writeText(`${row.category}/${row.payload}`)
      .then(() => toast.show(`Copied ${row.category}`, 'success'))
      .catch(() => toast.show('Copy failed', 'error'));
  }

  return (
    <section className="dashboardPanel full" aria-label="Raw data table">
      <div className="tableHeader">
        <h2 className="panelTitle">Raw Data ({filtered.length} rows)</h2>
        <div className="tableActions">
          <button className="ghostBtn" onClick={() => exportCsv(filtered)} disabled={filtered.length === 0}>
            Export CSV
          </button>
          <button className="ghostBtn" onClick={() => exportJson(filtered)} disabled={filtered.length === 0}>
            Export JSON
          </button>
        </div>
      </div>
      <div className="rawDataTable" role="table" aria-label="Raw FHL data">
        <div className="rawTableHead" role="row">
          <SortHeader label="Category" k="category" active={sortKey === 'category'} dir={sortDir} onClick={() => toggleSort('category')} />
          <SortHeader label="Payload" k="payload" active={sortKey === 'payload'} dir={sortDir} onClick={() => toggleSort('payload')} />
        </div>
        <div className="rawTableBody">
          {pageRows.map((r, idx) => (
            <div
              className="rawRow"
              key={`${r.category}-${idx}`}
              role="row"
              onClick={() => copy(r)}
              title="Click to copy"
            >
              <span className="rawCat" role="cell" title={r.category}>
                <span className="rawCatName">{categoryName(r.category)}</span>
                <span className="rawCatCode mono">{r.category}</span>
              </span>
              <span className="rawPayload mono" role="cell">{r.payload}</span>
            </div>
          ))}
          {filtered.length === 0 && (
            <p className="emptyMsg">No rows match the current filter.</p>
          )}
        </div>
      </div>
      <div className="tableFooter">
        <span className="pageInfo">
          Showing {filtered.length === 0 ? 0 : page * 50 + 1}–{Math.min((page + 1) * 50, total)} of {filtered.length}
        </span>
        <div className="pager">
          <button className="ghostBtn" onClick={() => setPage(0)} disabled={page === 0}>«</button>
          <button className="ghostBtn" onClick={() => setPage(page - 1)} disabled={page === 0}>‹</button>
          <span className="pageIndicator">Page {page + 1} / {pageCount}</span>
          <button className="ghostBtn" onClick={() => setPage(page + 1)} disabled={page >= pageCount - 1}>›</button>
          <button className="ghostBtn" onClick={() => setPage(pageCount - 1)} disabled={page >= pageCount - 1}>»</button>
        </div>
      </div>
    </section>
  );
}

function SortHeader({ label, active, dir, onClick }: {
  label: string;
  k: string;
  active: boolean;
  dir: 'asc' | 'desc';
  onClick: () => void;
}) {
  return (
    <button
      className={`sortHeader ${active ? 'active' : ''}`}
      role="columnheader"
      onClick={onClick}
    >
      {label}
      <span className="sortArrow">{active ? (dir === 'asc' ? '▲' : '▼') : '↕'}</span>
    </button>
  );
}

// ── Report Tab ──

function ReportTab({ rows }: { rows: FhlRow[] }) {
  const shipments = useMemo(() => groupShipments(rows), [rows]);

  return (
    <section className="dashboardPanel full">
      <div className="tableHeader">
        <h2 className="panelTitle">Shipments Report ({shipments.length} records)</h2>
        <div className="tableActions">
          <button className="ghostBtn" onClick={() => exportShipmentsCsv(shipments)} disabled={shipments.length === 0}>
            Download CSV
          </button>
          <button className="btnPrimary" style={{marginLeft: 8}} onClick={() => exportShipmentsPdf(shipments)} disabled={shipments.length === 0}>
            Download PDF
          </button>
        </div>
      </div>
      <div className="rawDataTable">
        <div className="rawTableHead" style={{ gridTemplateColumns: '1.5fr 1fr 1fr 1fr 2fr 2fr' }}>
          <span>HBS</span>
          <span>Origin</span>
          <span>Dest</span>
          <span>Currency</span>
          <span>Shipper</span>
          <span>Consignee</span>
        </div>
        <div className="rawTableBody">
          {shipments.map((s, idx) => (
            <div className="rawRow" key={idx} style={{ gridTemplateColumns: '1.5fr 1fr 1fr 1fr 2fr 2fr' }}>
              <span className="mono">{s.hbsNumber || '-'}</span>
              <span>{s.origin || '-'}</span>
              <span>{s.destination || '-'}</span>
              <span>{s.currency || '-'}</span>
              <span style={{whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}} title={s.shipper}>{s.shipper || '-'}</span>
              <span style={{whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}} title={s.consignee}>{s.consignee || '-'}</span>
            </div>
          ))}
          {shipments.length === 0 && (
            <p className="emptyMsg">No data available for report.</p>
          )}
        </div>
      </div>
    </section>
  );
}

// ── Main Dashboard ──

export default function Dashboard(props: DashboardProps) {
  const [tab, setTab] = useState<Tab>('overview');

  return (
    <div className="dashboard">
      <nav className="tabs" role="tablist" aria-label="Dashboard sections">
        <button
          role="tab"
          aria-selected={tab === 'overview'}
          className={`tabBtn ${tab === 'overview' ? 'active' : ''}`}
          onClick={() => setTab('overview')}
        >
          Overview
        </button>
        <button
          role="tab"
          aria-selected={tab === 'analytics'}
          className={`tabBtn ${tab === 'analytics' ? 'active' : ''}`}
          onClick={() => setTab('analytics')}
        >
          Analytics
        </button>
        <button
          role="tab"
          aria-selected={tab === 'explorer'}
          className={`tabBtn ${tab === 'explorer' ? 'active' : ''}`}
          onClick={() => setTab('explorer')}
        >
          🔍 Explorer
        </button>
        <button
          role="tab"
          aria-selected={tab === 'data'}
          className={`tabBtn ${tab === 'data' ? 'active' : ''}`}
          onClick={() => setTab('data')}
        >
          Data ({props.filtered.length})
        </button>
        <button
          role="tab"
          aria-selected={tab === 'report'}
          className={`tabBtn ${tab === 'report' ? 'active' : ''}`}
          onClick={() => setTab('report')}
        >
          📄 Report
        </button>
        <button
          role="tab"
          aria-selected={tab === 'ai'}
          className={`tabBtn ${tab === 'ai' ? 'active' : ''}`}
          onClick={() => setTab('ai')}
        >
          ✨ AI Insights
        </button>
        <button
          role="tab"
          aria-selected={tab === 'map'}
          className={`tabBtn ${tab === 'map' ? 'active' : ''}`}
          onClick={() => setTab('map')}
        >
          🌍 Map
        </button>
      </nav>

      {tab === 'overview'  && <OverviewTab {...props} onNavigate={setTab} />}
      {tab === 'analytics' && <AnalyticsTab rows={props.rows} />}
      {tab === 'explorer'  && <ShipmentExplorer rows={props.rows} />}
      {tab === 'data'      && <DataTab filtered={props.filtered} />}
      {tab === 'report'    && <ReportTab rows={props.rows} />}
      {tab === 'ai'        && <AiInsightsTab rows={props.rows} />}
      {tab === 'map'       && <RoutingMap rows={props.rows} />}
    </div>
  );
}
