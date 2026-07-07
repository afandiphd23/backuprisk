import React from "react";
import { useTranslation } from "react-i18next";
import { Search, Filter, X } from "lucide-react";
import { Shipment } from "../types";

interface SearchBarProps {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  riskFilter: string;
  setRiskFilter: (f: string) => void;
  originFilter: string;
  setOriginFilter: (f: string) => void;
  statusFilter: string;
  setStatusFilter: (f: string) => void;
  shipments: Shipment[];
}

export default function SearchBar({
  searchQuery,
  setSearchQuery,
  riskFilter,
  setRiskFilter,
  originFilter,
  setOriginFilter,
  statusFilter,
  setStatusFilter,
  shipments,
}: SearchBarProps) {
  const { t } = useTranslation();
  const origins = Array.from(new Set(shipments.map((s) => s.origin)));
  const hasFilters = riskFilter !== "all" || originFilter !== "all" || statusFilter !== "all" || searchQuery.trim() !== "";

  const clearAll = () => {
    setSearchQuery("");
    setRiskFilter("all");
    setOriginFilter("all");
    setStatusFilter("all");
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col md:flex-row gap-3 items-start md:items-center">
      {/* Search Input */}
      <div className="relative flex-1 min-w-0 w-full">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          placeholder={t("search.searchPlaceholder")}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-slate-50 rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-150 focus:border-indigo-500 focus:outline-none"
        />
      </div>

      {/* Filter Controls */}
      <div className="flex gap-2 items-center flex-wrap">
        {/* Risk Level */}
        <select
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value)}
          className="bg-slate-50 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700 focus:ring-2 focus:ring-indigo-150 focus:border-indigo-500 focus:outline-none"
        >
          <option value="all">{t("search.allRisk")}</option>
          <option value="high">{t("search.highRisk70100")}</option>
          <option value="medium">{t("search.mediumRisk4069")}</option>
          <option value="low">{t("search.lowRisk039")}</option>
        </select>

        {/* Origin */}
        <select
          value={originFilter}
          onChange={(e) => setOriginFilter(e.target.value)}
          className="bg-slate-50 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700 focus:ring-2 focus:ring-indigo-150 focus:border-indigo-500 focus:outline-none"
        >
          <option value="all">{t("search.allOrigins")}</option>
          {origins.map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>

        {/* Status */}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-slate-50 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700 focus:ring-2 focus:ring-indigo-150 focus:border-indigo-500 focus:outline-none"
        >
          <option value="all">{t("search.allStatus")}</option>
          <option value="RED LANE">{t("search.redLane")}</option>
          <option value="INSPECT">{t("search.inspect")}</option>
          <option value="GREEN LANE">{t("search.greenLane")}</option>
        </select>

        {/* Clear Filters */}
        {hasFilters && (
          <button
            onClick={clearAll}
            className="flex items-center gap-1 text-[10px] text-red-500 hover:text-red-700 font-bold uppercase transition"
          >
            <X className="w-3 h-3" />
            {t("search.clear")}
          </button>
        )}
      </div>
    </div>
  );
}
