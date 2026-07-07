import { useMemo, useState, useEffect } from 'react';
import { getAirportName } from './airportNames';
import type { FhlRow } from './fhlParser';
import { groupShipments, type ShipmentRecord } from './shipmentGrouper';

interface ExplorerProps { rows: FhlRow[]; }

const PAY_TERM_LABELS: Record<string, string> = { PP: 'Prepaid', CC: 'Collect', CA: 'Cash', CX: 'Cash' };
function ptLabel(code: string) { return PAY_TERM_LABELS[code] ?? code; }

// ── Animated count-up number ─────────────────────────────────

function CountUp({ to }: { to: number }) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (to === 0) { setVal(0); return; }
    let start = 0;
    const step = Math.ceil(to / 18);
    const timer = setInterval(() => {
      start += step;
      if (start >= to) { setVal(to); clearInterval(timer); }
      else setVal(start);
    }, 30);
    return () => clearInterval(timer);
  }, [to]);
  return <>{val}</>;
}

// ── Filter pill ───────────────────────────────────────────────

function FilterPill({ label, icon, value, onChange, options, placeholder }: {
  label: string; icon: string; value: string;
  onChange: (v: string) => void; options: string[]; placeholder: string;
}) {
  const on = Boolean(value);
  return (
    <label className={`xPill${on ? ' xPill--on' : ''}`}>
      <span className="xPillIcon">{icon}</span>
      <span className="xPillMeta">
        <span className="xPillLabel">{label}</span>
        <select className="xPillSelect" value={value} onChange={e => onChange(e.target.value)}>
          <option value="">{placeholder}</option>
          {options.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      </span>
      {on && (
        <button className="xPillX" onClick={e => { e.preventDefault(); onChange(''); }}
          aria-label={`Clear ${label}`}>✕</button>
      )}
    </label>
  );
}

// ── Summary stats bar ─────────────────────────────────────────

function SummaryBar({ all, filtered }: { all: ShipmentRecord[]; filtered: ShipmentRecord[] }) {
  const pct = all.length > 0 ? Math.round((filtered.length / all.length) * 100) : 0;
  const uRoutes = new Set(filtered.map(s => s.route).filter(Boolean)).size;
  const uShip   = new Set(filtered.map(s => s.shipper).filter(Boolean)).size;
  const uCne    = new Set(filtered.map(s => s.consignee).filter(Boolean)).size;
  const uCtry   = new Set([
    ...filtered.map(s => s.shipperCountry),
    ...filtered.map(s => s.consigneeCountry),
  ].filter(Boolean)).size;

  const stats = [
    { icon: '📦', val: filtered.length, label: 'Shipments', sub: `of ${all.length}` },
    { icon: '✈',  val: uRoutes,          label: 'Routes',     sub: 'unique' },
    { icon: '📤', val: uShip,            label: 'Shippers',   sub: 'unique' },
    { icon: '📥', val: uCne,             label: 'Consignees', sub: 'unique' },
    { icon: '🌍', val: uCtry,            label: 'Countries',  sub: 'involved' },
  ];

  return (
    <div className="xSummary">
      {stats.map((s, i) => (
        <div className="xSumItem" key={s.label} style={{ animationDelay: `${i * 60}ms` }}>
          <span className="xSumIcon">{s.icon}</span>
          <span className="xSumVal"><CountUp to={s.val} /></span>
          <span className="xSumLabel">{s.label}</span>
          <span className="xSumSub">{s.sub}</span>
        </div>
      ))}
      <div className="xSumMeter">
        <div className="xSumMeterLabel">Match rate</div>
        <div className="xSumMeterTrack">
          <div className="xSumMeterFill" style={{ width: `${pct}%` }} />
        </div>
        <div className="xSumMeterPct">{pct}%</div>
      </div>
    </div>
  );
}

// ── Tag badge ─────────────────────────────────────────────────

function Tag({ color, children }: { color: 'gold' | 'blue' | 'teal' | 'violet'; children: React.ReactNode }) {
  return <span className={`xTag xTag--${color}`}>{children}</span>;
}

// ── Shipment card ─────────────────────────────────────────────

const CARD_THEMES = [
  { bg: 'linear-gradient(135deg, #0f2851 0%, #1a4a8f 100%)', glow: 'rgba(26,74,143,0.45)' },
  { bg: 'linear-gradient(135deg, #0b3d33 0%, #0f6b5a 100%)', glow: 'rgba(15,107,90,0.45)' },
  { bg: 'linear-gradient(135deg, #2d0b5e 0%, #5b1fa3 100%)', glow: 'rgba(91,31,163,0.45)' },
  { bg: 'linear-gradient(135deg, #5c1a00 0%, #a0380f 100%)', glow: 'rgba(160,56,15,0.45)' },
];

function ShipmentCard({ s, index }: { s: ShipmentRecord; index: number }) {
  const [expanded, setExpanded] = useState(false);
  const theme = CARD_THEMES[index % CARD_THEMES.length];
  const pay = s.payTerms ? ptLabel(s.payTerms) : null;

  return (
    <article
      className="xCard"
      style={{ '--card-glow': theme.glow, animationDelay: `${index * 50}ms` } as React.CSSProperties}
    >
      {/* ══ Gradient header ══ */}
      <div className="xCardHead" style={{ background: theme.bg }}>
        {/* Decorative orbs */}
        <div className="xCardOrb xCardOrb--1" />
        <div className="xCardOrb xCardOrb--2" />

        {/* Top row: number + AWB badge */}
        <div className="xCardTopRow">
          <span className="xCardNum">#{String(index + 1).padStart(2, '0')}</span>
          {s.hbsNumber && (
            <div className="xCardAwb">
              <span className="xCardAwbLabel">AWB</span>
              <span className="xCardAwbVal">{s.hbsNumber}</span>
            </div>
          )}
        </div>

        {/* Route */}
        <div className="xCardRouteRow">
          {s.route ? (
            <div className="xRoute">
              <div className="xRoutePort" title={getAirportName(s.origin)}>
                <span className="xIATA">{s.origin}</span>
                <span className="xHint">Origin</span>
              </div>
              <div className="xFlight">
                <div className="xTrack"><div className="xTrackDot" /><div className="xTrackDot" /><div className="xTrackDot" /></div>
                <div className="xPlaneWrap"><span className="xPlane">✈</span></div>
                <div className="xTrack"><div className="xTrackDot" /><div className="xTrackDot" /><div className="xTrackDot" /></div>
              </div>
              <div className="xRoutePort xRoutePort--r" title={getAirportName(s.destination)}>
                <span className="xIATA">{s.destination}</span>
                <span className="xHint">Dest.</span>
              </div>
            </div>
          ) : (
            <span className="xRouteNA">No route data</span>
          )}
        </div>
      </div>

      {/* ══ Parties strip ══ */}
      <div className="xParties">
        <div className="xParty">
          <div className="xPartyRow">
            <span className="xBadgeSHP">SHP</span>
            {s.shipperCountry && <span className="xFlag">{s.shipperCountry}</span>}
          </div>
          <div className="xPartyName">{s.shipper ?? '—'}</div>
          <div className="xPartyRole">Shipper</div>
        </div>

        <div className="xArrowCol">
          <div className="xArrowLine" />
          <div className="xArrowBubble">›</div>
          <div className="xArrowLine" />
        </div>

        <div className="xParty xParty--r">
          <div className="xPartyRow xPartyRow--r">
            {s.consigneeCountry && <span className="xFlag">{s.consigneeCountry}</span>}
            <span className="xBadgeCNE">CNE</span>
          </div>
          <div className="xPartyName">{s.consignee ?? '—'}</div>
          <div className="xPartyRole">Consignee</div>
        </div>
      </div>

      {/* ══ Tag row ══ */}
      <div className="xTagRow">
        {s.currency && <Tag color="blue">{s.currency}</Tag>}
        {pay && <Tag color="gold">{pay}</Tag>}
        {s.commodity && <Tag color="teal">{s.commodity.slice(0, 22)}{s.commodity.length > 22 ? '…' : ''}</Tag>}
        {s.ociInfo && <Tag color="violet">OCI</Tag>}
      </div>

      {/* ══ Facts ══ */}
      <div className="xFacts">
        {s.mbi && (
          <div className="xFact">
            <span className="xFactIcon">📄</span>
            <div className="xFactBody">
              <span className="xFactKey">Master Bill</span>
              <span className="xFactVal mono">{s.mbi}</span>
            </div>
          </div>
        )}
        {s.ociInfo && (
          <div className="xFact">
            <span className="xFactIcon">🛃</span>
            <div className="xFactBody">
              <span className="xFactKey">Customs Info</span>
              <span className="xFactVal mono">{s.ociInfo}</span>
            </div>
          </div>
        )}
      </div>

      {/* ══ HTS pills ══ */}
      {s.htsCodes.length > 0 && (
        <div className="xHtsRow">
          <span className="xHtsHead">🏷 HTS Codes</span>
          <div className="xHtsPills">
            {s.htsCodes.map(c => <span key={c} className="xHtsPill">{c}</span>)}
          </div>
        </div>
      )}

      {/* ══ Divider + expand ══ */}
      {(s.shipperAddress || s.consigneeAddress || s.valueDecl || s.commValue) && (
        <div className="xExpandSection">
          <button
            className="xExpandBtn"
            onClick={() => setExpanded(e => !e)}
            aria-expanded={expanded}
          >
            <span className={`xExpandIcon ${expanded ? 'xExpandIcon--open' : ''}`}>▼</span>
            {expanded ? 'Hide address details' : 'View full address details'}
          </button>
          {expanded && (
            <div className="xExpandBody">
              {s.shipperAddress && (
                <div className="xAddrBlock">
                  <div className="xAddrTitle"><span className="xBadgeSHP" style={{fontSize:'9px',padding:'1px 5px'}}>SHP</span> Shipper Address</div>
                  <div className="xAddrText">{s.shipperAddress}</div>
                </div>
              )}
              {s.consigneeAddress && (
                <div className="xAddrBlock">
                  <div className="xAddrTitle"><span className="xBadgeCNE" style={{fontSize:'9px',padding:'1px 5px'}}>CNE</span> Consignee Address</div>
                  <div className="xAddrText">{s.consigneeAddress}</div>
                </div>
              )}
              {(s.valueDecl || s.commValue) && (
                <div className="xAddrBlock">
                  <div className="xAddrTitle">💰 Value Declaration</div>
                  <div className="xAddrText">
                    {[s.valueDecl && `Declared: ${s.valueDecl}`, s.commValue && `Commercial: ${s.commValue}`]
                      .filter(Boolean).join(' · ')}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

// ── Chip ─────────────────────────────────────────────────────

function Chip({ label, value, onClear }: { label: string; value: string; onClear: () => void }) {
  return (
    <span className="xChip">
      <span className="xChipL">{label}:</span>
      <span className="xChipV">{value}</span>
      <button className="xChipX" onClick={onClear}>✕</button>
    </span>
  );
}

// ── Main Explorer ─────────────────────────────────────────────

export default function ShipmentExplorer({ rows }: ExplorerProps) {
  const shipments = useMemo(() => groupShipments(rows), [rows]);

  const [fRoute,  setFRoute]  = useState('');
  const [fShip,   setFShip]   = useState('');
  const [fCne,    setFCne]    = useState('');
  const [fOrig,   setFOrig]   = useState('');
  const [fDest,   setFDest]   = useState('');
  const [fCcy,    setFCcy]    = useState('');
  const [fPay,    setFPay]    = useState('');
  const [fHts,    setFHts]    = useState('');

  const opts = useMemo(() => {
    const R=new Set<string>(), S=new Set<string>(), C=new Set<string>(),
          O=new Set<string>(), D=new Set<string>(), Y=new Set<string>(),
          P=new Set<string>(), H=new Set<string>();
    for (const s of shipments) {
      if(s.route)           R.add(s.route);
      if(s.shipper)         S.add(s.shipper);
      if(s.consignee)       C.add(s.consignee);
      if(s.shipperCountry)  O.add(s.shipperCountry);
      if(s.consigneeCountry)D.add(s.consigneeCountry);
      if(s.currency)        Y.add(s.currency);
      if(s.payTerms)        P.add(s.payTerms);
      s.htsCodes.forEach(c=>H.add(c));
    }
    const sort=(x:Set<string>)=>[...x].sort();
    return { routes:sort(R), shippers:sort(S), consignees:sort(C),
             origins:sort(O), dests:sort(D), currencies:sort(Y),
             payTerms:sort(P), hts:sort(H) };
  }, [shipments]);

  const filtered = useMemo(()=>shipments.filter(s=>{
    if(fRoute && s.route            !==fRoute)  return false;
    if(fShip  && s.shipper          !==fShip)   return false;
    if(fCne   && s.consignee        !==fCne)    return false;
    if(fOrig  && s.shipperCountry   !==fOrig)   return false;
    if(fDest  && s.consigneeCountry !==fDest)   return false;
    if(fCcy   && s.currency         !==fCcy)    return false;
    if(fPay   && s.payTerms         !==fPay)    return false;
    if(fHts   && !s.htsCodes.includes(fHts))    return false;
    return true;
  }), [shipments, fRoute, fShip, fCne, fOrig, fDest, fCcy, fPay, fHts]);

  const chips = [
    fRoute && { label:'Route',          value:fRoute, clear:()=>setFRoute('') },
    fShip  && { label:'Shipper',        value:fShip,  clear:()=>setFShip('') },
    fCne   && { label:'Consignee',      value:fCne,   clear:()=>setFCne('') },
    fOrig  && { label:'Origin',         value:fOrig,  clear:()=>setFOrig('') },
    fDest  && { label:'Destination',    value:fDest,  clear:()=>setFDest('') },
    fCcy   && { label:'Currency',       value:fCcy,   clear:()=>setFCcy('') },
    fPay   && { label:'Pay Terms',      value:fPay,   clear:()=>setFPay('') },
    fHts   && { label:'HTS',            value:fHts,   clear:()=>setFHts('') },
  ].filter(Boolean) as { label:string; value:string; clear:()=>void }[];

  const hasFilters = chips.length > 0;
  const clearAll = () => {
    setFRoute(''); setFShip(''); setFCne('');
    setFOrig(''); setFDest(''); setFCcy(''); setFPay(''); setFHts('');
  };

  if (rows.length === 0) return (
    <div className="xEmpty">
      <div className="xEmptyIllustration">
        <div className="xEmptyPlane">✈</div>
        <div className="xEmptyOrbit" />
        <div className="xEmptyOrbit xEmptyOrbit--2" />
      </div>
      <h3 className="xEmptyTitle">No cargo manifests loaded</h3>
      <p className="xEmptyMsg">Upload an .eml file to start exploring shipment intelligence.</p>
    </div>
  );

  return (
    <div className="xPage">

      {/* ══ Hero filter panel ══ */}
      <div className="xPanel">
        <div className="xPanelNoise" />

        <div className="xPanelHead">
          <div className="xPanelBrand">
            <div className="xPanelBrandIcon">
              <span>🔍</span>
            </div>
            <div>
              <div className="xPanelTitle">Cargo Intelligence Explorer</div>
              <div className="xPanelSub">
                Filter and explore{' '}
                <strong>{shipments.length} shipment{shipments.length !== 1 ? 's' : ''}</strong>
                {' '}from parsed manifest data
              </div>
            </div>
          </div>
          {hasFilters && (
            <button className="xClearAll" onClick={clearAll}>✕ Clear all</button>
          )}
        </div>

        <div className="xPillGrid">
          <FilterPill label="Route"          icon="✈"  value={fRoute} onChange={setFRoute} options={opts.routes}      placeholder="All routes" />
          <FilterPill label="Shipper"        icon="📤" value={fShip}  onChange={setFShip}  options={opts.shippers}    placeholder="All shippers" />
          <FilterPill label="Consignee"      icon="📥" value={fCne}   onChange={setFCne}   options={opts.consignees}  placeholder="All consignees" />
          <FilterPill label="Origin Country" icon="🌍" value={fOrig}  onChange={setFOrig}  options={opts.origins}     placeholder="All origins" />
          <FilterPill label="Dest Country"   icon="🌏" value={fDest}  onChange={setFDest}  options={opts.dests}       placeholder="All destinations" />
          <FilterPill label="Currency"       icon="💱" value={fCcy}   onChange={setFCcy}   options={opts.currencies}  placeholder="All currencies" />
          <FilterPill label="Pay Terms"      icon="📑" value={fPay}   onChange={setFPay}   options={opts.payTerms}    placeholder="All terms" />
          <FilterPill label="HTS Code"       icon="🏷" value={fHts}   onChange={setFHts}   options={opts.hts}         placeholder="All HTS codes" />
        </div>

        {hasFilters && (
          <div className="xChipsWrap">
            <div className="xChipsRow">
              {chips.map(c => <Chip key={c.label} label={c.label} value={c.value} onClear={c.clear} />)}
            </div>
          </div>
        )}
      </div>

      {/* ══ Summary bar ══ */}
      <SummaryBar all={shipments} filtered={filtered} />

      {/* ══ Cards grid ══ */}
      {filtered.length > 0 ? (
        <div className="xCards">
          {filtered.map((s, i) => <ShipmentCard key={s.id} s={s} index={i} />)}
        </div>
      ) : (
        <div className="xEmpty">
          <div className="xEmptyIllustration">
            <div className="xEmptyPlane" style={{ filter: 'grayscale(0.6)' }}>🔍</div>
          </div>
          <h3 className="xEmptyTitle">No matches found</h3>
          <p className="xEmptyMsg">No shipments match the active filters.</p>
          <button className="uploadBtn" onClick={clearAll} style={{ marginTop: '8px' }}>
            Clear all filters
          </button>
        </div>
      )}
    </div>
  );
}
