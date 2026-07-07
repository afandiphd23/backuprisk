import React from "react";
import { useTranslation } from "react-i18next";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  Plane,
  AlertTriangle,
  ShieldAlert,
  MapPin,
  DollarSign,
  FileText,
  Layers,
  CheckCircle,
  Clock,
  ExternalLink,
  Sparkles,
  ArrowUpRight
} from "lucide-react";
import { Shipment, HouseAirwayBill } from "../types";

interface ShipmentDetailModalProps {
  shipment: Shipment | null;
  onClose: () => void;
  onSelectShipment: (mawb: string) => void;
  onTriggerScan: (mawb: string) => void;
}

export default function ShipmentDetailModal({
  shipment,
  onClose,
  onSelectShipment,
  onTriggerScan,
}: ShipmentDetailModalProps) {
  const { t } = useTranslation();
  if (!shipment) return null;

  const ratio = (shipment.estMarketValue / Math.max(1, shipment.declaredValue)).toFixed(1);
  const flagMap: Record<string, string> = {
    PVG: "\u{1F1E8}\u{1F1F3}", SZX: "\u{1F1E8}\u{1F1F3}", DXB: "\u{1F1E6}\u{1F1EA}",
    SIN: "\u{1F1F8}\u{1F1EC}", HKG: "\u{1F1ED}\u{1F1F0}", NRT: "\u{1F1EF}\u{1F1F5}",
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ duration: 0.25 }}
          className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="sticky top-0 bg-white border-b border-slate-100 px-6 py-4 flex items-center justify-between z-10 rounded-t-2xl">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                shipment.status === "RED LANE" ? "bg-red-50 border border-red-200" :
                shipment.status === "INSPECT" ? "bg-amber-50 border border-amber-200" :
                "bg-emerald-50 border border-emerald-200"
              }`}>
                <FileText className={`w-5 h-5 ${
                  shipment.status === "RED LANE" ? "text-red-600" :
                  shipment.status === "INSPECT" ? "text-amber-600" :
                  "text-emerald-600"
                }`} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-indigo-600 text-sm">{shipment.mawb}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide border ${
                    shipment.status === "RED LANE"
                      ? "bg-red-50 text-red-700 border-red-200"
                      : shipment.status === "INSPECT"
                      ? "bg-amber-50 text-amber-700 border-amber-200"
                      : "bg-emerald-50 text-emerald-700 border-emerald-200"
                  }`}>
                    {shipment.status}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                  {shipment.commodity} &bull; {t("dashboard.rank")} #{shipment.rank}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4 text-slate-500" />
            </button>
          </div>

          <div className="p-6 space-y-6">
            {/* Risk Score & Flight Info Row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Risk Score */}
              <div className={`p-5 rounded-xl text-center border ${
                shipment.status === "RED LANE" ? "bg-red-50/50 border-red-200" :
                shipment.status === "INSPECT" ? "bg-amber-50/50 border-amber-200" :
                "bg-emerald-50/50 border-emerald-200"
              }`}>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  {t("modal.threatScore")}
                </span>
                <div className={`text-4xl font-display font-extrabold font-mono ${
                  shipment.status === "RED LANE" ? "text-red-600" :
                  shipment.status === "INSPECT" ? "text-amber-600" :
                  "text-emerald-600"
                }`}>
                  {shipment.riskScore}
                  <span className="text-sm font-sans text-slate-400 font-semibold">/100</span>
                </div>
              </div>

              {/* Flight Info */}
              <div className="p-5 rounded-xl bg-indigo-50/30 border border-indigo-100 flex items-center gap-4">
                <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center border border-indigo-100">
                  <Plane className="w-7 h-7 text-indigo-600 transform rotate-45" />
                </div>
                <div>
                  <span className="text-xs text-slate-400 font-semibold block">{t("modal.flight_")}</span>
                  <span className="text-lg font-bold font-mono text-slate-900">{shipment.flight}</span>
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 mt-0.5">
                    <MapPin className="w-3 h-3" />
                    {flagMap[shipment.origin] || "🌐"} {shipment.origin} → KUL
                  </div>
                </div>
              </div>

              {/* Origin Country */}
              <div className="p-5 rounded-xl bg-slate-50 border border-slate-100 text-center flex flex-col justify-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  {t("modal.originCountry")}
                </span>
                <span className="text-lg font-bold text-slate-800">{shipment.originCountry}</span>
                <span className="text-[10px] text-slate-400 font-mono mt-0.5">{shipment.hsSuggestion}</span>
              </div>
            </div>

            {/* Trade Details */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-indigo-500" />
                  {t("modal.tradePartners")}
                </h4>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between border-b border-slate-50 pb-1.5">
                    <span className="text-slate-400">{t("modal.shipperExporter")}</span>
                    <span className="font-semibold text-slate-800 text-right max-w-[200px]">{shipment.shipper}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-50 pb-1.5">
                    <span className="text-slate-400">{t("modal.consigneeImporter")}</span>
                    <span className="font-semibold text-slate-800 text-right max-w-[200px]">{shipment.consignee}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{t("modal.commodity")}</span>
                    <span className="font-semibold text-slate-800">{shipment.commodity}</span>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-indigo-500" />
                  {t("modal.valuationAnalysis")}
                </h4>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between border-b border-slate-50 pb-1.5">
                    <span className="text-slate-400">{t("modal.declaredValue_")}</span>
                    <span className="font-semibold text-slate-800 font-mono">USD {shipment.declaredValue.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-50 pb-1.5">
                    <span className="text-slate-400">{t("modal.estMarketValue")}</span>
                    <span className="font-semibold text-amber-600 font-mono">USD {shipment.estMarketValue.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{t("modal.undervaluationRatio")}</span>
                    <span className={`font-bold font-mono ${parseFloat(ratio) > 2 ? "text-red-600" : parseFloat(ratio) > 1.2 ? "text-amber-600" : "text-emerald-600"}`}>
                      {ratio}x
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Risk Factors */}
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono mb-3 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                {t("modal.riskFactorBreakdown")}
              </h4>
              <div className="space-y-2">
                {shipment.riskFactors.map((factor, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs p-2.5 bg-slate-50/70 hover:bg-slate-50 rounded-lg border border-slate-100 transition">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-red-100 text-red-600 text-[9px] font-bold flex items-center justify-center font-mono">
                        {idx + 1}
                      </span>
                      <span className="text-slate-700 font-semibold">{factor.name}</span>
                    </div>
                    <span className="text-red-500 font-mono font-bold bg-red-50 px-2 py-0.5 rounded">
                      +{factor.score}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-400 font-semibold">{t("modal.totalRiskScore")}</span>
                <span className="font-bold font-mono text-red-600 text-sm">{shipment.riskScore}/100</span>
              </div>
            </div>

            {/* AI Recommendations */}
            <div className="bg-slate-900 rounded-xl p-5 text-white space-y-3">
              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                {t("modal.aiExecutiveRecommendations")}
              </h4>
              <div className="space-y-2">
                {shipment.aiRecommendations.map((rec, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-xs text-slate-300">
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{rec}</span>
                  </div>
                ))}
              </div>

              {shipment.dynamicSummary && (
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <h5 className="text-[9px] font-bold text-indigo-400 uppercase tracking-wider font-mono">{t("modal.aiNarrativeSummary")}</h5>
                  <div className="text-xs text-slate-300 leading-relaxed space-y-2">
                    {shipment.dynamicSummary.split("\n\n").map((para, i) => (
                      <p key={i}>{para}</p>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* House Airway Bills */}
            {shipment.hawbList && shipment.hawbList.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-4">
                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono mb-3 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-indigo-500" />
                  {t("modal.associatedHawbs")} ({shipment.hawbList.length})
                </h4>
                <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1">
                  {shipment.hawbList.map((h, i) => (
                    <div key={i} className={`p-3 rounded-xl border text-[11px] ${
                      h.watchlistMatch ? "bg-amber-50/40 border-amber-300" : "bg-slate-50 border-slate-100"
                    }`}>
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="font-mono font-black text-indigo-600">HAWB: {h.hawb}</span>
                          <p className="font-bold text-slate-800 mt-0.5">{h.commodity}</p>
                          <p className="text-[9px] text-slate-500 mt-0.5 font-mono">{t("common.shipper")} {h.shipper}</p>
                          <p className="text-[9px] text-slate-500 font-mono">{t("common.consignee")} {h.consignee}</p>
                        </div>
                        <div className="text-right flex flex-col items-end shrink-0">
                          <span className="font-mono text-[10px] text-slate-600 font-bold">{h.pieces} pcs</span>
                          <span className="font-mono text-[10px] text-slate-400">{h.weight} kg</span>
                          {h.watchlistMatch && (
                            <span className="bg-amber-100 text-amber-800 border border-amber-200 text-[8px] font-mono font-extrabold px-1.5 py-0.2 rounded mt-1 uppercase">
                              {t("dashboard.watchlistHit")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => {
                  onTriggerScan(shipment.mawb);
                  onClose();
                }}
                className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-3 rounded-xl uppercase tracking-wider transition-all shadow-sm flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                {t("modal.triggerFullLangGraph")}
              </button>
              <button
                onClick={onClose}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs py-3 px-5 rounded-xl uppercase tracking-wider transition-colors"
              >
                {t("modal.close")}
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
