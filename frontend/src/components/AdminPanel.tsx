import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Settings,
  Users,
  Shield,
  Database,
  Bell,
  Activity,
  Key,
  Save,
  CheckCircle,
  RefreshCw,
  Trash2,
  Download,
  AlertTriangle
} from "lucide-react";

export default function AdminPanel({ onClearData, onBackupData, onResetData }: { onClearData?: () => void, onBackupData?: () => void, onResetData?: () => void }) {
  const { t } = useTranslation();
  const [apiEndpoint, setApiEndpoint] = useState("https://gemini.googleapis.com/v1beta");
  const [refreshInterval, setRefreshInterval] = useState("30");
  const [alertThreshold, setAlertThreshold] = useState("75");
  const [autoScan, setAutoScan] = useState(true);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [saved, setSaved] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const operators = [
    { id: "op1", name: "Officer Ahmad", role: "Senior Intelligence Analyst", status: "Active", lastSeen: "08:25 MYT" },
    { id: "op2", name: "Officer Siti", role: "Customs Inspector", status: "Active", lastSeen: "08:30 MYT" },
    { id: "op3", name: "Officer Tan", role: "Revenue Protection Lead", status: "Offline", lastSeen: "Yesterday 17:45 MYT" },
    { id: "op4", name: "Officer Kumar", role: "Watchlist Administrator", status: "Active", lastSeen: "08:28 MYT" },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h3 className="font-display font-bold text-slate-800 text-lg tracking-wide uppercase">{t("admin.adminSystemConfig")}</h3>
        <p className="text-xs text-slate-500">{t("admin.manageSystemSettings")}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* System Settings */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
          <h4 className="font-display font-bold text-slate-800 text-sm uppercase tracking-wider flex items-center gap-2">
            <Settings className="w-4 h-4 text-indigo-600" />
            {t("admin.systemConfiguration")}
          </h4>

          <div className="space-y-4">
            <div>
              <label className="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">{t("admin.geminiApiEndpoint")}</label>
              <input
                type="text"
                value={apiEndpoint}
                onChange={(e) => setApiEndpoint(e.target.value)}
                className="w-full bg-slate-50 rounded-xl border border-slate-200 p-2.5 text-xs text-slate-800 font-mono focus:ring-2 focus:ring-indigo-150 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">{t("admin.scanRefreshSec")}</label>
                <input
                  type="number"
                  value={refreshInterval}
                  onChange={(e) => setRefreshInterval(e.target.value)}
                  className="w-full bg-slate-50 rounded-xl border border-slate-200 p-2.5 text-xs text-slate-800 font-mono focus:ring-2 focus:ring-indigo-150 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">{t("admin.alertThresholdScore")}</label>
                <input
                  type="number"
                  value={alertThreshold}
                  onChange={(e) => setAlertThreshold(e.target.value)}
                  className="w-full bg-slate-50 rounded-xl border border-slate-200 p-2.5 text-xs text-slate-800 font-mono focus:ring-2 focus:ring-indigo-150 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between py-2">
              <div>
                <p className="text-xs font-semibold text-slate-700">{t("admin.autoScanInbound")}</p>
                <p className="text-[10px] text-slate-400">{t("admin.autoScanDescription")}</p>
              </div>
              <button
                onClick={() => setAutoScan(!autoScan)}
                className={`w-10 h-5 rounded-full transition-colors relative ${autoScan ? "bg-indigo-600" : "bg-slate-300"}`}
              >
                <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${autoScan ? "translate-x-5" : "translate-x-0.5"}`} />
              </button>
            </div>

            <div className="flex items-center justify-between py-2 border-t border-slate-100">
              <div>
                <p className="text-xs font-semibold text-slate-700">{t("admin.emailNotifications")}</p>
                <p className="text-[10px] text-slate-400">{t("admin.emailNotificationsDesc")}</p>
              </div>
              <button
                onClick={() => setEmailNotifications(!emailNotifications)}
                className={`w-10 h-5 rounded-full transition-colors relative ${emailNotifications ? "bg-indigo-600" : "bg-slate-300"}`}
              >
                <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${emailNotifications ? "translate-x-5" : "translate-x-0.5"}`} />
              </button>
            </div>

            <button
              onClick={handleSave}
              className={`w-full py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                saved
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-slate-900 hover:bg-slate-800 text-white"
              }`}
            >
              {saved ? (
                <>
                  <CheckCircle className="w-3.5 h-3.5" />
                  {t("admin.configurationSaved")}
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  {t("admin.saveConfiguration")}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Operator Management */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h4 className="font-display font-bold text-slate-800 text-sm uppercase tracking-wider flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              {t("admin.dutyOfficers")}
            </h4>
            <span className="bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded border border-emerald-100">
              {t("admin.nActive", { count: operators.filter((o) => o.status === "Active").length })}
            </span>
          </div>

          <div className="space-y-3">
            {operators.map((op) => (
              <div key={op.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500 to-indigo-600 flex items-center justify-center text-white text-xs font-bold shadow-inner">
                    {op.name.split(" ").map((n) => n[0]).join("")}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-800">{op.name}</p>
                    <p className="text-[10px] text-slate-400">{op.role}</p>
                  </div>
                </div>
                <div className="text-right flex items-center gap-3">
                  <div>
                    <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                      op.status === "Active" ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-500"
                    }`}>
                      {op.status === "Active" ? t("admin.active") : t("admin.offline")}
                    </span>
                    <p className="text-[9px] text-slate-400 font-mono mt-0.5">{op.lastSeen}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* API Key Status */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
          <h4 className="font-display font-bold text-slate-800 text-sm uppercase tracking-wider flex items-center gap-2">
            <Key className="w-4 h-4 text-indigo-600" />
            {t("admin.apiIntegrations")}
          </h4>

          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-semibold text-slate-700">{t("admin.geminiAiStatus")}</span>
              </div>
              <span className="text-[10px] text-emerald-600 font-bold font-mono uppercase">{t("admin.connected")}</span>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-semibold text-slate-700">{t("admin.langGraphEngineStatus")}</span>
              </div>
              <span className="text-[10px] text-emerald-600 font-bold font-mono uppercase">{t("admin.running")}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-slate-400" />
                <span className="text-xs font-semibold text-slate-700">{t("admin.watchlistDbSyncStatus")}</span>
              </div>
              <span className="text-[10px] text-slate-500 font-bold font-mono uppercase">{t("admin.manual")}</span>
            </div>
          </div>
        </div>

        {/* Data Management */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
          <h4 className="font-display font-bold text-slate-800 text-sm uppercase tracking-wider flex items-center gap-2">
            <Database className="w-4 h-4 text-indigo-600" />
            {t("admin.dataManagement", "Data Management")}
          </h4>
          <p className="text-xs text-slate-500">
            {t("admin.dataManagementDesc", "Manage mock database state, create backups, or wipe the system.")}
          </p>
          <div className="grid grid-cols-3 gap-3">
            <button
              onClick={() => onBackupData && onBackupData()}
              className="w-full py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200"
            >
              <Download className="w-3.5 h-3.5" />
              {t("admin.backupData", "Backup Data")}
            </button>
            <button
              onClick={() => onResetData && onResetData()}
              className="w-full py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Restore Data
            </button>
            <button
              onClick={() => setConfirmClear(true)}
              className="w-full py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 bg-red-50 text-red-600 hover:bg-red-100 border border-red-200"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t("admin.clearAllData", "Clear All Data")}
            </button>
          </div>

          {confirmClear && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl space-y-3 animate-in">
              <div className="flex items-center gap-2 text-red-700">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <p className="text-xs font-bold">Are you sure you want to clear all data? This cannot be undone.</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    onClearData && onClearData();
                    setConfirmClear(false);
                  }}
                  className="flex-1 py-2 rounded-lg font-bold text-xs uppercase tracking-wider bg-red-600 hover:bg-red-700 text-white transition-all"
                >
                  Yes, Clear Everything
                </button>
                <button
                  onClick={() => setConfirmClear(false)}
                  className="flex-1 py-2 rounded-lg font-bold text-xs uppercase tracking-wider bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition-all"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {/* System Audit Log */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
          <h4 className="font-display font-bold text-slate-800 text-sm uppercase tracking-wider flex items-center gap-2">
            <Activity className="w-4 h-4 text-indigo-600" />
            {t("admin.recentSystemActivity")}
          </h4>

          <div className="space-y-2 text-[11px] font-mono">
            {[
              { time: "08:30", event: "Officer Ahmad logged into KLIA Cargo Terminal", type: "info" },
              { time: "08:28", event: "FFM MH389 manifest auto-scan completed (2 MAWBs)", type: "success" },
              { time: "08:25", event: "RED LANE alert: MAWB 23212345678 flagged by LangGraph", type: "warning" },
              { time: "08:20", event: "Watchlist entity \"XYZ Sdn Bhd\" matched on consignee", type: "error" },
              { time: "08:15", event: "Gemini AI synthesis completed for 3 high-risk shipments", type: "success" },
              { time: "08:10", event: "Batch risk recalculation triggered (84 high-risk items)", type: "info" },
            ].map((log, i) => (
              <div key={i} className="flex items-start gap-2 p-2 rounded-lg hover:bg-slate-50 transition">
                <span className="text-slate-400 shrink-0 font-bold">{log.time}</span>
                <span className={`shrink-0 w-1.5 h-1.5 rounded-full mt-1 ${
                  log.type === "success" ? "bg-emerald-500" :
                  log.type === "warning" ? "bg-amber-500" :
                  log.type === "error" ? "bg-red-500" : "bg-slate-400"
                }`} />
                <span className="text-slate-600">{log.event}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
