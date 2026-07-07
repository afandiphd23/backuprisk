import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, FileText, Table, ChevronDown } from "lucide-react";
import { Shipment } from "../types";

interface ExportButtonProps {
  shipments: Shipment[];
}

export default function ExportButton({ shipments }: ExportButtonProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  const exportCSV = () => {
    const headers = [
      t("dashboard.rank"), t("dashboard.mawbCode"), t("dashboard.flight"), t("dashboard.origin"),
      t("modal.originCountry"), t("dashboard.commodityClass"),
      t("dashboard.threatScore"), t("dashboard.customsLane"),
      t("dashboard.shipperExporter"), t("dashboard.consigneeImporter"),
      "Declared Value (USD)", "Est Market Value (USD)", t("dashboard.hsSuggestion"), "Risk Factors"
    ];

    const rows = shipments.map((s) => [
      s.rank,
      s.mawb,
      s.flight,
      s.origin,
      s.originCountry,
      s.commodity,
      s.riskScore,
      s.status,
      `"${s.shipper}"`,
      `"${s.consignee}"`,
      s.declaredValue,
      s.estMarketValue,
      s.hsSuggestion,
      `"${s.riskFactors.map((r) => `${r.name} (+${r.score})`).join("; ")}"`,
    ]);

    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `acip_shipments_export_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setOpen(false);
  };

  const exportJSON = () => {
    const json = JSON.stringify(shipments, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `acip_shipments_export_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setOpen(false);
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-200 transition-colors uppercase tracking-wider"
      >
        <Download className="w-3.5 h-3.5" />
        {t("export.export")}
        <ChevronDown className="w-3 h-3" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-1 z-40 bg-white border border-slate-200 rounded-xl shadow-lg py-1 min-w-[160px]">
            <button
              onClick={exportCSV}
              className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 font-semibold transition"
            >
              <Table className="w-3.5 h-3.5 text-emerald-500" />
              {t("export.exportAsCsv")}
            </button>
            <button
              onClick={exportJSON}
              className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 font-semibold transition"
            >
              <FileText className="w-3.5 h-3.5 text-indigo-500" />
              {t("export.exportAsJson")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
