import React, { useState, useEffect } from "react";
import {
  X, Download, FileText, AlertTriangle, ShieldAlert, TrendingUp,
  Plane, DollarSign, MapPin, Activity, Printer, Loader2
} from "lucide-react";
import { apiFetch } from "../services/api";

interface DailyReportData {
  date: string;
  summary: {
    totalFlights: number;
    totalShipments: number;
    revenueAtRisk: number;
    revenueIncrease: number;
    highRiskCount: number;
    watchlistMatches: number;
    threatPosture: string;
  };
  riskDistribution: {
    redLane: number;
    inspect: number;
    greenLane: number;
    avgScore: number;
    highRiskPct: number;
  };
  originBreakdown: {
    origin: string;
    count: number;
    avgScore: number;
    red: number;
    inspect: number;
    green: number;
  }[];
  watchlists: { entity: string; type: string; threatLevel: string; reason: string }[];
  watchlistHits: number;
  topThreats: {
    mawb: string;
    commodity: string;
    flight: string;
    origin: string;
    riskScore: number;
    status: string;
    consignee: string;
    shipper: string;
    declaredValue: number;
    estMarketValue: number;
  }[];
  financial: {
    redDeclaredValue: number;
    redMarketValue: number;
    avgUndervaluation: string;
    riskiestFlight: { flight: string; origin: string; revenueRisk: number } | null;
    busiestFlight: string;
  };
  flights: {
    flight: string;
    origin: string;
    eta: string;
    terminal: string;
    totalMAWB: number;
    highRiskCount: number;
    watchlistHits: number;
    revenueRisk: number;
  }[];
}

interface DailyReportModalProps {
  onClose: () => void;
}

const COUNTRY_FLAGS: Record<string, string> = {
  CN: "🇨🇳", AE: "🇦🇪", HK: "🇭🇰", TH: "🇹🇭", SG: "🇸🇬", JP: "🇯🇵", PK: "🇵🇰",
};

function flagFor(origin: string): string {
  const map: Record<string, string> = {
    PVG: "CN", SZX: "CN", HKG: "HK", DXB: "AE", BKK: "TH",
    SIN: "SG", NRT: "JP", KHI: "PK",
  };
  return COUNTRY_FLAGS[map[origin] || ""] || "";
}

export default function DailyReportModal({ onClose }: DailyReportModalProps) {
  const [data, setData] = useState<DailyReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchReport() {
      try {
        const res = await apiFetch("/api/daily-report");
        const json = await res.json();
        setData(json);
      } catch (e: any) {
        setError(e.message || "Failed to load report");
      } finally {
        setLoading(false);
      }
    }
    fetchReport();
  }, []);

  const handlePrint = () => {
    window.print();
  };

  const handleExportJSON = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `acip_daily_report_${data.date}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <div className="bg-white rounded-2xl p-10 max-w-md w-full mx-4 shadow-2xl text-center">
          <Loader2 className="w-10 h-10 animate-spin text-indigo-600 mx-auto mb-4" />
          <p className="text-slate-600 font-semibold">Generating Daily Intelligence Report...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <div className="bg-white rounded-2xl p-8 max-w-md w-full mx-4 shadow-2xl">
          <div className="flex items-center gap-3 mb-4">
            <AlertTriangle className="w-6 h-6 text-red-500" />
            <h3 className="font-bold text-lg">Report Error</h3>
          </div>
          <p className="text-sm text-slate-600 mb-4">{error || "No data available"}</p>
          <button onClick={onClose} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-bold">Close</button>
        </div>
      </div>
    );
  }

  const { summary, riskDistribution, originBreakdown, watchlists, topThreats, financial } = data;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 overflow-y-auto py-8">
      <div className="bg-white rounded-2xl max-w-4xl w-full mx-4 shadow-2xl" id="daily-report-content">
        {/* Header */}
        <div className="bg-slate-900 text-white rounded-t-2xl p-6 flex items-center justify-between sticky top-0 z-10">
          <div>
            <span className="text-indigo-300 text-[10px] font-bold tracking-widest uppercase">RESTRICTED</span>
            <h2 className="font-display font-extrabold text-xl mt-1">Daily Intelligence Report</h2>
            <p className="text-slate-400 text-xs mt-0.5">
              Royal Malaysian Customs — KLIA Air Cargo • {new Date(data.date).toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handlePrint} className="p-2 text-slate-400 hover:text-white transition" title="Print">
              <Printer className="w-4 h-4" />
            </button>
            <button onClick={handleExportJSON} className="p-2 text-slate-400 hover:text-white transition" title="Export JSON">
              <Download className="w-4 h-4" />
            </button>
            <button onClick={onClose} className="p-2 text-slate-400 hover:text-white transition ml-2" title="Close">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">

          {/* Executive Summary */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
            <h3 className="font-display font-bold text-sm uppercase tracking-wider text-slate-800 mb-3 flex items-center gap-2">
              <Activity className="w-4 h-4 text-indigo-600" />
              Executive Summary
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
              <div className="bg-white rounded-lg p-3 shadow-sm">
                <div className="text-2xl font-extrabold text-slate-900">{summary.totalFlights}</div>
                <div className="text-[10px] text-slate-500 uppercase tracking-wider">Inbound Flights</div>
              </div>
              <div className="bg-white rounded-lg p-3 shadow-sm">
                <div className="text-2xl font-extrabold text-slate-900">{summary.totalShipments}</div>
                <div className="text-[10px] text-slate-500 uppercase tracking-wider">Shipments</div>
              </div>
              <div className="bg-white rounded-lg p-3 shadow-sm">
                <div className="text-2xl font-extrabold text-red-600">RM {(summary.revenueAtRisk / 1_000_000).toFixed(2)}M</div>
                <div className="text-[10px] text-slate-500 uppercase tracking-wider">Revenue at Risk</div>
              </div>
              <div className={`rounded-lg p-3 shadow-sm ${summary.threatPosture === "ELEVATED" ? "bg-red-50" : "bg-emerald-50"}`}>
                <div className={`text-lg font-extrabold ${summary.threatPosture === "ELEVATED" ? "text-red-600" : "text-emerald-600"}`}>
                  {summary.threatPosture}
                </div>
                <div className="text-[10px] text-slate-500 uppercase tracking-wider">Threat Posture</div>
              </div>
            </div>
            <div className="mt-3 text-xs text-slate-500 text-center">
              Revenue increase yesterday: <span className="font-bold text-amber-600">+RM {(summary.revenueIncrease / 1000).toFixed(0)}K</span> •
              Watchlist matches: <span className="font-bold text-red-600">{summary.watchlistMatches}</span> •
              High-risk shipments: <span className="font-bold text-red-600">{summary.highRiskCount}</span>
            </div>
          </div>

          {/* Risk Distribution + Financial side by side */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Risk Distribution */}
            <div className="border border-slate-200 rounded-xl p-5">
              <h3 className="font-display font-bold text-sm uppercase tracking-wider text-slate-800 mb-3 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-red-500" />
                Risk Distribution
              </h3>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-red-500 inline-block"></span> RED LANE</span>
                  <span className="font-bold">{riskDistribution.redLane} ({Math.round(riskDistribution.redLane / summary.totalShipments * 100)}%)</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2">
                  <div className="bg-red-500 h-2 rounded-full" style={{ width: `${(riskDistribution.redLane / summary.totalShipments * 100)}%` }}></div>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-amber-500 inline-block"></span> INSPECT</span>
                  <span className="font-bold">{riskDistribution.inspect} ({Math.round(riskDistribution.inspect / summary.totalShipments * 100)}%)</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2">
                  <div className="bg-amber-500 h-2 rounded-full" style={{ width: `${(riskDistribution.inspect / summary.totalShipments * 100)}%` }}></div>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-emerald-500 inline-block"></span> GREEN LANE</span>
                  <span className="font-bold">{riskDistribution.greenLane} ({Math.round(riskDistribution.greenLane / summary.totalShipments * 100)}%)</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2">
                  <div className="bg-emerald-500 h-2 rounded-full" style={{ width: `${(riskDistribution.greenLane / summary.totalShipments * 100)}%` }}></div>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500">
                Average risk score: <span className="font-bold">{riskDistribution.avgScore}/100</span> •
                High-risk ratio: <span className="font-bold">{riskDistribution.highRiskPct}%</span>
              </div>
            </div>

            {/* Financial Exposure */}
            <div className="border border-slate-200 rounded-xl p-5">
              <h3 className="font-display font-bold text-sm uppercase tracking-wider text-slate-800 mb-3 flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-amber-600" />
                Financial Exposure
              </h3>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">RED LANE declared value</span>
                  <span className="font-bold">USD {financial.redDeclaredValue.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">RED LANE market value</span>
                  <span className="font-bold">USD {financial.redMarketValue.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Avg undervaluation multiple</span>
                  <span className="font-bold text-red-600">{financial.avgUndervaluation}x</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Riskiest flight</span>
                  <span className="font-bold">{financial.riskiestFlight?.flight || "N/A"} (RM {(financial.riskiestFlight?.revenueRisk || 0).toLocaleString()})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Busiest flight</span>
                  <span className="font-bold">{financial.busiestFlight}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Top Threats */}
          <div className="border border-slate-200 rounded-xl p-5">
            <h3 className="font-display font-bold text-sm uppercase tracking-wider text-slate-800 mb-3 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-500" />
              Top 5 Threats
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-slate-400 uppercase tracking-wider border-b border-slate-100">
                    <th className="pb-2 pr-3">MAWB</th>
                    <th className="pb-2 pr-3">Commodity</th>
                    <th className="pb-2 pr-3">Origin</th>
                    <th className="pb-2 pr-3">Score</th>
                    <th className="pb-2">Lane</th>
                  </tr>
                </thead>
                <tbody>
                  {topThreats.map((t, i) => (
                    <tr key={i} className="border-b border-slate-50">
                      <td className="py-2 pr-3 font-mono font-bold">{t.mawb}</td>
                      <td className="py-2 pr-3">{t.commodity}</td>
                      <td className="py-2 pr-3">{flagFor(t.origin)} {t.origin}</td>
                      <td className="py-2 pr-3 font-bold text-red-600">{t.riskScore}</td>
                      <td className="py-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          t.status === "RED LANE" ? "bg-red-100 text-red-700" :
                          t.status === "INSPECT" ? "bg-amber-100 text-amber-700" :
                          "bg-emerald-100 text-emerald-700"
                        }`}>{t.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Origin Breakdown */}
          <div className="border border-slate-200 rounded-xl p-5">
            <h3 className="font-display font-bold text-sm uppercase tracking-wider text-slate-800 mb-3 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-indigo-600" />
              Origin Risk Heat Map
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-slate-400 uppercase tracking-wider border-b border-slate-100">
                    <th className="pb-2 pr-3">Origin</th>
                    <th className="pb-2 pr-3 text-center">Count</th>
                    <th className="pb-2 pr-3 text-center">Avg Score</th>
                    <th className="pb-2 pr-3 text-center">🔴</th>
                    <th className="pb-2 pr-3 text-center">🟡</th>
                    <th className="pb-2 text-center">🟢</th>
                  </tr>
                </thead>
                <tbody>
                  {originBreakdown.map((o, i) => (
                    <tr key={i} className="border-b border-slate-50">
                      <td className="py-2 pr-3 font-bold">{o.origin}</td>
                      <td className="py-2 pr-3 text-center">{o.count}</td>
                      <td className={`py-2 pr-3 text-center font-bold ${o.avgScore >= 70 ? "text-red-600" : o.avgScore >= 40 ? "text-amber-600" : "text-emerald-600"}`}>
                        {o.avgScore}
                      </td>
                      <td className="py-2 pr-3 text-center">{o.red || "-"}</td>
                      <td className="py-2 pr-3 text-center">{o.inspect || "-"}</td>
                      <td className="py-2 text-center">{o.green || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Watchlist Status */}
          <div className="border border-slate-200 rounded-xl p-5">
            <h3 className="font-display font-bold text-sm uppercase tracking-wider text-slate-800 mb-3 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-500" />
              Watchlist ({watchlists.length} entries • {data.watchlistHits} hits today)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-slate-400 uppercase tracking-wider border-b border-slate-100">
                    <th className="pb-2 pr-3">Entity</th>
                    <th className="pb-2 pr-3">Type</th>
                    <th className="pb-2 pr-3">Threat</th>
                    <th className="pb-2">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {watchlists.map((w, i) => (
                    <tr key={i} className="border-b border-slate-50">
                      <td className="py-2 pr-3 font-bold">{w.entity}</td>
                      <td className="py-2 pr-3 text-slate-500">{w.type}</td>
                      <td className="py-2 pr-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          w.threatLevel === "High" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                        }`}>{w.threatLevel}</span>
                      </td>
                      <td className="py-2 text-slate-500">{w.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Fleet */}
          <div className="border border-slate-200 rounded-xl p-5">
            <h3 className="font-display font-bold text-sm uppercase tracking-wider text-slate-800 mb-3 flex items-center gap-2">
              <Plane className="w-4 h-4 text-indigo-600" />
              Fleet Overview
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-slate-400 uppercase tracking-wider border-b border-slate-100">
                    <th className="pb-2 pr-3">Flight</th>
                    <th className="pb-2 pr-3">Origin</th>
                    <th className="pb-2 pr-3">ETA</th>
                    <th className="pb-2 pr-3">MAWBs</th>
                    <th className="pb-2 pr-3">High-Risk</th>
                    <th className="pb-2">Revenue Risk</th>
                  </tr>
                </thead>
                <tbody>
                  {data.flights.map((f, i) => (
                    <tr key={i} className="border-b border-slate-50">
                      <td className="py-2 pr-3 font-mono font-bold">{f.flight}</td>
                      <td className="py-2 pr-3">{flagFor(f.origin)} {f.origin}</td>
                      <td className="py-2 pr-3">{f.eta}</td>
                      <td className="py-2 pr-3 text-center">{f.totalMAWB}</td>
                      <td className="py-2 pr-3 text-center">
                        {f.highRiskCount > 0 ? <span className="text-red-600 font-bold">{f.highRiskCount}</span> : "0"}
                      </td>
                      <td className="py-2">RM {f.revenueRisk.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="bg-slate-50 rounded-b-2xl p-4 border-t border-slate-200 flex justify-between items-center text-[10px] text-slate-400">
          <span>Generated by ACIP LangGraph Pipeline v2.0 • MySQL acip_db • 70 unit tests passing</span>
          <span className="font-mono">{new Date().toLocaleString("en-GB")} MYT</span>
        </div>
      </div>
    </div>
  );
}
