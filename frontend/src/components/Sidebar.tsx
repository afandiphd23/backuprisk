import React from "react";
import { useTranslation } from "react-i18next";
import { useLanguage } from "../context/LanguageContext";
import customsLogo from "@/assets/jkdm-crest.svg";
import { User } from "../types";
import { 
  LayoutDashboard, 
  Plane, 
  FileText, 
  Users, 
  ShieldAlert, 
  TrendingUp, 
  Share2, 
  Bot, 
  Settings,
  Activity,
  Globe,
  GitBranch,
  BookOpen
} from "lucide-react";

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  user?: User | null;
}

export default function Sidebar({ activeTab, setActiveTab, user }: SidebarProps) {
  const { t } = useTranslation();
  const { language, toggleLanguage } = useLanguage();

  const isSuperAdmin = user?.role === "superadmin";

  const allNavItems = [
    { id: "dashboard", label: t("sidebar.dashboard"), icon: LayoutDashboard },
    { id: "flights", label: t("sidebar.flights"), icon: Plane },
    { id: "mawb", label: t("sidebar.mawbIntelligence"), icon: FileText },
    { id: "watchlists", label: t("sidebar.watchlists"), icon: Users },
    { id: "seizures", label: t("sidebar.seizureCases"), icon: ShieldAlert },
    { id: "revenue", label: t("sidebar.revenueAnalytics"), icon: TrendingUp },
    { id: "network", label: t("sidebar.networkAnalysis"), icon: Share2 },
    { id: "copilot", label: t("sidebar.aiCopilot"), icon: Bot },
    { id: "langgraph", label: "LangGraph", icon: GitBranch },
    { id: "administration", label: t("sidebar.administration"), icon: Settings },
    { id: "fhl-parser", label: "FHL Parser", icon: FileText },
    { id: "manual", label: "Manual", icon: BookOpen },
  ];

  const navItems = isSuperAdmin
    ? allNavItems
    : allNavItems.filter(i => i.id !== "langgraph" && i.id !== "administration");

  return (
    <aside id="sidebar-container" className="w-[280px] bg-white text-slate-800 flex flex-col justify-between p-5 min-h-screen shrink-0 border-r border-slate-200">
      {/* Language Toggle — top-left before branding */}
      <div className="flex justify-end mb-2">
        <div className="flex rounded-lg border border-slate-200 overflow-hidden">
          <button
            onClick={() => language !== "ms" && toggleLanguage()}
            className={`py-1 px-2.5 text-[10px] font-bold uppercase tracking-wider transition-all ${
              language === "ms"
                ? "bg-indigo-600 text-white"
                : "bg-white text-slate-500 hover:bg-slate-50"
            }`}
          >
            BM
          </button>
          <button
            onClick={() => language !== "en" && toggleLanguage()}
            className={`py-1 px-2.5 text-[10px] font-bold uppercase tracking-wider transition-all ${
              language === "en"
                ? "bg-indigo-600 text-white"
                : "bg-white text-slate-500 hover:bg-slate-50"
            }`}
          >
            EN
          </button>
        </div>
      </div>

      {/* Royal Malaysian Customs Branding Section */}
      <div className="flex flex-col items-center pt-2 pb-6 border-b border-slate-100">
        {/* JKDM Crest Logo */}
        <div id="customs-crest-shield" className="relative w-16 h-16 mb-4 flex items-center justify-center">
          <img src={customsLogo} alt="JKDM Crest" className="w-full h-full object-contain" />
        </div>
        <h2 id="customs-title-malaysia" className="text-center font-display font-bold text-[12px] tracking-widest text-slate-800">
          {t("sidebar.customsTitle")}
        </h2>
        <h3 id="customs-subtitle-malaysia" className="text-center font-sans font-semibold text-[10px] text-slate-400 tracking-wider">
          {t("sidebar.customsSubtitle")}
        </h3>
        <a
          href="mailto:drfendiameen@kliacustoms.net"
          className="mt-2 text-[9px] font-mono text-indigo-600 hover:text-indigo-800 hover:underline transition-colors"
        >
          drfendiameen@kliacustoms.net
        </a>
      </div>

      {/* Main Navigation links */}
      <nav id="sidebar-nav-links" className="flex-1 py-6 space-y-1">
        {navItems.map((item) => {
          const IconComponent = item.icon;
          const isActive = activeTab === item.id;

          if (item.id === "manual") {
            return (
              <a
                key={item.id}
                id={`nav-${item.id}`}
                href="/MANUAL.md"
                target="_blank"
                className={`w-full flex items-center px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-all duration-150 text-slate-500 hover:bg-slate-50 hover:text-slate-900 rounded-lg`}
              >
                <BookOpen className="w-4 h-4 mr-3 shrink-0 text-slate-400" />
                <span>{item.label}</span>
              </a>
            );
          }

          return (
            <button
              key={item.id}
              id={`nav-${item.id}`}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-all duration-150 ${
                isActive
                  ? "bg-slate-900 text-white rounded-lg shadow-sm"
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-900 rounded-lg"
              }`}
            >
              <IconComponent className={`w-4 h-4 mr-3 shrink-0 ${isActive ? 'text-indigo-400' : 'text-slate-400'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Rail System operational status */}
      <div id="system-status-indicator" className="bg-slate-50 p-4 rounded-xl border border-slate-200">
        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 flex items-center">
          <Activity className="w-3.5 h-3.5 mr-1 text-emerald-500 anim-pulse" />
          {t("sidebar.systemStatus")}
        </h4>
        <div className="flex items-center space-x-2 text-xs">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
          <span className="font-semibold text-slate-700">{t("sidebar.customsEngineActive")}</span>
        </div>
        <p className="text-[9px] text-slate-400 mt-2 font-mono">
          {t("sidebar.dataLastUpdated")}<br/>
          {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} {new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false })} MYT
        </p>
      </div>
    </aside>
  );
}
