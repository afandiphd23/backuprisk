import { useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import { parseFhlEml } from './fhlParser';
import type { FhlRow } from './fhlParser';
import { rowsToFields, type ParsedFields } from './rowsToFields';
import Dashboard from './Dashboard';

import { useTheme, type ThemeMode } from './useTheme';
import { ToastProvider } from './useToast';
import { useToast } from './toastContext';
import { getSession, logout } from './auth';
import { categoryLabel } from './categoryNames';

function normalize(s: string) {
  return s.trim().toLowerCase();
}

const NAMES_KEY = 'fhl-eml-names';

interface QueryOptions {
  useRegex: boolean;
  caseSensitive: boolean;
}

function applyMatch(haystack: string, query: string, opts: QueryOptions): boolean {
  if (!query) return true;
  if (opts.useRegex) {
    try {
      const re = new RegExp(query, opts.caseSensitive ? '' : 'i');
      return re.test(haystack);
    } catch {
      return false; // invalid regex → no match
    }
  }
  const h = opts.caseSensitive ? haystack : normalize(haystack);
  const q = opts.caseSensitive ? query : normalize(query);
  return h.includes(q);
}

function filterRows(allRows: FhlRow[], submittedQuery: string, category: string, opts: QueryOptions): FhlRow[] {
  let candidates = allRows;
  if (category !== 'ALL') {
    candidates = candidates.filter(r => r.category === category);
  }
  return candidates.filter(r => applyMatch(`${r.category}/${r.payload}`, submittedQuery, opts));
}

function AppInner() {
  const toast = useToast();
  const { mode, setMode } = useTheme();

  const [user, setUser] = useState<string | null>(() => getSession()?.username ?? 'Guest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<FhlRow[]>([]);
  const [parsedFields, setParsedFields] = useState<ParsedFields>({});
  const [fileNames, setFileNames] = useState<string[]>(['FHL.eml']);
  const [filtered, setFiltered] = useState<FhlRow[]>([]);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('ALL');
  const [useRegex, setUseRegex] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const opts: QueryOptions = { useRegex, caseSensitive };
  
  const API_URL = '/api/fhl';

  const fetchFhlData = async () => {
    try {
      const res = await fetch(API_URL);
      if (!res.ok) throw new Error('Failed to fetch rows from database');
      const data: FhlRow[] = await res.json();
      return data;
    } catch (e) {
      console.error(e);
      throw e;
    }
  };

  useEffect(() => {
    let cancelled = false;

    async function init() {
      setLoading(true);
      setError(null);
      try {
        const namesRaw = localStorage.getItem(NAMES_KEY);
        if (namesRaw) {
          try { setFileNames(JSON.parse(namesRaw)); } catch { /* ignore */ }
        }

        const allRows = await fetchFhlData();
        
        if (cancelled) return;
        setRows(allRows);
        setParsedFields(rowsToFields(allRows));
        setFiltered(filterRows(allRows, '', 'ALL', opts));
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    init();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-filter whenever query / category / options change (live filtering).
  useEffect(() => {
    setFiltered(filterRows(rows, query, category, opts));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, category, useRegex, caseSensitive, rows]);

  // Global keyboard shortcut: "/" focuses the search box.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable;
      if (e.key === '/' && !typing) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
      if (e.key === 'Escape' && document.activeElement === searchInputRef.current) {
        setQuery('');
        searchInputRef.current?.blur();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    setLoading(true);
    setError(null);
    
    const newFiles = Array.from(files);
    const allIncoming: FhlRow[] = [];
    const names = newFiles.map(f => f.name);
    let successCount = 0;
    
    for (const file of newFiles) {
      try {
        const text = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = ev => resolve(ev.target?.result as string);
          reader.onerror = () => reject(new Error('Failed to read file'));
          reader.readAsText(file);
        });
        const incoming = parseFhlEml(text);
        allIncoming.push(...incoming);
        successCount++;
      } catch (err) {
        toast.show(`Failed to read ${file.name}`, 'error');
      }
    }
    
    if (allIncoming.length > 0) {
      try {
        const res = await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(allIncoming)
        });
        
        if (!res.ok) throw new Error('Failed to save to database');
        
        const updatedNames = [...fileNames, ...names];
        setFileNames(updatedNames);
        localStorage.setItem(NAMES_KEY, JSON.stringify(updatedNames));
        
        const allRows = await fetchFhlData();
        setRows(allRows);
        setParsedFields(rowsToFields(allRows));
        setQuery('');
        setCategory('ALL');
        setFiltered(filterRows(allRows, '', 'ALL', opts));
        
        toast.show(`Imported ${allIncoming.length} rows from ${successCount} file(s)`, 'success');
      } catch (e) {
        toast.show(e instanceof Error ? e.message : 'Upload failed', 'error');
      }
    }
    
    setLoading(false);
    e.target.value = '';
  }

  async function handleClear() {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/clear`, { method: 'POST' });
      if (!res.ok) throw new Error('Failed to clear database');
      
      setRows([]);
      setParsedFields({});
      setFileNames([]);
      setQuery('');
      setCategory('ALL');
      setFiltered([]);
      localStorage.removeItem(NAMES_KEY);
      toast.show('All data cleared', 'info');
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Clear failed', 'error');
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    logout();
    setUser(null);
    toast.show('Signed out', 'info');
  }

  const fileNameLabel = useMemo(() => {
    if (fileNames.length === 0) return '(empty)';
    if (fileNames.length === 1) return fileNames[0];
    return `${fileNames.length} files`;
  }, [fileNames]);

  const categories = useMemo(() => {
    const set = new Set(rows.map(r => r.category));
    return ['ALL', ...Array.from(set).sort()];
  }, [rows]);

  const headerChrome = (
    <>
      <input ref={fileInputRef} type="file" accept=".eml" multiple style={{ display: 'none' }} onChange={handleUpload} />
      <button className="uploadBtn" onClick={() => fileInputRef.current?.click()}>Upload .eml</button>
      {rows.length > 0 && (
        <button className="clearBtn" onClick={handleClear}>Clear All</button>
      )}
      <div className="themeToggle" role="group" aria-label="Theme">
        {(['light', 'dark', 'system'] as ThemeMode[]).map((m) => (
          <button
            key={m}
            className={`themeChip ${mode === m ? 'active' : ''}`}
            onClick={() => setMode(m)}
            aria-pressed={mode === m}
            title={`Theme: ${m}`}
          >
            {m === 'light' ? '☀' : m === 'dark' ? '☾' : '⌂'}
          </button>
        ))}
      </div>
      <div className="accountChip" title={`Signed in as ${user}`}>
        <span className="accountAvatar">{(user ?? '?').slice(0, 1).toUpperCase()}</span>
        <span className="accountName">{user}</span>
        <button className="logoutBtn" onClick={handleLogout} title="Sign out">Sign out</button>
      </div>
    </>
  );

  // Authentication gate removed per user request.

  if (loading && rows.length === 0) {
    return (
      <div className="page">
        <header className="header">
          <div className="brand">
            <span className="brandIcon">✈</span>
            <div className="brandText"><h1>FHL Parser</h1></div>
          </div>
          <div className="headerActions">{headerChrome}</div>
        </header>
        <p>Loading <code>{fileNameLabel}</code><span className="loadingDot">…</span></p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page">
        <header className="header">
          <div className="brand">
            <span className="brandIcon">✈</span>
            <div className="brandText"><h1>FHL Parser</h1></div>
          </div>
          <div className="headerActions">{headerChrome}</div>
        </header>
        <p className="error">{error}</p>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="header">
        <div className="brand">
          <span className="brandIcon">✈</span>
          <div className="brandText">
            <h1>FHL Parser</h1>
            <span className="brandSub">Cargo Manifest Analytics</span>
          </div>
        </div>
        <div className="headerActions">
          <div className="meta">
            <span className="pill">rows: {rows.length}</span>
            <span className="pill">filtered: {filtered.length}</span>
          </div>
          {headerChrome}
        </div>
      </header>

      <section className="controls">
        <label>
          Search {useRegex && <span className="hint">(regex)</span>}
          <span className="searchRow">
            <input
              ref={searchInputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. 107K1666 or OCI  (press / to focus)"
            />
          </span>
        </label>

        <label>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map(c => (
              <option key={c} value={c}>{c === 'ALL' ? 'All Categories' : categoryLabel(c)}</option>
            ))}
          </select>
        </label>

        <fieldset className="toggleGroup">
          <legend>Options</legend>
          <label className="toggle">
            <input type="checkbox" checked={useRegex} onChange={(e) => setUseRegex(e.target.checked)} />
            <span>Regex</span>
          </label>
          <label className="toggle">
            <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
            <span>Case sensitive</span>
          </label>
        </fieldset>
      </section>

      {loading && rows.length > 0 && (
        <div className="loadingBanner" style={{ padding: '0.5rem', textAlign: 'center', background: '#e0f2fe', color: '#0369a1', margin: '0 1.5rem', borderRadius: '4px' }}>Syncing with database...</div>
      )}

      <Dashboard
        rows={rows}
        filtered={filtered}
        parsedFields={parsedFields}
        fileName={fileNameLabel}
      />

      <footer className="footer">
        <span>Data source: MySQL backend.{fileNames.length > 0 && <> Loaded: {fileNames.join(', ')}</>}</span>
        <span className="kbdHint">Tip: <kbd>/</kbd> search · <kbd>Esc</kbd> clear</span>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppInner />
    </ToastProvider>
  );
}
