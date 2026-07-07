import React from "react";
import { useTranslation } from "react-i18next";
import { 
  Database, 
  Search, 
  Route, 
  DollarSign, 
  Cpu, 
  CheckCircle2,
  Clock,
  Terminal,
  Activity,
  ChevronRight
} from "lucide-react";
import { LangGraphNodeTrace } from "../types";

interface LangGraphVisualizerProps {
  nodes: LangGraphNodeTrace[];
  selectedNodeId: string | null;
  setSelectedNodeId: (id: string | null) => void;
}

export default function LangGraphVisualizer({
  nodes,
  selectedNodeId,
  setSelectedNodeId,
}: LangGraphVisualizerProps) {
  const { t } = useTranslation();

  const getNodeIcon = (nodeId: string) => {
    switch (nodeId) {
      case "ingest": return Database;
      case "watchlists": return Search;
      case "route": return Route;
      case "valuation": return DollarSign;
      case "synthesizer": return Cpu;
      default: return Activity;
    }
  };

  const getStatusColor = (status: string, isActive: boolean) => {
    if (isActive) {
      return "border-indigo-500 bg-indigo-50/50 shadow-md shadow-indigo-500/10 ring-4 ring-indigo-500/10";
    }
    switch (status) {
      case "completed":
        return "border-emerald-200 bg-gradient-to-br from-white to-emerald-50/50 hover:border-emerald-300 shadow-sm";
      case "running":
        return "border-indigo-300 bg-indigo-50 animate-pulse shadow-sm";
      case "failed":
        return "border-red-300 bg-red-50 shadow-sm";
      default:
        return "border-slate-200 bg-white hover:border-slate-300 shadow-sm";
    }
  };

  const getBadgeColor = (status: string) => {
    switch (status) {
      case "completed": return "bg-emerald-100/80 text-emerald-700 border border-emerald-200/50";
      case "running": return "bg-indigo-100/80 text-indigo-700 border border-indigo-200/50";
      case "failed": return "bg-red-100 text-red-800 border border-red-200/50";
      default: return "bg-slate-100 text-slate-500 border border-slate-200";
    }
  };

  const activeNode = nodes.find(n => n.id === selectedNodeId) || nodes[nodes.length - 1];

  return (
    <div id="langgraph-analytics-card">
      {/* Visual State Node Network Grid */}
      <div id="nodes-network-container" className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-6 items-stretch relative">
        {nodes.map((node, index) => {
          const NodeIcon = getNodeIcon(node.id);
          const isSelected = selectedNodeId === node.id;
          const statusStyles = getStatusColor(node.status, isSelected);

          return (
            <div key={node.id} className="relative flex">
              {/* Single Node Card */}
              <div
                id={`flow-node-${node.id}`}
                onClick={() => setSelectedNodeId(node.id)}
                className={`w-full cursor-pointer p-4 rounded-xl border-2 transition-all duration-300 flex flex-col justify-between relative z-10 hover:-translate-y-0.5 hover:shadow-md ${statusStyles}`}
              >
                {/* Node Label & Index */}
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-[10px] font-mono font-bold text-slate-400 tracking-wider whitespace-nowrap">
                    {t("langgraph.node", "NODE")} {(index + 1).toString().padStart(2, "0")}
                  </span>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-md font-bold uppercase whitespace-nowrap shrink-0 ${getBadgeColor(node.status)}`}>
                    {t(`langgraph.${node.status}`, node.status)}
                  </span>
                </div>

                {/* Node Icon and Label text */}
                <div className="flex items-center gap-3 mb-4 mt-auto">
                  <div className={`p-2 rounded-lg shrink-0 ${
                    node.status === "completed" ? "bg-emerald-500/10 text-emerald-600" : 
                    node.status === "running" ? "bg-indigo-500/10 text-indigo-600" :
                    "bg-slate-100 text-slate-500"
                  }`}>
                    <NodeIcon className="w-4 h-4" />
                  </div>
                  <span className="text-[11px] font-bold leading-tight font-display text-slate-800 line-clamp-2" title={node.label}>
                    {node.label}
                  </span>
                </div>

                {/* Node Time stamp / metrics */}
                <div className="flex justify-between items-center pt-2.5 border-t border-slate-100/80 text-[10px] text-slate-400 mt-auto">
                  <span className="flex items-center font-mono font-medium">
                    <Clock className="w-3 h-3 mr-1 text-slate-400" />
                    {node.elapsedMs}ms
                  </span>
                  {node.status === "completed" && (
                     <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                  )}
                </div>
              </div>

              {/* Transition arrow link (not for final element) */}
              {index < nodes.length - 1 && (
                <div className="hidden md:flex justify-center items-center pointer-events-none absolute top-1/2 -right-4 -translate-y-1/2 z-0 w-4">
                  <ChevronRight className="w-5 h-5 text-slate-300 stroke-[3]" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Selected Node Details and Logging Inspector */}
      {activeNode && (
        <div id="node-detailed-console" className="bg-[#0f172a] text-slate-100 rounded-xl overflow-hidden shadow-inner border border-slate-800">
          {/* Node Terminal Header */}
          <div className="bg-[#1e293b] px-4 py-2 flex items-center justify-between border-b border-[#0f172a]">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold text-sky-400">
              <Terminal className="w-4 h-4 text-emerald-400 animate-pulse" />
              <span>{t("langgraph.stateAuditLog")} <span className="text-white font-sans">{activeNode.label}</span></span>
            </div>
            <div className="flex space-x-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500/80"></span>
              <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/80"></span>
              <span className="w-2.5 h-2.5 rounded-full bg-green-500/80"></span>
            </div>
          </div>

          <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* IO Payloads */}
            <div className="flex flex-col space-y-3">
              <div>
                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 font-mono">
                  {t("langgraph.nodeStateInput")}
                </h4>
                <div className="p-2.5 bg-[#070b13] rounded-lg text-xs font-mono border border-slate-800 text-sky-300 whitespace-pre-wrap break-all">
                  {activeNode.input}
                </div>
              </div>
              <div>
                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 font-mono">
                  {t("langgraph.nodeOutputVariable")}
                </h4>
                <div className="p-2.5 bg-[#070b13] rounded-lg text-xs font-mono border border-slate-800 text-emerald-300 whitespace-pre-wrap break-all">
                  {activeNode.output}
                </div>
              </div>
            </div>

            {/* Step execution logs mimicking real LangGraph run traces */}
            <div className="flex flex-col">
              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 font-mono">
                {t("langgraph.executionThreadRecords")}
              </h4>
              <div className="flex-1 p-3 bg-[#070b13] rounded-lg border border-slate-800 font-mono text-[11px] leading-relaxed text-slate-300 space-y-1 overflow-y-auto max-h-[140px]">
                {activeNode.logs.map((log, idx) => (
                  <div key={idx} className="flex gap-2 text-slate-400 hover:text-white">
                    <span className="text-secondary select-none font-bold text-slate-600">[{idx+1}]</span>
                    <span>{log}</span>
                  </div>
                ))}
                <div className="text-green-400 text-[10px] pt-1 select-none flex items-center gap-1">
                  <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-ping"></span>
                  {t("langgraph.nodeOperationSynced")} {activeNode.elapsedMs}ms
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
