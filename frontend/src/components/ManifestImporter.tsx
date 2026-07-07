import React, { useState, useRef } from "react";
import { useTranslation } from "react-i18next";
import { 
  UploadCloud, 
  FileText, 
  AlertTriangle, 
  CheckCircle, 
  HelpCircle,
  Copy,
  PlusCircle, 
  ArrowRight,
  Sparkles,
  Info,
  Layers,
  ChevronDown,
  Loader2,
  Building,
  User,
  ShieldAlert
} from "lucide-react";
import { motion } from "motion/react";
import { Shipment, FlightInfo, HouseAirwayBill } from "../types";
import { apiFetch } from "../services/api";

interface ManifestImporterProps {
  watchlists: any[];
  onIngestCargoManifest: (newFlight: FlightInfo, newShipments: Shipment[]) => void;
  onBindHouseManifest: (mawb: string, hawbs: HouseAirwayBill[]) => void;
  activeShipments: Shipment[];
  publicMode?: boolean;
  addToast?: (type: "success" | "error" | "info" | "warning", title: string, message: string) => void;
}

export default function ManifestImporter({ 
  watchlists, 
  onIngestCargoManifest, 
  onBindHouseManifest,
  activeShipments,
  publicMode = false,
  addToast
}: ManifestImporterProps) {
  const { t } = useTranslation();
  const [dragActive, setDragActive] = useState(false);
  const [rawText, setRawText] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const [parsedData, setParsedData] = useState<any | null>(null);
  const [processedFiles, setProcessedFiles] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{ show: boolean; type: "FFM" | "FHL" | null; data: any }>({ show: false, type: null, data: null });
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sample FFM email template (.eml)
  const FFM_TEMPLATE = `From: cargo-dispatch@malaysiaairlines.com
To: customs-cargo@customs.gov.my
Subject: Flight Manifest FFM MH389 Shanghai Pudong to KLIA
Date: Sat, 20 Jun 2026 09:30:15 +0800
Content-Type: text/plain; charset="utf-8"

FFM/1
1/MH389/22Jun26/PVG/KUL
MAW/23212345680/PVGKUL/T180K3400/MCARGO/LITHIUM CELL BATTERIES/
SHP/ANHUI ENERGY CO/PVG
CNE/XYZ SDN BHD/KUL
MAW/11234567890/PVGKUL/T45K280/MCARGO/SURGICAL TOOLS/
SHP/SHANGHAI MEDICAL SUPPLIERS/PVG
CNE/KUALA LUMPUR CLINICS GLOBAL/KUL`;

  // Sample FHL email template (.eml)
  const FHL_TEMPLATE = `From: consol-agent@sin-freight.sg
To: customs-cargo@customs.gov.my
Subject: House Manifest FHL for MAWB 23212345678 - Singapore Consol
Date: Sat, 20 Jun 2026 10:15:22 +0800
Content-Type: text/plain; charset="utf-8"

FHL/1
MBI/23212345678/SINKUL/T120K2400/MCARGO/SMART WATCHES/
HBS/HAWB-SG001/KUL/40/800/MCARGO/SMART WATCH SERIES X/
SHP/SGP WEARABLES SUPPLIERS/SIN
CNE/XYZ SDN BHD/KUL
HBS/HAWB-SG002/KUL/80/1600/MCARGO/FITNESS TRACKERS MODEL Y/
SHP/SGP SENSORS CORP/SIN
CNE/HEALTHY LIFE DISTRIBUTORS/KUL`;

  // Custom parser for .eml files containing FFM or FHL
  const handleParse = (textToParse: string) => {
    setErrorMsg("");
    setSuccessMsg("");
    
    if (!textToParse.trim()) {
      setErrorMsg(t("manifest.pleaseLoadTemplate"));
      return;
    }

    try {
      const normalized = textToParse.replace(/\r\n/g, "\n");
      const dblNewlineIndex = normalized.indexOf("\n\n");
      
      let headerSec = "";
      let bodySec = normalized;
      
      if (dblNewlineIndex !== -1) {
        headerSec = normalized.substring(0, dblNewlineIndex);
        bodySec = normalized.substring(dblNewlineIndex + 2);
      } else {
        // Fallback if raw text doesn't contain headers
        headerSec = "Subject: Direct Manifest Feed Upload";
      }

      // Parse basic EML headers
      let from = "cargo-ops@carrier-alliance.org";
      let to = "ccs-kul@customs.gov.my";
      let subject = "Cargo Manifest Transfer Transmission";
      let date = "Sat, 20 Jun 2026";

      headerSec.split("\n").forEach(line => {
        const lowerLine = line.toLowerCase();
        if (lowerLine.startsWith("from:")) {
          from = line.substring(5).trim();
        } else if (lowerLine.startsWith("to:")) {
          to = line.substring(3).trim();
        } else if (lowerLine.startsWith("subject:")) {
          subject = line.substring(8).trim();
        } else if (lowerLine.startsWith("date:")) {
          date = line.substring(5).trim();
        }
      });

      const bodyLines = bodySec.split("\n").map(l => l.trim()).filter(l => l.length > 0);
      
      // Determine Manifest Type
      let manifestType: "FFM" | "FHL" | "UNKNOWN" = "UNKNOWN";
      const containsFFM = normalized.toUpperCase().includes("FFM/") || normalized.toUpperCase().includes("FFM\n") || subject.toUpperCase().includes("FFM");
      const containsFHL = normalized.toUpperCase().includes("FHL/") || normalized.toUpperCase().includes("FHL\n") || subject.toUpperCase().includes("FHL");

      if (containsFFM) {
        manifestType = "FFM";
      } else if (containsFHL) {
        manifestType = "FHL";
      }

      if (manifestType === "UNKNOWN") {
        setErrorMsg(t("manifest.warningUnknownFormat"));
        manifestType = "FFM";
      }

      if (manifestType === "FFM") {
        let flight = "MH389";
        let flightDate = "22-Jun-2026";
        let origin = "PVG";
        let dest = "KUL";
        
        let currentMawbItem: any = null;
        const mawbItems: any[] = [];

        bodyLines.forEach(line => {
          if (line.startsWith("1/")) {
            const parts = line.split("/");
            if (parts.length >= 5) {
              flight = parts[1];
              flightDate = parts[2];
              origin = parts[3];
              dest = parts[4];
            }
          } else if (line.startsWith("MAW/")) {
            const parts = line.split("/");
            if (parts.length >= 6) {
              if (currentMawbItem) {
                mawbItems.push(currentMawbItem);
              }
              
              let pcs = 100;
              let wgt = 500;
              const pcsWgtStr = parts[3] || "";
              
              const pcsMatch = pcsWgtStr.match(/T(\d+)/i);
              if (pcsMatch) pcs = parseInt(pcsMatch[1], 10);
              
              const wgtMatch = pcsWgtStr.match(/K(\d+)/i);
              if (wgtMatch) wgt = parseInt(wgtMatch[1], 10);

              currentMawbItem = {
                mawb: parts[1],
                originDest: parts[2],
                pieces: pcs,
                weight: wgt,
                commodity: parts[5] || parts[4] || "General Cargo",
                shipper: "Unknown Shipper",
                consignee: "Unknown Consignee"
              };
            }
          } else if (line.startsWith("SHP/")) {
            const parts = line.split("/");
            if (currentMawbItem) {
              currentMawbItem.shipper = parts[1] || "Unknown Shipper";
            }
          } else if (line.startsWith("CNE/")) {
            const parts = line.split("/");
            if (currentMawbItem) {
              currentMawbItem.consignee = parts[1] || "Unknown Consignee";
            }
          }
        });

        if (currentMawbItem) {
          mawbItems.push(currentMawbItem);
        }

        // Cross reference watchlists and calculate scores
        const enhancedMawbItems = mawbItems.map(item => {
          const matchedWatchlist = watchlists.find(
            w => w.entity.toLowerCase() === item.consignee.toLowerCase() || 
                 w.entity.toLowerCase() === item.shipper.toLowerCase()
          );
          
          const watchlistMatch = !!matchedWatchlist;
          const watchlistReason = matchedWatchlist ? matchedWatchlist.reason : "";
          
          let score = 25; // base score
          const isHighRiskOrigin = ["PVG", "SZX", "DXB"].includes(origin);
          if (isHighRiskOrigin) score += 15;
          if (watchlistMatch) {
            score += matchedWatchlist.threatLevel === "High" ? 45 : 30;
          }
          if (["lithium", "valves", "watches", "luxury", "battery", "replica"].some(kw => item.commodity.toLowerCase().includes(kw))) {
            score += 20;
          }
          const riskScore = Math.min(99, score);

          return {
            ...item,
            watchlistMatch,
            watchlistReason,
            calculatedRiskScore: riskScore
          };
        });

        setParsedData({
          envelope: { from, to, subject, date },
          manifestType: "FFM",
          ffmDetails: {
            flight,
            date: flightDate,
            origin,
            dest,
            mawbItems: enhancedMawbItems
          }
        });

        setSuccessMsg(t("manifest.parsedFfmSuccess", { flight, count: enhancedMawbItems.length }));

      } else {
        // FHL Layout
        let assocMawb = "";
        let masterOriginDest = "SINKUL";
        let masterPieces = 100;
        let masterWeight = 1000;
        let masterCommodity = "Consolidated Cargo";

        let currentHawbItem: any = null;
        const hawbItems: any[] = [];

        bodyLines.forEach(line => {
          if (line.startsWith("MBI/")) {
            const parts = line.split("/");
            if (parts.length >= 6) {
              assocMawb = parts[1];
              masterOriginDest = parts[2];
              
              let pcs = 120;
              let wgt = 2400;
              const pcsWgtStr = parts[3] || "";
              const pcsMatch = pcsWgtStr.match(/T(\d+)/i);
              if (pcsMatch) pcs = parseInt(pcsMatch[1], 10);
              const wgtMatch = pcsWgtStr.match(/K(\d+)/i);
              if (wgtMatch) wgt = parseInt(wgtMatch[1], 10);

              masterPieces = pcs;
              masterWeight = wgt;
              masterCommodity = parts[5] || parts[4] || "Consolidation";
            }
          } else if (line.startsWith("HBS/")) {
            const parts = line.split("/");
            if (parts.length >= 6) {
              if (currentHawbItem) {
                hawbItems.push(currentHawbItem);
              }
              currentHawbItem = {
                hawb: parts[1],
                dest: parts[2],
                pieces: parseInt(parts[3], 10) || 10,
                weight: parseInt(parts[4], 10) || 120,
                commodity: parts[6] || parts[5] || "General Goods",
                shipper: "Unknown Shipper",
                consignee: "Unknown Consignee"
              };
            }
          } else if (line.startsWith("SHP/")) {
            const parts = line.split("/");
            if (currentHawbItem) {
              currentHawbItem.shipper = parts[1] || "Unknown Shipper";
            }
          } else if (line.startsWith("CNE/")) {
            const parts = line.split("/");
            if (currentHawbItem) {
              currentHawbItem.consignee = parts[1] || "Unknown Consignee";
            }
          }
        });

        if (currentHawbItem) {
          hawbItems.push(currentHawbItem);
        }

        const enhancedHawbs = hawbItems.map(item => {
          const matchedWatchlist = watchlists.find(
            w => w.entity.toLowerCase() === item.consignee.toLowerCase() || 
                 w.entity.toLowerCase() === item.shipper.toLowerCase()
          );
          
          return {
            ...item,
            watchlistMatch: !!matchedWatchlist,
            watchlistReason: matchedWatchlist ? matchedWatchlist.reason : ""
          };
        });

        // Extract raw category/payload rows for the FHL Parser database
        const rawFhlRows = bodyLines
          .filter(line => /^[A-Z0-9]{2,}\//.test(line))
          .map(line => {
            const sep = line.indexOf("/");
            return { category: line.substring(0, sep), payload: line.substring(sep + 1) };
          });

        setParsedData({
          envelope: { from, to, subject, date },
          manifestType: "FHL",
          fhlDetails: {
            mawb: assocMawb,
            originDest: masterOriginDest,
            pieces: masterPieces,
            weight: masterWeight,
            commodity: masterCommodity,
            hawbItems: enhancedHawbs
          },
          rawRows: rawFhlRows
        });

        setSuccessMsg(t("manifest.parsedFhlSuccess", { mawb: assocMawb, count: enhancedHawbs.length }));
      }

    } catch (e: any) {
      console.error(e);
      setErrorMsg(t("manifest.failedToParse"));
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const processMultipleFiles = async (files: File[]) => {
    // Check for duplicates
    const newFiles = files.filter(f => !processedFiles.has(f.name));
    if (newFiles.length === 0) {
      setErrorMsg(t("manifest.duplicateFile") || "Fail ini telah diproses sebelum ini");
      return;
    }
    if (newFiles.length < files.length) {
      setErrorMsg(`${files.length - newFiles.length} fail digugurkan (duplikat)`);
    }
    
    let allText = rawText ? rawText + "\n\n" : "";
    
    for (const file of newFiles) {
      const text = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = (event) => resolve(event.target?.result as string);
        reader.readAsText(file);
      });
      allText += text + "\n\n";
    }
    
    // Track processed files
    setProcessedFiles(prev => {
      const newSet = new Set(prev);
      newFiles.forEach(f => newSet.add(f.name));
      return newSet;
    });
    
    const combinedText = allText.trim();
    setRawText(combinedText);
    handleParse(combinedText);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const files = Array.from(e.dataTransfer.files).filter(f => f.name.endsWith(".eml"));
      if (files.length === 0) {
        setErrorMsg(t("manifest.invalidFileFormat"));
        return;
      }
      await processMultipleFiles(files);
    }
  };

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files).filter(f => f.name.endsWith(".eml"));
      if (files.length === 0) {
        setErrorMsg(t("manifest.pleaseUploadEml"));
        return;
      }
      await processMultipleFiles(files);
      // Reset input so the same files can be selected again if needed
      e.target.value = '';
    }
  };

  // Triggering the Ingestion into parent state
  const handleIngestFFM = async () => {
    if (!parsedData || parsedData.manifestType !== "FFM") return;
    
    const details = parsedData.ffmDetails;
    
    // Show confirmation dialog
    setConfirmDialog({
      show: true,
      type: "FFM",
      data: {
        flight: details.flight,
        mawbCount: details.mawbItems.length,
        origin: details.origin
      }
    });
  };

  const confirmIngestFFM = async () => {
    if (!parsedData || parsedData.manifestType !== "FFM") return;
    
    const details = parsedData.ffmDetails;
    const newFlight: FlightInfo = {
      flight: details.flight,
      origin: details.origin,
      dest: details.dest,
      totalMAWB: details.mawbItems.length,
      highRiskCount: details.mawbItems.filter((i: any) => i.calculatedRiskScore >= 75).length,
      watchlistHits: details.mawbItems.filter((i: any) => i.watchlistMatch).length,
      revenueRisk: details.mawbItems.reduce((acc: number, item: any) => acc + (item.calculatedRiskScore > 70 ? 220000 : 40000), 0),
      recommendedExam: details.mawbItems.filter((i: any) => i.calculatedRiskScore >= 80).length,
      eta: "16:45 MYT",
      terminal: "KLIA Cargo Terminal 1"
    };

    const newShipments: Shipment[] = details.mawbItems.map((item: any, idx: number) => {
      const isRed = item.calculatedRiskScore >= 85;
      const isInspect = item.calculatedRiskScore >= 60 && !isRed;
      const status: "RED LANE" | "INSPECT" | "GREEN LANE" = isRed ? "RED LANE" : (isInspect ? "INSPECT" : "GREEN LANE");

      const riskFactors = [
        { name: item.watchlistMatch ? "Registered Threat Entity" : "General Customs Profile", score: item.watchlistMatch ? 40 : 15 }
      ];
      if (item.commodity.toLowerCase().includes("battery") || item.commodity.toLowerCase().includes("lithium")) {
        riskFactors.push({ name: "Hazardous Materials Declaration", score: 25 });
      }
      if (["PVG", "SZX"].includes(details.origin)) {
        riskFactors.push({ name: "Trade Corridor Surcharges", score: 12 });
      }

      return {
        id: `ingested-${Date.now()}-${idx}`,
        rank: idx + 1,
        mawb: item.mawb,
        flight: details.flight,
        origin: details.origin,
        originCountry: details.origin === "PVG" ? "China" : "Overseas",
        commodity: item.commodity,
        riskScore: item.calculatedRiskScore,
        status,
        shipper: item.shipper,
        consignee: item.consignee,
        declaredValue: isRed ? 8000 : 25000,
        estMarketValue: isRed ? 36000 : 28000,
        hsSuggestion: isRed ? "8507.60.00" : "8471.30.10",
        riskFactors,
        aiRecommendations: isRed 
          ? ["Execute physical unpacking examination", "Check for Lithium fire containment standards", "Verify importer tax profile"]
          : ["Automated lane permission audit", "Assess standard customs tariff compliance"]
      };
    });

    setConfirmDialog({ show: false, type: null, data: null });
    setIsLoading(true);
    
    if (publicMode) {
      try {
        const response = await apiFetch("/api/ingest-manifest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ flight: newFlight, shipments: newShipments })
        });
        if (response.ok) {
          const msg = `Berjaya mengimport Penerbangan ${details.flight} dan ${newShipments.length} MAWB ke dalam sistem!`;
          setSuccessMsg(msg);
          addToast?.("success", "Import Berjaya", msg);
        } else {
          const msg = "Gagal mengimport manifest ke sistem";
          setErrorMsg(msg);
          addToast?.("error", "Import Gagal", msg);
        }
      } catch (error) {
        const msg = "Gagal menyambung ke server";
        setErrorMsg(msg);
        addToast?.("error", "Ralat Rangkaian", msg);
      }
    } else {
      onIngestCargoManifest(newFlight, newShipments);
      const msg = t("manifest.ingestedFfmSuccess", { flight: details.flight, count: newShipments.length });
      setSuccessMsg(msg);
      addToast?.("success", "Import Berjaya", msg);
    }
    setIsLoading(false);
  };

  const handleBindFHL = async () => {
    if (!parsedData || parsedData.manifestType !== "FHL") return;
    const details = parsedData.fhlDetails;
    
    // Show confirmation dialog
    setConfirmDialog({
      show: true,
      type: "FHL",
      data: {
        mawb: details.mawb,
        hawbCount: details.hawbItems.length
      }
    });
  };

  const confirmBindFHL = async () => {
    if (!parsedData || parsedData.manifestType !== "FHL") return;
    const details = parsedData.fhlDetails;
    
    // Bind house bills
    const hawbs: HouseAirwayBill[] = details.hawbItems.map((item: any) => ({
      hawb: item.hawb,
      pieces: item.pieces,
      weight: item.weight,
      commodity: item.commodity,
      shipper: item.shipper,
      consignee: item.consignee,
      watchlistMatch: item.watchlistMatch,
      watchlistReason: item.watchlistReason
    }));

    setConfirmDialog({ show: false, type: null, data: null });
    setIsLoading(true);

    // Save raw FHL rows to the FHL Parser database so the companion app can display them
    const rawRows = parsedData.rawRows || [];
    if (rawRows.length > 0) {
      try {
        await apiFetch("/api/fhl", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(rawRows)
        });
      } catch {
        // Non-blocking — FHL parser sync is secondary
      }
    }
    
    if (publicMode) {
      try {
        const response = await apiFetch("/api/bind-hawb", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mawb: details.mawb, hawbs })
        });
        if (response.ok) {
          const msg = `Berjaya mengikat ${hawbs.length} HAWB ke MAWB ${details.mawb}!`;
          setSuccessMsg(msg);
          addToast?.("success", "Ikat Berjaya", msg);
        } else {
          const msg = "Gagal mengikat HAWB ke sistem";
          setErrorMsg(msg);
          addToast?.("error", "Ikat Gagal", msg);
        }
      } catch (error) {
        const msg = "Gagal menyambung ke server";
        setErrorMsg(msg);
        addToast?.("error", "Ralat Rangkaian", msg);
      }
    } else {
      onBindHouseManifest(details.mawb, hawbs);
      const msg = t("manifest.boundFhlSuccess", { count: hawbs.length, mawb: details.mawb });
      setSuccessMsg(msg);
      addToast?.("success", "Ikat Berjaya", msg);
    }
    setIsLoading(false);
  };

  const getLoadSampleButton = (type: "FFM" | "FHL") => {
    return (
      <button
        onClick={() => {
          const templ = type === "FFM" ? FFM_TEMPLATE : FHL_TEMPLATE;
          setRawText(templ);
          handleParse(templ);
        }}
        className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded px-2.5 py-1 transition font-bold uppercase tracking-wider font-mono flex items-center gap-1 shrink-0"
      >
        <Sparkles className="w-3 h-3 text-indigo-500 fill-current" />
        {type === "FFM" ? t("manifest.loadFfmEml") : t("manifest.loadFhlEml")}
      </button>
    );
  };

  return (
    <div className="space-y-6">
      
      {/* Confirmation Dialog */}
      {confirmDialog.show && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full mx-4 shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <h3 className="font-display font-bold text-lg text-slate-900">Sahkan Import</h3>
            </div>
            <p className="text-sm text-slate-600 mb-6">
              {confirmDialog.type === "FFM" ? (
                <>Anda akan mengimport <strong>Penerbangan {confirmDialog.data.flight}</strong> dengan <strong>{confirmDialog.data.mawbCount} MAWB</strong> dari {confirmDialog.data.origin} ke dalam sistem.</>
              ) : (
                <>Anda akan mengikat <strong>{confirmDialog.data.hawbCount} HAWB</strong> ke MAWB <strong>{confirmDialog.data.mawb}</strong>.</>
              )}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmDialog({ show: false, type: null, data: null })}
                className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-700 font-semibold text-sm rounded-xl hover:bg-slate-50 transition-colors"
              >
                Batal
              </button>
              <button
                onClick={confirmDialog.type === "FFM" ? confirmIngestFFM : confirmBindFHL}
                className="flex-1 px-4 py-2.5 bg-indigo-600 text-white font-semibold text-sm rounded-xl hover:bg-indigo-700 transition-colors"
              >
                Ya, Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Title block */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 relative overflow-hidden shadow-md">
        <div className="absolute right-0 top-0 opacity-10 pointer-events-none scale-150">
          <UploadCloud className="w-64 h-64" />
        </div>
        <div className="max-w-2xl space-y-2 relative z-10">
          <span className="bg-indigo-500/20 text-indigo-300 text-[10px] font-bold tracking-widest px-2.5 py-1 rounded border border-indigo-400/20 uppercase font-mono">
            {t("manifest.customsImportInboundGate")}
          </span>
          <h3 className="font-display font-extrabold text-2xl tracking-tight">{t("manifest.iataCargoImpManifest")}</h3>
          <p className="text-slate-300 text-xs leading-relaxed">
            {t("manifest.uploadEmailFiles")}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        
        {/* Left Hand: Upload & Editor Area */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-slate-800 uppercase tracking-wider text-xs">
                {t("manifest.selectManifestFile")}
              </h4>
              <div className="flex gap-1.5 overflow-x-auto">
                {getLoadSampleButton("FFM")}
                {getLoadSampleButton("FHL")}
              </div>
            </div>

            {/* Drag & Drop uploader zone */}
            <div 
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`p-6 border-2 border-dashed rounded-xl flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-200 min-h-[140px] relative ${
                dragActive 
                  ? "border-indigo-600 bg-indigo-50/40 relative scale-[0.99] shadow-inner" 
                  : "border-slate-300 hover:border-indigo-400 bg-slate-50/30 hover:bg-slate-50/70"
              }`}
            >
              <input 
                ref={fileInputRef}
                type="file" 
                multiple
                accept=".eml"
                onChange={handleFileInput}
                className="hidden" 
              />
              <UploadCloud className="w-10 h-10 text-slate-400 mb-2 animate-bounce" />
              <p className="text-xs font-bold text-slate-700">{t("manifest.dragDropEml")}</p>
              <p className="text-[10px] text-slate-400 mt-1">{t("manifest.orClick")}</p>
            </div>

            {/* EML Raw Code editor textfield */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-[10px] text-slate-400 font-bold uppercase tracking-widest font-mono">
                <span>{t("manifest.emailStreamPayload")}</span>
                <span className="text-indigo-600 font-bold">{t("manifest.iataCargoImpStandard")}</span>
              </div>
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                rows={10}
                placeholder="From: flight-ops@carrier.com&#10;To: customscargo@gov.my&#10;Subject: FFM Manifest...&#10;&#10;FFM/1&#10;..."
                className="w-full bg-slate-900 text-slate-200 rounded-xl p-3.5 text-xs font-mono font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none focus:border-indigo-500 leading-normal shadow-inner"
              />
            </div>

            <div className="flex gap-2 justify-end">
              <button
                onClick={() => {
                  setRawText("");
                  setParsedData(null);
                  setErrorMsg("");
                  setSuccessMsg("");
                }}
                className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-700 uppercase"
              >
                {t("manifest.clear")}
              </button>
              <button
                onClick={() => handleParse(rawText)}
                className="px-5 py-2 text-xs font-extrabold text-white bg-slate-900 hover:bg-slate-800 rounded-xl uppercase tracking-wider shadow-sm flex items-center justify-center gap-1"
              >
                {t("manifest.triggerIntelligenceParser")}
              </button>
            </div>
          </div>

          {/* Feedback alerts */}
          {errorMsg && (
            <div className="bg-red-50 text-red-700 border border-red-200 rounded-xl p-4 flex items-start gap-2.5 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-500 mt-0.5" />
              <div>
                <p className="font-bold">{t("manifest.parsingInvalidation")}</p>
                <p className="mt-0.5">{errorMsg}</p>
              </div>
            </div>
          )}

          {successMsg && (
            <div className="bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl p-4 flex items-start gap-2.5 text-xs">
              <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
              <div>
                <p className="font-bold">{t("manifest.gatewayAcknowledged")}</p>
                <p className="mt-0.5">{successMsg}</p>
              </div>
            </div>
          )}
        </div>

        {/* Right Hand: Interactive Parsed Results Display Workspace */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6 min-h-[480px] flex flex-col">
          {!parsedData ? (
            <div className="flex-1 flex flex-col justify-center items-center text-center p-6 bg-slate-50 border border-dashed rounded-xl border-slate-200">
              <FileText className="w-12 h-12 text-slate-300 mb-2.5" />
              <p className="text-xs font-bold text-slate-600 uppercase tracking-widest font-mono">{t("manifest.awaitingParsedManifest")}</p>
              <p className="text-[11px] text-slate-400 mt-1 max-w-[280px] leading-relaxed">
                {t("manifest.clickSampleButtons")}
              </p>
            </div>
          ) : (
            <motion.div 
              initial={{ opacity: 0, y: 5 }} 
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6 flex-1 flex flex-col"
            >
              
              {/* E-Mail Envelope Section */}
              <div className="bg-slate-50 hover:bg-slate-100/70 transition p-4 rounded-xl border border-slate-150 space-y-2 text-xs">
                <span className="bg-slate-200 text-slate-600 text-[9px] font-bold px-2 py-0.5 rounded tracking-wide font-mono uppercase">
                  {t("manifest.smtpEnvelopeDetails")}
                </span>
                <div className="grid grid-cols-2 gap-y-2 text-slate-600 font-medium">
                  <p><span className="text-slate-400 font-bold mr-1">{t("manifest.sender")}</span> {parsedData.envelope.from}</p>
                  <p><span className="text-slate-400 font-bold mr-1">{t("manifest.recipient")}</span> {parsedData.envelope.to}</p>
                  <p className="col-span-2"><span className="text-slate-400 font-bold mr-1">{t("manifest.subject")}</span> {parsedData.envelope.subject}</p>
                  <p className="col-span-2"><span className="text-slate-400 font-bold mr-1">{t("manifest.dateSignature")}</span> {parsedData.envelope.date}</p>
                </div>
              </div>

              {/* Parsed Structure Header depending on FFM/FHL */}
              {parsedData.manifestType === "FFM" && (
                <div className="space-y-4 flex-1 flex flex-col justify-between">
                  <div className="space-y-3.5">
                    
                    {/* Header */}
                    <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                      <div>
                        <span className="bg-indigo-50 text-indigo-700 text-[9px] font-extrabold px-2 py-0.5 rounded tracking-wider uppercase font-mono">
                          {t("manifest.iataFfmParsed")}
                        </span>
                        <h4 className="text-base font-display font-extrabold text-slate-800 mt-1">
                          {t("manifest.flightInbound")} <span className="text-indigo-600">{parsedData.ffmDetails.flight}</span>
                        </h4>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-slate-400 font-mono tracking-wide font-semibold block uppercase">{t("manifest.originTerminal")}</span>
                        <span className="text-xs font-extrabold text-slate-700 font-mono">{parsedData.ffmDetails.origin} {t("manifest.terminal")}</span>
                      </div>
                    </div>

                    {/* Master Airway Bills Extracted list */}
                    <div className="space-y-3 max-h-[220px] overflow-y-auto pr-1">
                      <p className="text-[10px] text-slate-400 uppercase tracking-widest font-mono font-bold">
                        {t("manifest.extractedMasterBills")} ({parsedData.ffmDetails.mawbItems.length})
                      </p>
                      
                      {parsedData.ffmDetails.mawbItems.map((item: any, i: number) => {
                        const alreadyExists = activeShipments.some(s => s.mawb === item.mawb);
                        return (
                          <div 
                            key={i} 
                            className={`p-3.5 rounded-xl border relative ${
                              item.watchlistMatch 
                                ? "bg-red-50/20 border-red-200" 
                                : "bg-slate-50/30 border-slate-200 hover:border-slate-300"
                            }`}
                          >
                            <div className="flex justify-between items-start">
                              <div>
                                <span className="text-[10px] font-mono font-bold text-indigo-600 hover:underline">
                                  {item.mawb}
                                </span>
                                <h5 className="text-xs font-bold text-slate-800 mt-0.5">{item.commodity}</h5>
                                <p className="text-[10px] text-slate-400 mt-0.5 font-mono">{t("common.shipper")} {item.shipper}</p>
                                <p className="text-[10px] text-slate-400 font-mono">{t("common.consignee")} {item.consignee}</p>
                              </div>
                              <div className="text-right flex flex-col items-end gap-1.5">
                                <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono font-bold ${
                                  item.calculatedRiskScore >= 80 
                                    ? "bg-red-500 text-white" 
                                    : "bg-orange-400 text-white"
                                }`}>
                                  {t("manifest.risk_")} {item.calculatedRiskScore}
                                </span>
                                <span className="text-[9px] text-slate-400 block font-mono">{item.pieces} {t("manifest.piecesSuffix")} / {item.weight} {t("manifest.weightSuffix")}</span>
                              </div>
                            </div>
                            
                            {/* Watchlist hits or alert badges */}
                            {item.watchlistMatch && (
                              <div className="mt-2.5 p-2 bg-red-100/50 border border-red-200 rounded-lg flex items-center justify-between text-[10px] text-red-800">
                                <span className="font-semibold flex items-center gap-1">
                                  <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
                                  Watchlist Match! Entity: {item.consignee}
                                </span>
                                <span className="bg-red-100 text-red-700 px-1.5 py-0.2 rounded font-bold font-mono tracking-wide uppercase">
                                  {t("manifest.threatFlag")}
                                </span>
                              </div>
                            )}

                            {alreadyExists && (
                              <div className="absolute top-2.5 right-[85px] bg-sky-50 text-sky-700 border border-sky-100 text-[8px] font-mono font-bold uppercase px-1.5 py-0.2 rounded">
                                {t("manifest.alreadyIngested")}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100">
                    <button
                      onClick={handleIngestFFM}
                      disabled={isLoading}
                      className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs py-3 rounded-xl block text-center uppercase tracking-wider transition-all duration-150 transform hover:-translate-y-0.5 shadow-md shadow-indigo-650/10 hover:shadow-indigo-650/20 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none flex items-center justify-center gap-2"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Memproses...
                        </>
                      ) : (
                        t("manifest.ingestFlightMawbs")
                      )}
                    </button>
                  </div>
                </div>
              )}

              {parsedData.manifestType === "FHL" && (
                <div className="space-y-4 flex-1 flex flex-col justify-between">
                  <div className="space-y-3.5">
                    
                    {/* Header */}
                    <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                      <div>
                        <span className="bg-emerald-50 text-emerald-800 text-[9px] font-extrabold px-2 py-0.5 rounded tracking-wider uppercase font-mono">
                          {t("manifest.iataFhlParsed")}
                        </span>
                        <h4 className="text-sm font-display font-bold text-slate-800 mt-1 uppercase">
                          {t("manifest.houseManifestConsolidation")} <span className="text-emerald-700 font-mono font-bold block mt-1.5">{parsedData.fhlDetails.mawb}</span>
                        </h4>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-slate-400 font-mono tracking-wide font-semibold block uppercase">{t("manifest.associatedMasterAwb")}</span>
                        <span className="text-xs font-mono font-extrabold text-emerald-700 font-bold block">{parsedData.fhlDetails.pieces} {t("manifest.piecesSuffix")} / {parsedData.fhlDetails.weight} {t("manifest.weightSuffix")}</span>
                      </div>
                    </div>

                    {/* House Airway Bills extracted list */}
                    <div className="space-y-3 max-h-[220px] overflow-y-auto pr-1">
                      <p className="text-[10px] text-slate-400 uppercase tracking-widest font-mono font-semibold">
                        {t("manifest.extractedHouseBills")} ({parsedData.fhlDetails.hawbItems.length})
                      </p>
                      
                      {parsedData.fhlDetails.hawbItems.map((item: any, i: number) => (
                        <div 
                          key={i} 
                          className={`p-3.5 rounded-xl border relative ${
                            item.watchlistMatch 
                              ? "bg-amber-50/20 border-amber-300" 
                              : "bg-slate-50/40 border-slate-150 hover:border-slate-200"
                          }`}
                        >
                          <div className="flex justify-between items-start text-xs">
                            <div className="space-y-1">
                              <span className="bg-slate-100 text-slate-700 font-mono text-[9px] px-1.5 py-0.5 rounded font-black">
                                HAWB: {item.hawb}
                              </span>
                              <h5 className="font-bold text-slate-800">{item.commodity}</h5>
                              <p className="text-[10px] text-slate-400 font-mono">{t("common.shipper")} {item.shipper}</p>
                              <p className="text-[10px] text-slate-400 font-mono">{t("common.consignee")} {item.consignee}</p>
                            </div>
                            <div className="text-right">
                              <span className="text-[10px] font-mono text-slate-500 font-bold block">{item.pieces} {t("manifest.piecesSuffix")}</span>
                              <span className="text-[10px] font-mono text-slate-500 block">{item.weight} {t("manifest.weightSuffix")}</span>
                              <span className="bg-slate-100 text-slate-600 text-[8px] font-mono font-extrabold px-1.5 py-0.2 rounded mt-1 inline-block uppercase">{item.dest}</span>
                            </div>
                          </div>

                          {/* Watchlist hits */}
                          {item.watchlistMatch && (
                            <div className="mt-2.5 p-2 bg-amber-100/50 border border-amber-200 rounded-lg text-[10px] text-amber-900 font-medium flex items-center gap-1">
                              <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>Entity matches watchlist: {item.consignee} &mdash; {item.watchlistReason}</span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 space-y-2">
                    <div className="text-[10px] text-slate-400 italic text-center font-semibold mb-1 block">
                      {t("manifest.targetAirwayBill")}
                    </div>
                    <button
                      onClick={handleBindFHL}
                      disabled={isLoading}
                      className="w-full bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs py-3 rounded-xl block text-center uppercase tracking-wider transition-all duration-150 transform hover:-translate-y-0.5 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none flex items-center justify-center gap-2"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Memproses...
                        </>
                      ) : (
                        t("manifest.bindHawbManifest")
                      )}
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}
