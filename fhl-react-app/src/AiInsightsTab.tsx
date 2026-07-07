import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import type { FhlRow } from './fhlParser';
import { groupShipments } from './shipmentGrouper';
import { generateCargoInsights } from './aiService';

interface AiInsightsTabProps {
  rows: FhlRow[];
}

export default function AiInsightsTab({ rows }: AiInsightsTabProps) {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('fhl-gemini-key') || '');
  const [analysis, setAnalysis] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [language, setLanguage] = useState('English');

  const saveApiKey = (key: string) => {
    setApiKey(key);
    localStorage.setItem('fhl-gemini-key', key);
  };

  const handleGenerate = async () => {
    if (!apiKey) {
      setError('Please provide a Gemini API key.');
      return;
    }
    
    setLoading(true);
    setError(null);
    setAnalysis('');
    
    try {
      const shipments = groupShipments(rows);
      if (shipments.length === 0) {
        throw new Error('No shipment data available to analyze.');
      }
      
      const result = await generateCargoInsights(shipments, apiKey, language);
      setAnalysis(result);
    } catch (err: any) {
      setError(err.message || 'An error occurred during analysis.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="dashboardPanel full">
      <div className="tableHeader">
        <h2 className="panelTitle">✨ AI Cargo Insights</h2>
      </div>
      
      <div className="aiContainer" style={{ padding: '20px' }}>
        <div className="apiConfig" style={{ marginBottom: '24px', padding: '16px', background: 'var(--surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
          <p style={{ marginBottom: '12px', fontSize: '14px', color: 'var(--text-h)' }}>
            Enter your Google Gemini API Key to generate intelligent logistics insights. Your key is stored securely in your browser's local storage.
          </p>
          <div style={{ display: 'flex', gap: '12px' }}>
            <input 
              type="password" 
              placeholder="AIzaSy..." 
              value={apiKey}
              onChange={(e) => saveApiKey(e.target.value)}
              style={{ flex: 1, padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)' }}
            />
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)' }}
            >
              <option value="English">English</option>
              <option value="Bahasa Melayu">Bahasa Melayu</option>
            </select>
            <button 
              className="btnPrimary" 
              onClick={handleGenerate} 
              disabled={loading || !apiKey}
            >
              {loading ? 'Analyzing...' : 'Generate Analysis'}
            </button>
          </div>
          {error && <p style={{ color: '#e11d48', marginTop: '12px', fontSize: '14px' }}>{error}</p>}
        </div>
        
        <div className="aiResult" style={{ 
          background: 'var(--bg)', 
          padding: '24px', 
          borderRadius: '12px', 
          border: '1px solid var(--border)',
          minHeight: '200px',
          color: 'var(--text-h)'
        }}>
          {loading ? (
            <div className="aiLoading" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100px' }}>
              <span style={{ fontSize: '24px', marginRight: '12px', animation: 'spin 2s linear infinite' }}>⚙️</span>
              <span>Cargo Intelligence is reviewing your manifests...</span>
            </div>
          ) : analysis ? (
            <div className="markdown-body" style={{ lineHeight: '1.6', position: 'relative' }}>
              <button 
                className="btnSecondary printBtn" 
                onClick={() => window.print()} 
                style={{ position: 'absolute', top: 0, right: 0 }}
                title="Print or Save as PDF"
              >
                🖨️ Print PDF
              </button>
              <ReactMarkdown>{analysis}</ReactMarkdown>
            </div>
          ) : (
            <div style={{ textAlign: 'center', color: 'var(--text)', padding: '40px 0' }}>
              Click "Generate Analysis" to receive a comprehensive AI review of your current shipment data.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
