import React, { useState, useEffect, useRef, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { 
  MOCK_FLIGHTS, 
  MOCK_SHIPMENTS, 
  MOCK_WATCHLISTS 
} from "./data";
import { Shipment, FlightInfo, ChatMessage, LangGraphNodeTrace, HouseAirwayBill, User } from "./types";
import { apiFetch } from "./services/api";
import Sidebar from "./components/Sidebar";
import LangGraphVisualizer from "./components/LangGraphVisualizer";
import ManifestImporter from "./components/ManifestImporter";
import SearchBar from "./components/SearchBar";
import ToastContainer, { useToasts } from "./components/Toast";
import NotificationBell from "./components/NotificationBell";
import ShipmentDetailModal from "./components/ShipmentDetailModal";
import RealTimeClock from "./components/RealTimeClock";
import ExportButton from "./components/ExportButton";
import AdminPanel from "./components/AdminPanel";
import DailyReportModal from "./components/DailyReportModal";
import { motion, AnimatePresence } from "motion/react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  BarChart,
  Bar
} from "recharts";
import { 
  Plane, 
  AlertTriangle, 
  ShieldAlert, 
  TrendingUp, 
  FileText, 
  Calendar, 
  User as UserIcon, 
  Download, 
  Sparkles, 
  Send, 
  RefreshCw,
  Search,
  Plus,
  Eye,
  CheckCircle,
  Clock,
  ArrowUpRight,
  Info,
  DollarSign,
  ChevronRight,
  MapPin,
  Tag,
  Bot,
  Terminal,
  Layers,
  LogOut,
  GitBranch,
  Users
} from "lucide-react";

export default function App() {
  const { t, i18n } = useTranslation();
  const [activeTab, setActiveTab] = useState<string>("dashboard");
  const [flights, setFlights] = useState<FlightInfo[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [watchlists, setWatchlists] = useState<any[]>([]);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [showDailyReport, setShowDailyReport] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  
  // Selection States
  const [selectedFlightCode, setSelectedFlightCode] = useState<string>("CX729");
  const [selectedMawb, setSelectedMawb] = useState<string>("23212345678");

  // LangGraph Agent States
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>("synthesizer");
  const [nodeTrace, setNodeTrace] = useState<LangGraphNodeTrace[]>([]);

  // Copilot Chat States
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: "m0",
      role: "assistant",
      content: t("copilot.welcomeMessage"),
      timestamp: "08:30"
    }
  ]);
  const [inputMessage, setInputMessage] = useState<string>("");
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [activeChatTrace, setActiveChatTrace] = useState<LangGraphNodeTrace[] | null>(null);

  // Auth State
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  const [regEmail, setRegEmail] = useState("");
  const [regName, setRegName] = useState("");
  const [regError, setRegError] = useState("");
  const [regSuccess, setRegSuccess] = useState("");
  const [regLoading, setRegLoading] = useState(false);
  const [pendingUsers, setPendingUsers] = useState<any[]>([]);
  const [showPending, setShowPending] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setLoginLoading(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: emailInput }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Login failed (${res.status})`);
      }
      const data = await res.json();
      setUser(data.user);
    } catch (err: any) {
      setLoginError(err.message || "Login failed");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError("");
    setRegSuccess("");
    setRegLoading(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: regEmail, displayName: regName }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Registration failed");
      }
      setRegSuccess("Registration submitted. Awaiting administrator approval.");
      setRegEmail("");
      setRegName("");
    } catch (err: any) {
      setRegError(err.message || "Registration failed");
    } finally {
      setRegLoading(false);
    }
  };

  const fetchPendingUsers = async () => {
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/auth/pending-users`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setPendingUsers(data);
        setShowPending(true);
      }
    } catch {}
  };

  const handleApproveUser = async (email: string) => {
    await fetch(`${import.meta.env.VITE_API_URL || ""}/api/auth/approve-user`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email }),
    });
    fetchPendingUsers();
  };

  const handleRejectUser = async (email: string) => {
    await fetch(`${import.meta.env.VITE_API_URL || ""}/api/auth/reject-user`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email }),
    });
    fetchPendingUsers();
  };

  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState("");
  const [riskFilter, setRiskFilter] = useState("all");
  const [originFilter, setOriginFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortField, setSortField] = useState<"riskScore" | "mawb" | "origin" | "rank">("riskScore");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const rowsPerPage = 10;

  // Modal & Toast States
  const [detailShipment, setDetailShipment] = useState<Shipment | null>(null);
  const { toasts, addToast, removeToast } = useToasts();

  // Form states for adding watchlists
  const [newEntityName, setNewEntityName] = useState("");
  const [newEntityType, setNewEntityType] = useState("Consignee");
  const [newEntityThreat, setNewEntityThreat] = useState("High");
  const [newEntityReason, setNewEntityReason] = useState("");

  const chatEndRef = useRef<HTMLDivElement>(null);

  // Gather current selected flight details
  const selectedFlight = flights.find(f => f.flight === selectedFlightCode) || flights[0] || { flight: "N/A", origin: "N/A", status: "N/A", eta: "N/A", totalShipments: 0, highRiskCount: 0 };

  // Gather current selected shipment details
  const selectedShipment = shipments.find(s => s.mawb === selectedMawb) || shipments[0] || { mawb: "N/A", flight: "N/A", origin: "N/A", originCountry: "N/A", destination: "N/A", shipper: "N/A", consignee: "N/A", commodity: "N/A", declaredValue: 0, estMarketValue: 0, weight: 0, pieces: 0, riskScore: 0, status: "N/A", riskFactors: [], aiRecommendations: [] };

  // Filtered & Sorted Shipments
  const filteredShipments = useMemo(() => {
    let result = [...shipments];

    // Text search
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter((s) =>
        s.mawb.toLowerCase().includes(q) ||
        s.commodity.toLowerCase().includes(q) ||
        s.shipper.toLowerCase().includes(q) ||
        s.consignee.toLowerCase().includes(q) ||
        s.flight.toLowerCase().includes(q)
      );
    }

    // Risk filter
    if (riskFilter !== "all") {
      if (riskFilter === "high") result = result.filter((s) => s.riskScore >= 70);
      else if (riskFilter === "medium") result = result.filter((s) => s.riskScore >= 40 && s.riskScore < 70);
      else if (riskFilter === "low") result = result.filter((s) => s.riskScore < 40);
    }

    // Origin filter
    if (originFilter !== "all") {
      result = result.filter((s) => s.origin === originFilter);
    }

    // Status filter
    if (statusFilter !== "all") {
      result = result.filter((s) => s.status === statusFilter);
    }

    // Sort
    result.sort((a, b) => {
      let aVal: any = a[sortField];
      let bVal: any = b[sortField];
      if (typeof aVal === "string") aVal = aVal.toLowerCase();
      if (typeof bVal === "string") bVal = bVal.toLowerCase();
      if (aVal < bVal) return sortDir === "asc" ? -1 : 1;
      if (aVal > bVal) return sortDir === "asc" ? 1 : -1;
      return 0;
    });

    return result;
  }, [shipments, searchQuery, riskFilter, originFilter, statusFilter, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredShipments.length / rowsPerPage));
  const paginatedShipments = useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    return filteredShipments.slice(start, start + rowsPerPage);
  }, [filteredShipments, page]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [filteredShipments.length]);

  // Dynamically computed KPI stats — always in sync with actual data
  const liveStats = useMemo(() => {
    const highRisk = shipments.filter(s => s.riskScore >= 70).length;
    const revenueAtRisk = shipments.reduce((sum, s) => {
      const gap = s.estMarketValue - s.declaredValue;
      return sum + (gap > 0 ? Math.round(gap * 4.7) : 0); // approximate MYR conversion
    }, 0);
    return {
      inboundFlights: flights.length,
      totalMAWB: shipments.length,
      highRiskShipments: highRisk,
      watchlistMatches: watchlists.length,
      revenueAtRisk,
    };
  }, [flights, shipments, watchlists]);

  // Scroll to bottom of chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  // Check URL for public parser route
  useEffect(() => {
    if (window.location.pathname === "/parser") {
      setActiveTab("parser");
    }
  }, []);

  // On mount, check Google OAuth session
  useEffect(() => {
    apiFetch("/api/auth/me")
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        setUser(data?.user || null);
        setAuthLoading(false);
      })
      .catch(() => {
        setUser(null);
        setAuthLoading(false);
      });
  }, []);

  // Enforce tab restrictions: only superadmins can access langgraph and administration
  const superadminTabs = ["langgraph", "administration"];
  useEffect(() => {
    if (user?.role !== "superadmin" && superadminTabs.includes(activeTab)) {
      setActiveTab("dashboard");
    }
  }, [user, activeTab]);

  // On initial mount, pull the default selected shipment's real LLM synthesis from Express
  const fetchDashboardData = async (showToastOnError = true) => {
    try {
      setIsRefreshing(true);
      const res = await apiFetch("/api/data");
      const data = await res.json();
      if (data.error) {
        if (showToastOnError) addToast("error", "Database Error", data.error);
        return;
      }
      if (!data.shipments || data.shipments.length === 0) {
        setFlights([]);
        setShipments([]);
        setWatchlists([]);
        if (showToastOnError) addToast("info", "No Data", "No shipments yet. Waiting for incoming data...");
      } else {
        setFlights(data.flights || []);
        setShipments(data.shipments || []);
        setWatchlists(data.watchlists || []);
        if (data.shipments && data.shipments.length > 0 && !isDataLoaded) {
          triggerLangGraphAgent(data.shipments[0].mawb, true);
        }
      }
    } catch (err) {
      console.error(err);
      if (showToastOnError) addToast("error", "Network Error", "Could not connect to the backend server.");
    } finally {
      setIsRefreshing(false);
      setIsDataLoaded(true);
    }
  };

  useEffect(() => {
    if (user && !isDataLoaded) {
      fetchDashboardData();
    }
  }, [user, isDataLoaded]);

  // Auto-refresh dashboard every 30s
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => fetchDashboardData(false), 30000);
    return () => clearInterval(interval);
  }, [user]);

  // Auto-trigger LangGraph agent when navigating to its tab
  useEffect(() => {
    if (activeTab === "langgraph" && nodeTrace.length === 0 && shipments.length > 0 && !isScanning) {
      triggerLangGraphAgent(selectedMawb, true);
    }
  }, [activeTab]);

  const handleLogout = async () => {
    await apiFetch("/api/auth/logout", { method: "POST" });
    setUser(null);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setIsUploadingPhoto(true);
    const formData = new FormData();
    formData.append("photo", file);

    try {
      const response = await apiFetch("/api/auth/update-photo", {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        setUser({ ...user, photo: data.photo });
        addToast("success", "Photo Updated", "Your profile photo has been updated successfully.");
      } else {
        throw new Error("Failed to upload photo");
      }
    } catch (error) {
      addToast("error", "Upload Failed", "Failed to update profile photo. Please try again.");
    } finally {
      setIsUploadingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  if (authLoading) {
    // Allow public parser while loading
    if (typeof window !== "undefined" && window.location.pathname === "/parser") {
      // Continue to render parser
    } else {
      return (
        <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4">
          <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-indigo-600/30 animate-pulse">
            <ShieldAlert className="w-8 h-8 text-white" />
          </div>
        </div>
      );
    }
  }

  if (!user) {
    // Check URL for public parser route
    const isParserRoute = typeof window !== "undefined" && window.location.pathname === "/parser";
    if (isParserRoute && activeTab !== "parser") {
      setActiveTab("parser");
    }
    
    // Public FHL Parser - no login required
    if (activeTab === "parser") {
      return (
        <div className="flex bg-[#F8FAFC] min-h-screen">
          {/* Minimal Sidebar */}
          <aside className="w-[280px] bg-white flex flex-col justify-between p-5 min-h-screen shrink-0 border-r border-slate-200">
            <div>
              <div className="flex items-center gap-3 mb-8">
                <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center">
                  <ShieldAlert className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h1 className="font-display font-bold text-sm text-slate-900">RISIK MANIFEST</h1>
                  <p className="text-[9px] text-slate-400 font-semibold uppercase">Public Access</p>
                </div>
              </div>
              <nav className="space-y-1">
                <button
                  onClick={() => setActiveTab("parser")}
                  className="w-full flex items-center px-4 py-2 text-xs font-semibold uppercase tracking-wider bg-slate-900 text-white rounded-lg"
                >
                  <FileText className="w-4 h-4 mr-3 text-indigo-400" />
                  <span>FHL Parser</span>
                </button>
              </nav>
            </div>
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
              <a
                href="/"
                className="w-full text-center text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 rounded-lg transition-colors block"
              >
                Sign In for Full Access
              </a>
            </div>
          </aside>
          
          {/* Main Content */}
          <main className="flex-1 flex flex-col min-w-0">
            <header className="bg-white border-b border-slate-200 px-8 py-4 flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900">FHL Parser</h2>
                <p className="text-xs text-slate-400">Parse cargo manifests without login</p>
              </div>
            </header>
            <div className="flex-1 p-6">
              <ManifestImporter
                watchlists={[]}
                onIngestCargoManifest={() => {}}
                onBindHouseManifest={() => {}}
                activeShipments={[]}
                publicMode={true}
                addToast={(type, title, message) => {
                  // Simple alert for public mode
                  if (type === "error") {
                    alert(`${title}: ${message}`);
                  }
                }}
              />
            </div>
          </main>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-2xl border border-slate-200">
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-indigo-600/30">
              <ShieldAlert className="w-8 h-8 text-white" />
            </div>
            <h1 className="font-display font-bold text-2xl text-slate-900">{t("header.appTitle", "RISIK MANIFEST")}</h1>
            <p className="text-sm font-semibold text-slate-500 uppercase tracking-widest mt-1">
              {t("header.appSubtitle", "Real-time Intelligence · Targeting · Risk Management")}
            </p>
            <p className="text-xs text-slate-400 mt-4 font-semibold">Royal Malaysian Customs Department</p>
          </div>

          {showRegister ? (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Full Name</label>
                <input type="text" value={regName} onChange={(e) => setRegName(e.target.value)}
                  placeholder="Your full name" className="w-full px-4 py-3 border-2 border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Email Address</label>
                <input type="email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="you@customs.gov.my" className="w-full px-4 py-3 border-2 border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" required />
              </div>
              {regError && <p className="text-xs text-red-600 font-semibold">{regError}</p>}
              {regSuccess && <p className="text-xs text-green-600 font-semibold">{regSuccess}</p>}
              <button type="submit" disabled={regLoading}
                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold text-sm py-3.5 rounded-xl shadow-sm transition-all flex items-center justify-center gap-2">
                {regLoading ? "Submitting..." : "Register"}
              </button>
              <button type="button" onClick={() => { setShowRegister(false); setRegError(""); setRegSuccess(""); }}
                className="w-full text-xs text-slate-500 hover:text-slate-700 font-semibold underline text-center">
                Back to Sign In
              </button>
            </form>
          ) : (
            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div>
                <label htmlFor="email" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Registered Email</label>
                <input id="email" type="email" value={emailInput} onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@customs.gov.my" className="w-full px-4 py-3 border-2 border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" required />
              </div>
              {loginError && <p className="text-xs text-red-600 font-semibold">{loginError}</p>}
              <button type="submit" disabled={loginLoading}
                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold text-sm py-3.5 rounded-xl shadow-sm transition-all flex items-center justify-center gap-2">
                {loginLoading ? "Signing in..." : "Sign In"}
              </button>
              <p className="text-xs text-slate-400 text-center">
                Not registered?{" "}
                <button type="button" onClick={() => { setShowRegister(true); setLoginError(""); }}
                  className="text-indigo-600 hover:text-indigo-800 font-semibold underline">
                  Create an account
                </button>
              </p>
              <div className="text-center">
                <a href="/companion" className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold underline">FHL Parser without login</a>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }
  // Handle Data Clearing
  const handleClearData = async () => {
    try {
      await apiFetch("/api/clear-data", { method: "POST" });
      setFlights([]);
      setShipments([]);
      setWatchlists([]);
      addToast("success", "Data Cleared", "All mock database state has been wiped.");
    } catch (e) {
      console.error(e);
      addToast("error", "Error", "Failed to clear data.");
    }
  };

  // Handle Data Backup
  const handleBackupData = () => {
    const backupData = { flights, shipments, watchlists, timestamp: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `acip_backup_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    addToast("success", "Backup Successful", "Data has been exported to a JSON file.");
  };

  // Handle Data Reset (restore mock data)
  const handleResetData = async () => {
    try {
      await apiFetch("/api/reset-data", { method: "POST" });
      const data = await apiFetch("/api/data").then(r => r.json());
      setFlights(data.flights);
      setShipments(data.shipments);
      setWatchlists(data.watchlists);
      addToast("success", "Data Restored", "Mock database has been restored to defaults.");
      if (data.shipments && data.shipments.length > 0) {
        setSelectedMawb(data.shipments[0].mawb);
        setSelectedFlightCode(data.shipments[0].flight);
        triggerLangGraphAgent(data.shipments[0].mawb, true);
      }
    } catch (e) {
      console.error(e);
      addToast("error", "Error", "Failed to restore data.");
    }
  };

  // Triggering the LangGraph Multi-Node agent
  const triggerLangGraphAgent = async (mawb: string, skipAnimation = false) => {
    // Guard: if no shipments loaded, don't attempt to scan
    if (shipments.length === 0) {
      addToast("warning", "No Data", "No shipments loaded. Import a manifest first.");
      return;
    }
    setIsScanning(true);
    
    // 1. Initialize empty/idle states for the interactive trace
    const initialTrace: LangGraphNodeTrace[] = [
      { id: "ingest", label: t("langgraph.ingest"), status: "idle", elapsedMs: 0, input: "...", output: "...", logs: ["Queueing..."] },
      { id: "watchlists", label: t("langgraph.crossReferenceWatchlists"), status: "idle", elapsedMs: 0, input: "...", output: "...", logs: ["Queueing..."] },
      { id: "route", label: t("langgraph.assessRouteIntelligence"), status: "idle", elapsedMs: 0, input: "...", output: "...", logs: ["Queueing..."] },
      { id: "valuation", label: t("langgraph.evaluatePricing"), status: "idle", elapsedMs: 0, input: "...", output: "...", logs: ["Queueing..."] },
      { id: "synthesizer", label: t("langgraph.geminiSynthesizer"), status: "idle", elapsedMs: 0, input: "...", output: "...", logs: ["Queueing..."] },
    ];
    setNodeTrace(initialTrace);

    if (skipAnimation) {
      // Just hit API directly for instant load
      try {
        const res = await apiFetch("/api/run-langgraph", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mawb })
        });
        const data = await res.json();
        if (data.trace) {
          setNodeTrace(data.trace);
        }
      } catch (err) {
        console.error("Express API error:", err);
      } finally {
        setIsScanning(false);
      }
      return;
    }

    // Step-by-step animated flow transitions to make LangGraph workflow crystal-clear
    const steps = ["ingest", "watchlists", "route", "valuation"];
    for (let i = 0; i < steps.length; i++) {
      const stepId = steps[i];
      setSelectedNodeId(stepId);
      setNodeTrace(prev => prev.map(n => {
        if (n.id === stepId) {
          return { ...n, status: "running", input: `Active evaluation on ${mawb}...`, logs: [`Initializing step ${stepId.toUpperCase()}...`] };
        }
        return n;
      }));
      
      // Simulate small operational delay per state transfer
      await new Promise(resolve => setTimeout(resolve, 550));

      setNodeTrace(prev => prev.map(n => {
        if (n.id === stepId) {
          const matchFromMock = getFallBackNodeOutput(stepId, mawb);
          return { 
            ...n, 
            status: "completed", 
            elapsedMs: Math.floor(Math.random() * 30) + 15,
            ...matchFromMock
          };
        }
        return n;
      }));
    }

    // Trigger Final Intelligent Synthesis node via real Gemini API
    setSelectedNodeId("synthesizer");
    setNodeTrace(prev => prev.map(n => {
      if (n.id === "synthesizer") return { ...n, status: "running" };
      return n;
    }));

    try {
      const res = await apiFetch("/api/run-langgraph", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mawb })
      });
      const data = await res.json();
      if (data.trace) {
        setNodeTrace(data.trace);
        // Save the dynamic generated text on the local shipment state
        const synthesizedNode = data.trace.find((n: any) => n.id === "synthesizer");
        if (synthesizedNode) {
          setShipments(prev => prev.map(s => {
            if (s.mawb === mawb) {
              return {
                ...s,
                aiRecommendations: s.aiRecommendations,
                dynamicSummary: synthesizedNode.output
              };
            }
            return s;
          }));
        }
      }
    } catch (err) {
      console.error("Gemini Synthesizer API failed:", err);
    } finally {
      setIsScanning(false);
    }
  };

  const getFallBackNodeOutput = (stepId: string, mawb: string) => {
    const s = shipments.find(item => item.mawb === mawb) || shipments[0];
    if (!s) {
      return {
        input: `MAWB: ${mawb}`,
        output: "No shipment data available.",
        logs: ["System: No data loaded"]
      };
    }
    switch (stepId) {
      case "ingest":
        return {
          input: `MAWB: ${mawb}, Flight: ${s.flight}, Consignee: ${s.consignee}`,
          output: `SUCCESS: Loaded airway bill variables. Shipper: ${s.shipper}, Commodity: ${s.commodity}`,
          logs: ["System: Manifest registered", "System: Extracted shipper coordinates"]
        };
      case "watchlists":
        return {
          input: `Checking: ${s.consignee}`,
          output: s.mawb === "23212345678" ? "ALERT: Match found! Consignee 'XYZ Sdn Bhd' registered as active shell corp." : "CLEARED: No matches",
          logs: ["Scan: Global infractions lists queried", s.mawb === "23212345678" ? "Scan: Shell-company association flagged" : "Scan: 0 anomalies found"]
        };
      case "route":
        return {
          input: `Origin: ${s.origin}`,
          output: `BIAS: Destination path KUL is a primary link for origin country ${s.originCountry}.`,
          logs: ["Route: Origin transit risk checked", "Route: Standard landing slot matches schedule"]
        };
      case "valuation":
        const ratio = (s.estMarketValue / Math.max(1, s.declaredValue)).toFixed(1);
        return {
          input: `Declared: USD ${s.declaredValue}, est: USD ${s.estMarketValue}`,
          output: s.estMarketValue > s.declaredValue ? `ALERT: Divergence of ${ratio}x detected.` : "CLEARED: Custom valuation conforms.",
          logs: ["Valuation: HS code references scanned", "Valuation: Checked against local market price indices"]
        };
      default:
        return {};
    }
  };

  // Run selected shipment change
  const handleSelectShipment = (mawb: string) => {
    setSelectedMawb(mawb);
    const ship = shipments.find(s => s.mawb === mawb);
    if (ship) {
      setSelectedFlightCode(ship.flight);
    }
    triggerLangGraphAgent(mawb, false);
  };

  // Submit message to AI Copilot
  const handleSendMessage = async (textToSend?: string) => {
    const query = textToSend || inputMessage;
    if (!query.trim()) return;

    // Add user message
    const userMsg: ChatMessage = {
      id: `m-${Date.now()}`,
      role: "user",
      content: query,
      timestamp: new Date().toLocaleTimeString(i18n.language === "ms" ? "ms-MY" : "en-US", { hour: "numeric", minute: "2-digit", hour12: false })
    };

    setChatMessages(prev => [...prev, userMsg]);
    setInputMessage("");
    setIsTyping(true);
    setActiveChatTrace(null);

    try {
      const response = await apiFetch("/api/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [...chatMessages, userMsg],
          currentMawb: selectedMawb
        })
      });
      
      if (!response.body) throw new Error("No readable stream");
      
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      
      const botMsgId = `m-bot-${Date.now()}`;
      setChatMessages(prev => [
        ...prev, 
        {
          id: botMsgId,
          role: "assistant",
          content: "",
          timestamp: new Date().toLocaleTimeString(i18n.language === "ms" ? "ms-MY" : "en-US", { hour: "numeric", minute: "2-digit", hour12: false }),
        }
      ]);

      let done = false;
      let buffer = "";

      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;
        if (value) {
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n\n");
          buffer = lines.pop() || "";
          
          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const dataStr = line.substring(6);
              if (dataStr === "[DONE]") {
                done = true;
                break;
              }
              try {
                const data = JSON.parse(dataStr);
                if (data.type === "content") {
                  setChatMessages(prev => prev.map(m => 
                    m.id === botMsgId ? { ...m, content: m.content + data.content } : m
                  ));
                } else if (data.type === "trace") {
                  setChatMessages(prev => prev.map(m => 
                    m.id === botMsgId ? { ...m, graphTrace: data.trace } : m
                  ));
                  setActiveChatTrace(data.trace);
                } else if (data.type === "error") {
                  throw new Error(data.content);
                }
              } catch (e) {
                console.error("Error parsing stream data:", e);
              }
            }
          }
        }
      }
    } catch (e) {
      console.error("AI Copilot Chat failed:", e);
      setChatMessages(prev => [...prev, {
        id: `m-err-${Date.now()}`,
        role: "assistant",
        content: t("copilot.errorConnecting"),
        timestamp: "Now"
      }]);
    } finally {
      setIsTyping(false);
    }
  };

  // Sort helper
  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir(field === "riskScore" ? "desc" : "asc");
    }
  };

  // Handle addition of custom target watchlists
  const handleAddWatchlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEntityName.trim()) return;

    const reason = newEntityReason || "Custom officer request, tracking past commercial invoicing structures.";
    const addedBy = user?.displayName || user?.email || "officer";

    try {
      const res = await apiFetch("/api/watchlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: newEntityName,
          type: newEntityType,
          threatLevel: newEntityThreat,
          reason,
          addedBy
        })
      });
      const saved = await res.json();
      if (saved.error) throw new Error(saved.error);

      setWatchlists(prev => [saved, ...prev]);
      setNewEntityName("");
      setNewEntityReason("");

      addToast("warning", t("toast.watchlistUpdated"), `Entity "${saved.entity}" registered as ${saved.threatLevel} threat.`);

      setChatMessages(prev => [...prev, {
        id: `m-watch-${Date.now()}`,
        role: "assistant",
        content: `⚠️ INFRACTION DATABASE UPDATED: Entity "${saved.entity}" is registered as a ${saved.threatLevel} threat watchlist item. System-wide risk score bias will auto-recalculate on new ingest manifests.`,
        timestamp: "Now"
      }]);

      setShipments(prev => prev.map(s => {
        if (s.consignee === saved.entity || s.shipper === saved.entity) {
          const scorePlus = saved.threatLevel === "High" ? 40 : 25;
          const newScore = Math.min(99, s.riskScore + scorePlus);
          return {
            ...s,
            riskScore: newScore,
            riskFactors: [
              { name: "Live Watchlist Override Match", score: scorePlus },
              ...s.riskFactors
            ],
            status: newScore > 85 ? "RED LANE" : "INSPECT"
          };
        }
        return s;
      }));
    } catch (err) {
      addToast("error", "API Error", "Failed to save watchlist entry to database.");
    }
  };

  // Handle Cargo Manifest ingestion (FFM)
  const handleIngestCargoManifest = (newFlight: FlightInfo, newShipments: Shipment[]) => {
    // Insert flight if it doesn't exist
    setFlights(prev => {
      const exists = prev.some(f => f.flight === newFlight.flight);
      if (exists) {
        return prev.map(f => f.flight === newFlight.flight ? { ...f, totalMAWB: f.totalMAWB + newFlight.totalMAWB, highRiskCount: f.highRiskCount + newFlight.highRiskCount, watchlistHits: f.watchlistHits + newFlight.watchlistHits } : f);
      }
      return [newFlight, ...prev];
    });

    // Add shipments to the active set, and auto-assign incremented ranks
    setShipments(prev => {
      const merged = [...newShipments, ...prev];
      return merged.map((s, index) => ({
        ...s,
        rank: index + 1
      }));
    });

    // Select the first imported airway bill for details viewing
    if (newShipments.length > 0) {
      setSelectedMawb(newShipments[0].mawb);
      setSelectedFlightCode(newFlight.flight);
      
      // Auto-trigger the LangGraph scan pipeline
      triggerLangGraphAgent(newShipments[0].mawb, false);
    }

    // Inform officer via CoPilot chat message
    setChatMessages(prev => [...prev, {
      id: `m-ingest-${Date.now()}`,
      role: "assistant",
      content: `🛬 FLIGHT MANIFEST DETECTED: Inbound Flight ${newFlight.flight} parsed and scheduled. Loaded ${newShipments.length} Master Airway Bills. Target security evaluations are queued within LangGraph router.`,
      timestamp: "Now"
    }]);

    addToast("success", "Manifest Ingested", `Flight ${newFlight.flight}: ${newShipments.length} MAWBs loaded into active memory.`);

    // Go back to the dashboard to show it!
    setActiveTab("dashboard");
  };

  // Handle House Manifest binding (FHL)
  const handleBindHouseManifest = (mawb: string, hawbs: HouseAirwayBill[]) => {
    // Update shipment with HAWBs list
    setShipments(prev => {
      const updated = prev.map(s => {
        if (s.mawb === mawb) {
          // Check if any house bill hits watchlists
          const hasWatchlistHit = hawbs.some(h => h.watchlistMatch);
          const scoreBump = hasWatchlistHit ? 15 : 0;
          const newScore = Math.min(99, s.riskScore + scoreBump);
          
          const riskFactors = [...s.riskFactors];
          if (hasWatchlistHit) {
            riskFactors.unshift({ name: "Sub-bill Watchlist Match Flag", score: 15 });
          }

          return {
            ...s,
            riskScore: newScore,
            status: newScore >= 85 ? "RED LANE" : (newScore >= 60 ? "INSPECT" : s.status),
            riskFactors,
            hawbList: hawbs
          } as Shipment;
        }
        return s;
      });
      return updated;
    });

    // Set selected MAWB to see details
    setSelectedMawb(mawb);

    // Dynamic message from Agent
    setChatMessages(prev => [...prev, {
      id: `m-bind-${Date.now()}`,
      role: "assistant",
      content: `📦 HOUSE BILLS ATTACHED: Associated House Airway Bills (${hawbs.length} pieces) appended to Master Airway Bill [${mawb}]. Automated scans updated with sub-consignment profiles.`,
      timestamp: "Now"
    }]);

    addToast("success", "House Bills Bound", `${hawbs.length} HAWBs attached to MAWB ${mawb}. Risk scores recalculated.`);

    // Go back to the dashboard to inspect the update!
    setActiveTab("dashboard");
  };

  // Static Visual Data for Charts
  const riskDistributionData = [
    { name: "High Risk (70-100)", value: 84, color: "#ef4444" },
    { name: "Medium Risk (40-69)", value: 312, color: "#f97316" },
    { name: "Low Risk (0-39)", value: 2057, color: "#10b981" },
  ];

  const riskTrendData = [
    { name: "14 Jun", High: 80, Medium: 105, Low: 1800 },
    { name: "15 Jun", High: 84, Medium: 108, Low: 1850 },
    { name: "16 Jun", High: 82, Medium: 110, Low: 1910 },
    { name: "17 Jun", High: 87, Medium: 115, Low: 1950 },
    { name: "18 Jun", High: 91, Medium: 122, Low: 2010 },
    { name: "19 Jun", High: 84, Medium: 128, Low: 2050 },
    { name: "20 Jun", High: 84, Medium: 127, Low: 2057 },
  ];

  const originRiskBreakdown = [
    { name: "PVG Shanghai", RiskScoreAverage: 88, Vol: 145 },
    { name: "SZX Shenzhen", RiskScoreAverage: 82, Vol: 88 },
    { name: "DXB Dubai", RiskScoreAverage: 79, Vol: 98 },
    { name: "HKG Hong Kong", RiskScoreAverage: 72, Vol: 112 },
    { name: "SIN Singapore", RiskScoreAverage: 45, Vol: 184 },
    { name: "NRT Tokyo", RiskScoreAverage: 30, Vol: 74 },
  ];

  const SortIcon = ({ field }: { field: typeof sortField }) => {
    if (sortField !== field) return <span className="text-slate-300 ml-0.5">&#8597;</span>;
    return <span className="text-indigo-600 ml-0.5">{sortDir === "asc" ? "&#9650;" : "&#9660;"}</span>;
  };

  return (
    <div className="flex bg-[#F8FAFC] min-h-screen text-slate-800 font-sans">
      
      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      {/* Shipment Detail Modal */}
      <ShipmentDetailModal
        shipment={detailShipment}
        onClose={() => setDetailShipment(null)}
        onSelectShipment={(mawb) => { handleSelectShipment(mawb); setDetailShipment(null); }}
        onTriggerScan={(mawb) => { triggerLangGraphAgent(mawb, false); setDetailShipment(null); }}
      />

      {/* 1. Left Sidebar Navigation Container */}
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} user={user} />

      {/* 2. Main Content Frame */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
             {/* Main Content Header bar */}
        <header id="main-header" className="bg-white border-b border-slate-200 px-8 py-5 flex flex-col md:flex-row justify-between items-start md:items-center shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="bg-indigo-50 text-indigo-700 border border-indigo-100 text-[10px] font-bold px-2.5 py-0.5 rounded-full tracking-wider uppercase">
                {t("header.appTag")}
              </span>
              <span className="text-slate-400 text-xs font-semibold uppercase tracking-wider">{t("header.clearanceLevel")}</span>
            </div>
            <h1 className="font-display font-bold text-2xl tracking-tight text-slate-900 mt-1">
              {t("header.appTitle")}
            </h1>
            <p className="text-slate-500 text-xs font-semibold uppercase mt-0.5 tracking-wider">
              {t("header.appSubtitle")}
            </p>
          </div>

          <div id="header-user-badge" className="flex items-center gap-4 mt-4 md:mt-0 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
            {/* Real-time Clock */}
            <RealTimeClock />

            {/* Notifications Bell */}
            <NotificationBell />

            {/* Officer Profile link */}
            <div className="flex items-center gap-2.5">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handlePhotoUpload}
                accept="image/*"
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingPhoto}
                className="relative group cursor-pointer"
                title="Click to change profile photo"
              >
                {user.photo ? (
                  <img 
                    src={user.photo} 
                    alt="" 
                    className={`w-9 h-9 rounded-full border-2 border-indigo-200 transition-opacity ${isUploadingPhoto ? "opacity-50" : ""}`} 
                  />
                ) : (
                  <div className={`w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-500 to-indigo-600 font-bold flex items-center justify-center text-white text-sm shadow-inner shadow-black/10 ${isUploadingPhoto ? "opacity-50" : ""}`}>
                    {(user.displayName || user.email || "U")[0].toUpperCase()}
                  </div>
                )}
                <div className="absolute inset-0 bg-black/40 rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <span className="text-white text-[10px] font-bold">Edit</span>
                </div>
              </button>
              <div>
                <div className="text-xs font-bold text-slate-900 leading-3">{user.displayName || user.email?.split("@")[0]}</div>
                <div className="text-[10px] text-slate-400 font-mono">{user.email}</div>
              </div>
              <button
                onClick={handleLogout}
                className="ml-2 p-2 rounded-lg hover:bg-slate-200 transition-colors text-slate-400 hover:text-red-500"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* 3. Primary Dashboard View */}
        <div className="flex-1 p-6 space-y-6">

          {/* Tab 1: Dashboard Home */}
          {activeTab === "dashboard" && (
            <div className="space-y-6">
              
              {/* KPI Cards Grid of 5 */}
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Auto-refresh every 30s</span>
                </div>
                <button
                  onClick={() => fetchDashboardData()}
                  disabled={isRefreshing}
                  className="flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-indigo-600 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              </div>
              <div id="kpi-metrics-grid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                
                {/* KPI Card 1: Inbound Flights */}
                <div onClick={() => setActiveTab("flights")} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm relative overflow-hidden group hover:border-blue-400 transition-all duration-200 cursor-pointer">
                  <div className="absolute right-3 top-3 w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center">
                    <Plane className="w-5 h-5" />
                  </div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t("dashboard.inboundFlights")}</h4>
                  <div className="text-3xl font-display font-bold text-slate-900 mt-2">{liveStats.inboundFlights}</div>
                  <div className="flex items-center text-xs font-semibold mt-2 text-slate-400">
                    <span>Live</span>
                  </div>
                </div>

                {/* KPI Card 2: Total MAWB Today */}
                <div onClick={() => setActiveTab("mawb")} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm relative overflow-hidden group hover:border-emerald-400 transition-all duration-200 cursor-pointer">
                  <div className="absolute right-3 top-3 w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center">
                    <FileText className="w-5 h-5" />
                  </div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t("dashboard.totalMawbToday")}</h4>
                  <div className="text-3xl font-display font-bold text-slate-900 mt-2">
                    {Number(liveStats.totalMAWB).toLocaleString()}
                  </div>
                  <div className="flex items-center text-xs font-semibold mt-2 text-slate-400">
                    <span>Live</span>
                  </div>
                </div>

                {/* KPI Card 3: High Risk Shipments */}
                <div onClick={() => setActiveTab("mawb")} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm relative overflow-hidden group hover:border-red-400 transition-all duration-200 cursor-pointer">
                  <div className="absolute right-3 top-3 w-10 h-10 bg-red-50 text-red-600 rounded-xl flex items-center justify-center">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t("dashboard.highRiskShipments")}</h4>
                  <div className="text-3xl font-display font-bold text-slate-900 mt-2">{liveStats.highRiskShipments}</div>
                  <div className="flex items-center text-xs font-semibold mt-2 text-slate-400">
                    <span>Live</span>
                  </div>
                </div>

                {/* KPI Card 4: Watchlist Matches */}
                <div onClick={() => setActiveTab("watchlists")} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm relative overflow-hidden group hover:border-orange-400 transition-all duration-200 cursor-pointer">
                  <div className="absolute right-3 top-3 w-10 h-10 bg-orange-50 text-orange-600 rounded-xl flex items-center justify-center">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t("dashboard.watchlistMatches")}</h4>
                  <div className="text-3xl font-display font-bold text-slate-900 mt-2">{liveStats.watchlistMatches}</div>
                  <div className="flex items-center text-xs font-semibold mt-2 text-slate-400">
                    <span>Live</span>
                  </div>
                </div>

                {/* KPI Card 5: Revenue at Risk */}
                <div onClick={() => setActiveTab("revenue")} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm relative overflow-hidden group hover:border-purple-400 transition-all duration-200 cursor-pointer">
                  <div className="absolute right-3 top-3 w-10 h-10 bg-purple-50 text-purple-600 rounded-xl flex items-center justify-center">
                    <span className="text-lg font-bold">RM</span>
                  </div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t("dashboard.revenueAtRisk")}</h4>
                  <div className="text-[20px] font-display font-bold text-slate-900 mt-2.5">
                    RM {(liveStats.revenueAtRisk).toLocaleString()}
                  </div>
                  <div className="flex items-center text-[10px] font-semibold text-slate-400 mt-2">
                    <span>Live</span>
                  </div>
                </div>

              </div>

              {/* Main targeting layout splits: Left (Manifest, Trace, Charts) - Right (Analysis panel, Copilot) */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                
                {/* Left Area (Col 7) */}
                <div className="xl:col-span-7 space-y-6">
                  
                  {/* High Risk Shipments manifests table panel */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-5">
                    <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                      <div>
                        <h3 className="font-display font-bold text-slate-800 text-sm tracking-wide uppercase">
                          {t("dashboard.shipmentsIntelligenceLedger")}
                        </h3>
                        <p className="text-xs text-slate-400">
                          {t("dashboard.shipmentsShown", { shown: filteredShipments.length, total: shipments.length })}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <ExportButton shipments={filteredShipments} />
                        <button
                          onClick={() => setShowDailyReport(true)}
                          className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition-colors uppercase tracking-wider"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Daily Report
                        </button>
                        <button 
                          onClick={() => setActiveTab("mawb")}
                          className="text-xs font-extrabold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors uppercase tracking-wider px-3 py-1.5 rounded-lg shadow-sm flex items-center gap-1"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          {t("dashboard.importEml")}
                        </button>
                        <button 
                          onClick={() => setActiveTab("flights")}
                          className="text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors uppercase tracking-wider px-3 py-1.5 rounded-lg border border-slate-200"
                        >
                          {t("dashboard.viewFlights")}
                        </button>
                      </div>
                    </div>

                    {/* Search & Filter Bar */}
                    <div className="mt-4 mb-3">
                      <SearchBar
                        searchQuery={searchQuery}
                        setSearchQuery={setSearchQuery}
                        riskFilter={riskFilter}
                        setRiskFilter={setRiskFilter}
                        originFilter={originFilter}
                        setOriginFilter={setOriginFilter}
                        statusFilter={statusFilter}
                        setStatusFilter={setStatusFilter}
                        shipments={shipments}
                      />
                    </div>

                    <div className="overflow-x-auto mt-3">
                      <table className="w-full text-left text-sm border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100 text-slate-400 text-xs font-semibold uppercase">
                            <th className="py-3 px-2 cursor-pointer hover:text-slate-600 transition select-none" onClick={() => toggleSort("rank")}>
                              {t("dashboard.rank")} <SortIcon field="rank" />
                            </th>
                            <th className="py-3 px-2 cursor-pointer hover:text-slate-600 transition select-none" onClick={() => toggleSort("mawb")}>
                              {t("dashboard.mawbCode")} <SortIcon field="mawb" />
                            </th>
                            <th className="py-3 px-2">{t("dashboard.flight")}</th>
                            <th className="py-3 px-2 cursor-pointer hover:text-slate-600 transition select-none" onClick={() => toggleSort("origin")}>
                              {t("dashboard.origin")} <SortIcon field="origin" />
                            </th>
                            <th className="py-3 px-2">{t("dashboard.commodityClass")}</th>
                            <th className="py-3 px-2 text-center cursor-pointer hover:text-slate-600 transition select-none" onClick={() => toggleSort("riskScore")}>
                              {t("dashboard.threatScore")} <SortIcon field="riskScore" />
                            </th>
                            <th className="py-3 px-2 text-center">{t("dashboard.customsLane")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredShipments.length === 0 && (
                            <tr>
                              <td colSpan={7} className="py-12 text-center">
                                <p className="text-xs font-bold text-slate-400">{t("dashboard.noShipmentsMatch")}</p>
                                <p className="text-[11px] text-slate-300 mt-1">{t("dashboard.tryAdjustingFilters")}</p>
                              </td>
                            </tr>
                          )}
                          {paginatedShipments.map((ship) => {
                            const isSelected = selectedMawb === ship.mawb;
                            const flagMap: Record<string, string> = {
                              PVG: "🇨🇳", SZX: "🇨🇳", DXB: "🇦🇪", SIN: "🇸🇬", HKG: "🇭🇰", NRT: "🇯🇵"
                            };

                            return (
                              <tr
                                key={ship.id}
                                onClick={() => handleSelectShipment(ship.mawb)}
                                onDoubleClick={() => setDetailShipment(ship)}
                                className={`group border-b border-slate-50 hover:bg-slate-50/80 cursor-pointer transition-colors ${
                                  isSelected ? "bg-indigo-50/50 font-bold text-slate-900" : ""
                                }`}
                              >
                                <td className="py-3 px-2 font-mono text-xs text-slate-400">{ship.rank}</td>
                                <td className="py-3 px-2">
                                  <span className="font-mono text-indigo-600 font-bold hover:underline">
                                    {ship.mawb}
                                  </span>
                                </td>
                                <td className="py-3 px-2 font-mono text-xs text-slate-700">{ship.flight}</td>
                                <td className="py-3 px-2">
                                  <span className="mr-1 text-base">{flagMap[ship.origin] || "🌐"}</span>
                                  <span className="font-mono text-slate-700">{ship.origin}</span>
                                </td>
                                <td className="py-3 px-2 text-slate-600 font-medium">{ship.commodity}</td>
                                <td className="py-3 px-2 text-center">
                                  <span className={`inline-block w-8 py-0.5 rounded font-bold font-mono text-xs text-white ${
                                    ship.riskScore >= 85 ? "bg-red-500" : "bg-orange-500"
                                  }`}>
                                    {ship.riskScore}
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-center">
                                  <div className="flex items-center justify-center gap-1.5">
                                    <span className={`inline-block py-1 px-2.5 rounded-lg text-[10px] font-extrabold tracking-wide border ${
                                      ship.status === "RED LANE"
                                        ? "bg-red-50 text-red-600 border-red-200"
                                        : ship.status === "INSPECT"
                                        ? "bg-amber-50 text-amber-600 border-amber-200"
                                        : "bg-emerald-50 text-emerald-600 border-emerald-200"
                                    }`}>
                                      {ship.status}
                                    </span>
                                    <button
                                      onClick={(e) => { e.stopPropagation(); setDetailShipment(ship); }}
                                      className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-slate-200"
                                      title={t("dashboard.viewDetails")}
                                    >
                                      <Eye className="w-3.5 h-3.5 text-slate-400" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {filteredShipments.length > 0 && (
                      <div className="flex items-center justify-between mt-4 px-1">
                        <p className="text-xs text-slate-400">
                          Showing {(page - 1) * rowsPerPage + 1}&ndash;{Math.min(page * rowsPerPage, filteredShipments.length)} of {filteredShipments.length}
                        </p>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setPage(p => Math.max(1, p - 1))}
                            disabled={page === 1}
                            className={`px-2.5 py-1 rounded text-xs font-semibold transition-all ${
                              page === 1
                                ? "text-slate-300 cursor-not-allowed"
                                : "text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            &larr; Prev
                          </button>
                          {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                            <button
                              key={p}
                              onClick={() => setPage(p)}
                              className={`w-7 h-7 rounded text-xs font-bold transition-all ${
                                p === page
                                  ? "bg-indigo-600 text-white"
                                  : "text-slate-500 hover:bg-slate-100"
                              }`}
                            >
                              {p}
                            </button>
                          ))}
                          <button
                            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                            disabled={page === totalPages}
                            className={`px-2.5 py-1 rounded text-xs font-semibold transition-all ${
                              page === totalPages
                                ? "text-slate-300 cursor-not-allowed"
                                : "text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            Next &rarr;
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Dynamic LangGraph state flow visualizer component */}
                  <LangGraphVisualizer
                    nodes={nodeTrace}
                    selectedNodeId={selectedNodeId}
                    setSelectedNodeId={setSelectedNodeId}
                  />

                  {/* Side-by-side Dataviz Charts (Pie & Line Charts from recharts) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    
                    {/* Recharts Pie Chart: Risk Score Distribution */}
                    <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                      <h4 className="font-display font-bold text-slate-800 text-sm flex items-center gap-2">
                        <span className="w-2.5 h-2.5 bg-red-500 rounded-full"></span>
                        {t("dashboard.riskScoreDistribution")}
                      </h4>
                      <p className="text-[11px] text-slate-500 mb-2">{t("dashboard.totalIngestLedger")}</p>
                      
                      <div className="h-44 flex items-center justify-center relative">
                        <ResponsiveContainer width="100%" height="90%">
                          <PieChart>
                            <Pie
                              data={riskDistributionData}
                              cx="50%"
                              cy="50%"
                              innerRadius={45}
                              outerRadius={65}
                              paddingAngle={4}
                              dataKey="value"
                            >
                              {riskDistributionData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip formatter={(v) => [`${v} MAWBs`]} />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute text-center">
                          <p className="text-xl font-bold text-slate-800 font-mono">2,453</p>
                          <p className="text-[9px] text-indigo-650 font-bold uppercase tracking-wider">{t("dashboard.totalMawbsLabel")}</p>
                        </div>
                      </div>

                      {/* Legend details */}
                      <div className="grid grid-cols-3 gap-2 border-t border-slate-50 pt-3 text-[10px] text-center font-semibold">
                        <div>
                          <div className="text-red-500">● {t("dashboard.highRiskPctLabel")}</div>
                          <p className="font-mono text-slate-500">84 (3.4%)</p>
                        </div>
                        <div>
                          <div className="text-orange-500">● {t("dashboard.medRiskPctLabel")}</div>
                          <p className="font-mono text-slate-500">312 (12.7%)</p>
                        </div>
                        <div>
                          <div className="text-emerald-500">● {t("dashboard.lowRiskPctLabel")}</div>
                          <p className="font-mono text-slate-500">2,057 (83.9%)</p>
                        </div>
                      </div>
                    </div>

                    {/* Recharts Line Chart: 7-Day Trend of Threats */}
                    <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                      <h4 className="font-display font-bold text-slate-800 text-sm flex items-center gap-2">
                        <TrendingUp className="text-indigo-600 w-4.5 h-4.5" />
                        {t("dashboard.riskTrend7Days")}
                      </h4>
                      <p className="text-[11px] text-slate-500 mb-2">{t("dashboard.dailyVolumetric")}</p>
                      
                      <div className="h-44 pt-2">
                        <ResponsiveContainer width="100%" height="95%">
                          <LineChart data={riskTrendData}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                            <XAxis dataKey="name" stroke="#94a3b8" fontSize={9} tickLine={false} />
                            <YAxis stroke="#94a3b8" fontSize={9} tickLine={false} width={20} />
                            <Tooltip />
                            <Line type="monotone" dataKey="High" stroke="#ef4444" strokeWidth={2.5} dot={{ r: 3 }} />
                            <Line type="monotone" dataKey="Medium" stroke="#f97316" strokeWidth={2.5} dot={{ r: 3 }} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                  </div>

                </div>

                {/* Right Area (Col 5) */}
                <div className="xl:col-span-5 space-y-6">

                  {/* Section A: Selected Flight Targets metrics */}
                  <div id="flight-targeting shadow" className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                    <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4.5">
                      <h4 className="font-display font-bold text-slate-800 text-xs tracking-wider uppercase">
                        {t("dashboard.activeFlightTargetingView")}
                      </h4>
                      <span className="bg-slate-100 text-slate-600 font-mono font-bold text-[10px] px-2 py-0.5 rounded">
                        {selectedFlight.terminal}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 mt-3">
                      <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center shrink-0 border border-indigo-100 shadow-inner">
                        <Plane className="w-7 h-7 text-indigo-600 transform rotate-45" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-400 font-sans">{t("dashboard.flight")}</span>
                          <span className="text-xl font-extrabold text-slate-900 font-mono">{selectedFlightCode}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50/50 px-2.5 py-0.5 rounded-lg w-max mt-1">
                          <MapPin className="w-3 h-3" />
                          <span>{selectedFlight.origin} &mdash;&gt; {selectedFlight.dest}</span>
                        </div>
                      </div>

                      {/* Flight aircraft vector image overlay */}
                      <div className="hidden sm:block">
                        <div className="bg-slate-900 p-2 px-3.5 rounded-xl text-center shadow-sm border border-slate-800 text-white font-mono text-[10px]">
                          <span className="text-indigo-400 font-bold block mb-0.5 text-center">ETA</span>
                          {selectedFlight.eta}
                        </div>
                      </div>
                    </div>

                    {/* Flight status telemetry metrics */}
                    <div className="grid grid-cols-4 gap-2 mt-5 text-center">
                      <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">{t("dashboard.totalMawb")}</span>
                        <span className="text-lg font-bold font-mono text-slate-800">{selectedFlight.totalMAWB}</span>
                      </div>
                      <div className="p-2.5 bg-red-50/60 rounded-xl border border-red-100">
                        <span className="text-[10px] text-red-500 font-bold uppercase tracking-wider block">{t("dashboard.highRisk")}</span>
                        <span className="text-lg font-bold font-mono text-red-600">{selectedFlight.highRiskCount}</span>
                      </div>
                      <div className="p-2.5 bg-orange-50/60 rounded-xl border border-orange-100">
                        <span className="text-[10px] text-amber-500 font-bold uppercase tracking-wider block">{t("dashboard.watchlistHits")}</span>
                        <span className="text-lg font-bold font-mono text-amber-600">{selectedFlight.watchlistHits}</span>
                      </div>
                      <div className="p-2.5 bg-purple-50/60 rounded-xl border border-purple-100">
                        <span className="text-[10px] text-purple-500 font-bold uppercase tracking-wider block">{t("dashboard.riskSum")}</span>
                        <span className="text-xs font-bold font-mono text-purple-700 block mt-1.5">
                          RM {Math.round(selectedFlight.revenueRisk / 1000)}K
                        </span>
                      </div>
                    </div>

                    <div className="bg-indigo-50/40 p-3 rounded-xl border border-indigo-100 mt-4 flex items-center justify-between text-xs text-indigo-950">
                      <span className="font-semibold">{t("dashboard.langgraphRecommended")}</span>
                      <span className="bg-indigo-600 text-white px-2.5 py-0.5 rounded-full font-bold font-mono text-[10px]">
                        {t("dashboard.inspectAirwayBills", { count: selectedFlight.recommendedExam })}
                      </span>
                    </div>

                  </div>

                  {/* Section B: Selected Shipment Analysis & Real-time AI advisory */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm relative">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                      <div>
                        <h4 className="font-display font-bold text-slate-800 text-xs tracking-wider uppercase">
                          {t("dashboard.selectedShipmentRiskAudit")}
                        </h4>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">MAWB: {selectedShipment.mawb}</p>
                      </div>
                      {isScanning && (
                        <div className="text-[10px] bg-indigo-50 text-indigo-600 px-2.5 py-0.5 rounded font-bold animate-pulse flex items-center gap-1">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          <span>{t("dashboard.aiScanning")}</span>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      {/* Risk Gauge */}
                      <div className="p-4 bg-red-50/50 rounded-xl border border-red-100 text-center flex flex-col justify-center items-center">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-red-500 mb-1">
                          {t("dashboard.riskThreatScore")}
                        </span>
                        <div className="text-4xl font-display font-extrabold text-red-600 font-mono">
                          {selectedShipment.riskScore}
                          <span className="text-sm font-sans text-slate-400 font-semibold">/100</span>
                        </div>
                        <span className="text-[10px] font-bold text-red-600 uppercase tracking-widest mt-1">
                          {t("dashboard.veryHighRisk")}
                        </span>
                      </div>

                      {/* Manifest details Summary */}
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between border-b border-slate-50 pb-1">
                          <span className="text-slate-400">{t("dashboard.flightOrigin")}</span>
                          <span className="font-semibold text-slate-800">{selectedShipment.flight} / {selectedShipment.origin}</span>
                        </div>
                        <div className="flex justify-between border-b border-slate-100 pb-1">
                          <span className="text-slate-400">{t("dashboard.commodity")}</span>
                          <span className="font-semibold text-slate-800">{selectedShipment.commodity}</span>
                        </div>
                        <div className="flex justify-between border-b border-slate-100 pb-1">
                          <span className="text-slate-400">{t("dashboard.declaredValue")}</span>
                          <span className="font-semibold text-slate-800 font-mono">USD {selectedShipment.declaredValue.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between border-b border-slate-100 pb-1">
                          <span className="text-slate-400">{t("dashboard.estPriceAvg")}</span>
                          <span className="font-semibold text-amber-600 font-mono">USD {selectedShipment.estMarketValue.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{t("dashboard.hsSuggestion")}</span>
                          <span className="font-mono font-bold text-indigo-650">{selectedShipment.hsSuggestion}</span>
                        </div>
                      </div>
                    </div>

                    {/* Trade Partners details */}
                    <div id="shipper-consignee-meta" className="grid grid-cols-2 gap-3 mt-4 text-[11px] p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <div>
                        <span className="text-slate-400 font-bold uppercase tracking-wider block text-[9px]">{t("dashboard.shipperExporter")}</span>
                        <span className="font-bold text-slate-800 line-clamp-1">{selectedShipment.shipper}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 font-bold uppercase tracking-wider block text-[9px]">{t("dashboard.consigneeImporter")}</span>
                        <span className="font-bold text-slate-800 line-clamp-1">{selectedShipment.consignee}</span>
                      </div>
                    </div>

                    {/* Risk Factors checklist items progress indicators */}
                    <div className="mt-4">
                      <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 font-mono">
                        {t("dashboard.activeRiskScoring")}
                      </h5>
                      <div className="space-y-1.5">
                        {selectedShipment.riskFactors.map((factor, idx) => (
                          <div key={idx} className="flex items-center justify-between text-xs p-1.5 bg-slate-50/50 hover:bg-slate-50 rounded border border-slate-100">
                            <span className="text-slate-600 font-semibold">{factor.name}</span>
                            <span className="text-red-500 font-mono font-bold font-semibold bg-red-50 px-1.5 py-0.2 rounded">
                              +{factor.score}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* REAL LIVE SYNERGIZED GENAI TEXT BLOCK */}
                    <div className="mt-4 border-t border-slate-100 pt-4">
                      <h5 className="text-[10px] font-bold text-slate-800 uppercase tracking-widest mb-2 font-mono flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                        {t("dashboard.aiExecutiveNarrative")}
                      </h5>
                      <div className="p-3.5 bg-slate-900 text-slate-200 text-xs rounded-xl font-sans leading-relaxed border border-slate-800 mb-2">
                        {selectedShipment.dynamicSummary ? (
                          <div id="real-dynamic-summary" className="space-y-2">
                            {selectedShipment.dynamicSummary.split("\n\n").map((para, i) => (
                              <p key={i}>{para}</p>
                            ))}
                          </div>
                        ) : (
                          <p className="text-slate-400 italic font-mono text-[11px]">
                            {t("dashboard.analyzingMetadata")}
                          </p>
                        )}
                      </div>

                      {/* Tactical Action tag */}
                      <div className="bg-slate-900 text-white p-3.5 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
                        <div>
                          <div className="text-[9px] text-slate-400 font-extrabold uppercase font-mono tracking-widest">{t("dashboard.targetingLaneRecommendation")}</div>
                          <div className="font-semibold text-sm tracking-wide text-amber-400">
                            {selectedShipment.status}{t("dashboard.physicalExam")}
                          </div>
                        </div>
                        <button 
                          onClick={() => {
                            setActiveTab("copilot");
                            handleSendMessage(`Draft custom seizure incident report for MAWB ${selectedShipment.mawb}`);
                          }}
                          className="bg-indigo-600 hover:bg-indigo-700 font-bold transition-all text-white text-[10px] px-3.5 py-1.5 rounded-lg tracking-wide uppercase"
                        >
                          {t("dashboard.actionsBrief")}
                        </button>
                      </div>
                    </div>

                    {/* Render House airway-bills list if manifest exists */}
                    {selectedShipment.hawbList && selectedShipment.hawbList.length > 0 && (
                      <div className="mt-4 border-t border-slate-150 pt-4 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h5 className="text-[10px] font-bold text-slate-800 uppercase tracking-widest font-mono flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                            {t("dashboard.associatedHawbs")} ({selectedShipment.hawbList.length})
                          </h5>
                          <span className="bg-emerald-50 text-emerald-800 text-[8px] font-mono font-bold px-2 py-0.5 rounded uppercase tracking-wide">
                            {t("dashboard.fhlVerified")}
                          </span>
                        </div>
                        <div className="space-y-2 max-h-[160px] overflow-y-auto pr-1">
                          {selectedShipment.hawbList.map((h, i) => (
                            <div 
                              key={i} 
                              className={`p-2.5 rounded-xl border text-[11px] ${
                                h.watchlistMatch 
                                  ? "bg-amber-50/40 border-amber-300 shadow-sm" 
                                  : "bg-slate-50 border-slate-100"
                              }`}
                            >
                              <div className="flex justify-between items-start">
                                <div>
                                  <span className="font-mono font-black text-indigo-600">HAWB: {h.hawb}</span>
                                  <p className="font-bold text-slate-800 mt-0.5">{h.commodity}</p>
                                  <p className="text-[9px] text-slate-500 mt-0.5 font-mono">{t("common.shipper")} {h.shipper}</p>
                                  <p className="text-[9px] text-slate-500 font-mono">{t("common.consignee")} {h.consignee}</p>
                                </div>
                                <div className="text-right flex flex-col items-end shrink-0">
                                  <span className="font-mono text-[10px] text-slate-600 font-bold block">{h.pieces} pcs</span>
                                  <span className="font-mono text-[10px] text-slate-400 block">{h.weight} kg</span>
                                  {h.watchlistMatch && (
                                    <span className="bg-amber-100 text-amber-800 border border-amber-200 text-[8px] font-mono font-extrabold px-1.5 py-0.2 rounded mt-1.5 inline-block uppercase tracking-wide">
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

                  </div>

                  {/* Section C: Sidebar Copilot Mini-Chat Box */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                    <h4 className="font-display font-bold text-slate-800 text-xs tracking-wider uppercase flex items-center gap-2 mb-3.5">
                      <Bot className="w-4 h-4 text-indigo-600" />
                      {t("dashboard.acipQuickCopilot")}
                    </h4>

                    {/* Latest answer bubble */}
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs text-slate-700 leading-relaxed mb-3">
                      <div className="font-bold text-indigo-700 text-[10px] uppercase font-mono tracking-widest mb-1">
                        {t("dashboard.latestIntelligenceFeed")}
                      </div>
                      <p className="line-clamp-3">
                        {chatMessages[chatMessages.length - 1]?.content}
                      </p>
                    </div>

                    <div className="flex gap-2">
                      <button 
                        onClick={() => {
                          setActiveTab("copilot");
                          handleSendMessage("Show high-risk shipments from PVG");
                        }}
                        className="flex-1 bg-indigo-50 text-indigo-700 hover:bg-indigo-100/60 border border-indigo-100 py-2 rounded-xl text-[10px] font-bold text-center"
                      >
                        {t("dashboard.pvgThreatList")}
                      </button>
                      <button 
                        onClick={() => {
                          setActiveTab("copilot");
                          handleSendMessage(`Audit consortia watchlist risk on consignee ${selectedShipment.consignee}`);
                        }}
                        className="flex-1 bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200 py-2 rounded-xl text-[10px] font-bold text-center"
                      >
                        {t("dashboard.auditConsignee")}
                      </button>
                    </div>

                    <button
                      onClick={() => setActiveTab("copilot")}
                      className="w-full mt-2.5 text-center bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-2 rounded-xl block shadow-sm"
                    >
                      {t("dashboard.enterFullAiWorkspace")}
                    </button>
                  </div>

                </div>

              </div>

            </div>
          )}

          {/* Tab 2: Inbound Flights list */}
          {activeTab === "flights" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div>
                  <h3 className="font-display font-bold text-slate-800 text-lg tracking-wide uppercase">{t("flights.inboundCargoFlightTriage")}</h3>
                  <p className="text-xs text-slate-500">{t("flights.liveOperationalListings")}</p>
                </div>
                <div className="flex gap-2">
                  <span className="bg-emerald-50 text-emerald-700 border border-emerald-100 font-mono text-xs px-3 py-1 rounded">
                    {t("flights.activePlanesToday", { count: 142 })}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {flights.map((flight) => (
                  <div 
                    key={flight.flight}
                    onClick={() => {
                      setSelectedFlightCode(flight.flight);
                      const relatedShip = MOCK_SHIPMENTS.find(s => s.flight === flight.flight);
                      if (relatedShip) {
                        setSelectedMawb(relatedShip.mawb);
                      }
                      setActiveTab("dashboard");
                    }}
                    className={`p-5 rounded-2xl cursor-pointer border transition-all ${
                      selectedFlightCode === flight.flight 
                        ? "border-indigo-600 bg-indigo-50/20 shadow-sm ring-2 ring-indigo-50" 
                        : "border-slate-200 bg-white hover:border-indigo-300"
                    }`}
                  >
                    <div className="flex items-center justify-between pointer-events-none">
                      <span className="text-xl font-bold font-mono text-slate-900">{flight.flight}</span>
                      <span className="bg-slate-100 text-slate-600 font-semibold font-mono text-[10px] px-2 py-0.5 rounded">
                        {flight.terminal}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-bold text-indigo-600 mt-2">
                      <span>{flight.origin}</span>
                      <span>&rarr;</span>
                      <span>{flight.dest}</span>
                      <span className="text-slate-400 font-normal font-sans">| {t("flights.eta")}: {flight.eta}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mt-4 text-xs font-semibold pt-3 border-t border-slate-100 text-slate-600">
                      <div>
                        <span className="text-slate-400 text-[10px] block font-normal uppercase">{t("flights.manifestBills")}</span>
                        <span>{flight.totalMAWB} {t("flights.airwayBills")}</span>
                      </div>
                      <div>
                        <span className="text-red-500 text-[10px] block font-normal uppercase">{t("flights.highThreatMatches")}</span>
                        <span className="text-red-600">{flight.highRiskCount} {t("flights.flagged")}</span>
                      </div>
                      <div>
                        <span className="text-amber-500 text-[10px] block font-normal uppercase">{t("dashboard.watchlistHits")}</span>
                        <span className="text-amber-600">{flight.watchlistHits} {t("flights.active")}</span>
                      </div>
                      <div>
                        <span className="text-purple-500 text-[10px] block font-normal uppercase">{t("flights.revenueRiskSum")}</span>
                        <span className="text-purple-700">RM {flight.revenueRisk.toLocaleString()}</span>
                      </div>
                    </div>
                    
                    <div className="mt-3 text-[10px] text-center text-indigo-750 bg-indigo-50/50 py-1.5 rounded-lg font-bold pointer-events-none uppercase tracking-wide">
                      {t("flights.selectFlightOnConsole")}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab 2.5: MAWB Intelligence Manifest Importer */}
          {activeTab === "mawb" && (
            <ManifestImporter 
              watchlists={watchlists}
              onIngestCargoManifest={handleIngestCargoManifest}
              onBindHouseManifest={handleBindHouseManifest}
              activeShipments={shipments}
              addToast={addToast}
            />
          )}

          {/* Tab 3: Watchlists Management & Infractions */}
          {activeTab === "watchlists" && (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
              
              {/* Infraction List */}
              <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
                <div>
                  <h3 className="font-display font-bold text-slate-800 text-sm uppercase tracking-wide">{t("watchlists.activeWatchlistDatabase")}</h3>
                  <p className="text-xs text-slate-500">{t("watchlists.entitiesFlagged")}</p>
                </div>

                <div className="space-y-3">
                  {watchlists.map((w) => (
                    <div key={w.id} className="p-4 rounded-xl border border-slate-100 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{w.entity}</span>
                          <span className="bg-slate-250 text-slate-600 text-[9px] px-2 py-0.5 rounded uppercase font-bold">
                            {w.type}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed font-semibold pr-4">{w.reason}</p>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className={`px-2.5 py-1 text-xs font-bold rounded-lg ${
                          w.threatLevel === "High" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"
                        }`}>
                          {w.threatLevel === "High" ? t("watchlists.highOption") : t("watchlists.mediumOption")} {t("watchlists.threatSuffix")}
                        </span>
                        <button 
                          onClick={async () => {
                            try {
                              await apiFetch(`/api/watchlists/${w.id}`, { method: "DELETE" });
                              setWatchlists(prev => prev.filter(item => item.id !== w.id));
                            } catch {
                              addToast("error", "API Error", "Failed to delete watchlist entry.");
                            }
                          }}
                          className="text-[10px] text-slate-400 hover:text-red-500 font-bold uppercase transition"
                        >
                          {t("watchlists.clearRecord")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Add New Watchlist Target form */}
              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
                <h4 className="font-display font-bold text-slate-800 uppercase tracking-wider text-xs">
                  {t("watchlists.registerWatchlistEntity")}
                </h4>
                <p className="text-xs text-slate-500">
                  {t("watchlists.addingEntityAutoScans")}
                </p>

                <form onSubmit={handleAddWatchlist} className="space-y-4 text-xs">
                  <div>
                    <label className="block text-slate-500 font-semibold mb-1">{t("watchlists.entityName")}</label>
                    <input 
                      type="text" 
                      placeholder={t("watchlists.entityNamePlaceholder")} 
                      value={newEntityName}
                      onChange={(e) => setNewEntityName(e.target.value)}
                      className="w-full bg-slate-50 rounded-xl border border-slate-200 p-2.5 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-150 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-500 font-semibold mb-1">{t("watchlists.entityType")}</label>
                      <select 
                        value={newEntityType}
                        onChange={(e) => setNewEntityType(e.target.value)}
                        className="w-full bg-slate-50 rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-indigo-150 focus:border-indigo-500 focus:outline-none"
                      >
                        <option>{t("watchlists.consigneeOption")}</option>
                        <option>{t("watchlists.shipperOption")}</option>
                        <option>{t("watchlists.forwarderOption")}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-500 font-semibold mb-1">{t("watchlists.threatAssessment")}</label>
                      <select 
                        value={newEntityThreat}
                        onChange={(e) => setNewEntityThreat(e.target.value)}
                        className="w-full bg-slate-50 rounded-xl border border-slate-200 p-2 text-xs focus:ring-2 focus:ring-indigo-150 focus:border-indigo-500 focus:outline-none"
                      >
                        <option>{t("watchlists.highOption")}</option>
                        <option>{t("watchlists.mediumOption")}</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-500 font-semibold mb-1">{t("watchlists.operationalAuditReason")}</label>
                    <textarea 
                      placeholder={t("watchlists.auditReasonPlaceholder")}
                      value={newEntityReason}
                      onChange={(e) => setNewEntityReason(e.target.value)}
                      rows={3}
                      className="w-full bg-slate-50 rounded-xl border border-slate-200 p-2.5 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-155 focus:border-indigo-500 focus:outline-none"
                    ></textarea>
                  </div>

                  <button 
                    type="submit"
                    className="w-full bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-200 hover:border-slate-350 transition-all font-bold py-2.5 rounded-xl block shadow-sm"
                  >
                    {t("watchlists.injectWatchlistTarget")}
                  </button>
                </form>
              </div>

            </div>
          )}

          {/* Tab 4: Historical Seizure cases */}
          {activeTab === "seizures" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
              <div>
                <h3 className="font-display font-bold text-slate-800 text-lg uppercase tracking-wider">{t("seizures.historicalSeizureLedger")}</h3>
                <p className="text-xs text-slate-500">{t("seizures.auditingTaxRecoveries")}</p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-400 text-xs font-semibold uppercase">
                      <th className="py-3 px-2">{t("seizures.caseId")}</th>
                      <th className="py-3 px-2">{t("seizures.mawbAirBill")}</th>
                      <th className="py-3 px-2">{t("seizures.commodityClass")}</th>
                      <th className="py-3 px-2">{t("seizures.dischargeValuation")}</th>
                      <th className="py-3 px-2 text-slate-right text-right">{t("seizures.taxProtectionRecovered")}</th>
                      <th className="py-3 px-2 text-center">{t("seizures.closureStamp")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-50">
                      <td className="py-3.5 px-2 font-mono font-bold text-slate-700">MY-KLIA-2026-081</td>
                      <td className="py-3.5 px-2 font-mono text-indigo-600 font-semibold">23212049102</td>
                      <td className="py-3.5 px-2 text-slate-600">Lithium Batteries</td>
                      <td className="py-3.5 px-2 text-slate-600">$45,000 declared (Market: $180,000)</td>
                      <td className="py-3.5 px-2 text-right font-mono font-bold text-indigo-650">RM 240,000</td>
                      <td className="py-3.5 px-2 text-center">
                        <span className="bg-emerald-50 text-emerald-700 font-bold text-[10px] px-2 py-1 rounded">
                          {t("seizures.closedCompleted")}
                        </span>
                      </td>
                    </tr>
                    <tr className="border-b border-slate-50">
                      <td className="py-3.5 px-2 font-mono font-bold text-slate-700">MY-KLIA-2026-079</td>
                      <td className="py-3.5 px-2 font-mono text-indigo-600 font-semibold">17688204910</td>
                      <td className="py-3.5 px-2 text-slate-600">Replica designer apparel</td>
                      <td className="py-3.5 px-2 text-slate-600">$5,000 declared (Market: $120,000)</td>
                      <td className="py-3.5 px-2 text-right font-mono font-bold text-indigo-650">RM 460,000</td>
                      <td className="py-3.5 px-2 text-center">
                        <span className="bg-emerald-50 text-emerald-700 font-bold text-[10px] px-2 py-1 rounded">
                          {t("seizures.closedCompleted")}
                        </span>
                      </td>
                    </tr>
                    <tr className="border-b border-slate-50">
                      <td className="py-3.5 px-2 font-mono font-bold text-slate-700">MY-KLIA-2026-068</td>
                      <td className="py-3.5 px-2 font-mono text-indigo-600 font-semibold">88812049102</td>
                      <td className="py-3.5 px-2 text-slate-600">Dual-use valves</td>
                      <td className="py-3.5 px-2 text-slate-600">$3,000 declared (Market: $90,000)</td>
                      <td className="py-3.5 px-2 text-right font-mono font-bold text-indigo-650">RM 350,000</td>
                      <td className="py-3.5 px-2 text-center">
                        <span className="bg-emerald-50 text-emerald-700 font-bold text-[10px] px-2 py-1 rounded">
                          {t("seizures.closedCompleted")}
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 5: Revenue Analytics */}
          {activeTab === "revenue" && (
            <div className="space-y-6">
              
              {/* Stat Bento Grids */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm text-center">
                  <h4 className="text-slate-400 text-xs font-bold uppercase tracking-wider">{t("revenue.grossTariffRecoveriesYtd")}</h4>
                  <p className="text-3xl font-display font-extrabold text-indigo-650 mt-2">RM 24,800,000</p>
                  <p className="text-[11px] text-emerald-600 mt-2 font-semibold">{t("revenue.compoundingIncreaseYoy")}</p>
                </div>
                <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm text-center">
                  <h4 className="text-slate-400 text-xs font-bold uppercase tracking-wider">{t("revenue.estimatedRevenueSafeguarded")}</h4>
                  <p className="text-3xl font-display font-extrabold text-emerald-600 mt-2">RM 48,200,000</p>
                  <p className="text-[11px] text-slate-500 mt-2 font-semibold">{t("revenue.preventedUndervaluation")}</p>
                </div>
                <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm text-center">
                  <h4 className="text-slate-400 text-xs font-bold uppercase tracking-wider">{t("revenue.averageTargetLeakRate")}</h4>
                  <p className="text-3xl font-display font-extrabold text-slate-800 mt-2">4.8% GDP</p>
                  <p className="text-[11px] text-red-500 mt-2 font-semibold">{t("revenue.concentratedHighTech")}</p>
                </div>
              </div>

              {/* Bar charts comparing commodity undervaluation average risk scores */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                <h4 className="font-display font-bold text-slate-800 text-sm mb-4 uppercase">
                  {t("revenue.averageCommodityThreatScore")}
                </h4>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="95%">
                    <BarChart data={originRiskBreakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="name" stroke="#94a3b8" fontSize={9} />
                      <YAxis stroke="#94a3b8" fontSize={9} />
                      <Tooltip />
                      <Bar dataKey="RiskScoreAverage" fill="#4f46e5" radius={[4, 4, 0, 0]} barSize={40} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

            </div>
          )}

          {/* Tab 6: Network analysis */}
          {activeTab === "network" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6 text-center">
              <div className="max-w-2xl mx-auto space-y-3">
                <span className="bg-indigo-50 text-indigo-700 text-[10px] font-bold px-2 px-2.5 py-0.5 rounded tracking-wide uppercase">
                  {t("network.networkAnalysis")}
                </span>
                <h3 className="font-display font-bold text-slate-900 text-lg">{t("network.tradeRouteMapping")}</h3>
                <p className="text-slate-500 text-xs leading-relaxed">
                  {t("network.originCountryBreakdown")}
                </p>
              </div>

              {/* Interactive simulated layout of network dots */}
              <div id="simulated-link-canvas" className="h-96 bg-[#0f172a] rounded-2xl relative overflow-hidden flex items-center justify-center border border-slate-800 shadow-inner">
                {/* Connecting lines SVG overlay */}
                <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-40">
                  <line x1="15%" y1="20%" x2="50%" y2="50%" stroke="#4f46e5" strokeWidth="2" strokeDasharray="4" />
                  <line x1="85%" y1="25%" x2="50%" y2="50%" stroke="#e11d48" strokeWidth="2" strokeDasharray="4" />
                  <line x1="25%" y1="75%" x2="50%" y2="50%" stroke="#4f46e5" strokeWidth="1" />
                  <line x1="75%" y1="80%" x2="50%" y2="50%" stroke="#e11d48" strokeWidth="1.5" />
                  <line x1="15%" y1="20%" x2="25%" y2="75%" stroke="#38bdf8" strokeWidth="1" />
                  <line x1="85%" y1="25%" x2="75%" y2="80%" stroke="#f59e0b" strokeWidth="1" />
                </svg>

                {/* Nodes rendering floating elements */}
                <div className="absolute top-[20%] left-[15%] text-center">
                  <div className="w-8 h-8 rounded-full bg-indigo-500/20 border-2 border-indigo-500 flex items-center justify-center text-indigo-300 font-mono text-[9px] animate-pulse">PVG</div>
                  <span className="text-[10px] text-slate-400 mt-1 block">PVG Airport Cluster</span>
                </div>

                <div className="absolute top-[25%] right-[15%] text-center">
                  <div className="w-8 h-8 rounded-full bg-rose-500/20 border-2 border-rose-500 flex items-center justify-center text-rose-300 font-mono text-[9px] animate-pulse">SZX</div>
                  <span className="text-[10px] text-slate-400 mt-1 block">SZX Supplier Net</span>
                </div>

                {/* Centered Hub */}
                <div className="absolute top-[50%] left-[50%] transform -translate-x-1/2 -translate-y-1/2 text-center z-10">
                  <div className="w-16 h-16 rounded-full bg-indigo-500/10 border-2 border-indigo-500 flex flex-col items-center justify-center text-white scale-100 hover:scale-105 transition-all">
                    <span className="text-[10px] font-bold text-indigo-400 font-display">KLIA</span>
                    <span className="text-[8px] font-mono text-indigo-300/60">KUL HUB</span>
                  </div>
                  <span className="text-xs font-bold text-slate-300 mt-2 block">KLIA Customs Cargo</span>
                </div>

                <div className="absolute bottom-[25%] left-[25%] text-center">
                  <div className="w-8 h-8 rounded-full bg-sky-500/20 border-2 border-sky-400 flex items-center justify-center text-sky-200 font-mono text-[9px]">ABC</div>
                  <span className="text-[10px] text-slate-400 mt-1 block">ABC Trading</span>
                </div>

                <div className="absolute bottom-[20%] right-[25%] text-center">
                  <div className="w-8 h-8 rounded-full bg-orange-500/20 border-2 border-amber-400 flex items-center justify-center text-amber-200 font-mono text-[9px] animate-pulse">XYZ</div>
                  <span className="text-[10px] text-slate-400 mt-1 block">XYZ Sdn Bhd Flag</span>
                </div>

                <div className="absolute top-4 left-4 bg-slate-900/40 p-4 rounded-xl border border-white/5 text-left text-[11px] space-y-1 font-mono text-slate-300 backdrop-blur-sm">
                  <p className="text-amber-400 font-bold uppercase tracking-widest text-[9px] mb-1">Trace correlation details</p>
                  <p>● XYZ Sdn Bhd &lt;-&gt; Shenzhen Cluster (High factor covariance)</p>
                  <p>● Active risk vectors tracked: 42 connections</p>
                </div>
              </div>
            </div>
          )}

          {/* Tab 8: Administration */}
          {activeTab === "administration" && (
            <>
              {user?.role === "superadmin" && (
                <div className="mb-6 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display font-bold text-slate-800 text-sm uppercase tracking-wider flex items-center gap-2">
                      <Users className="w-4 h-4 text-indigo-600" />
                      Pending User Approvals
                    </h4>
                    <button onClick={fetchPendingUsers}
                      className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 uppercase tracking-wider">
                      {showPending ? "Refresh" : "Check pending"}
                    </button>
                  </div>
                  {showPending && pendingUsers.length === 0 && (
                    <p className="text-xs text-slate-400">No pending registrations.</p>
                  )}
                  {showPending && pendingUsers.length > 0 && (
                    <div className="space-y-3">
                      {pendingUsers.map((u: any) => (
                        <div key={u.email} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                          <div>
                            <p className="text-xs font-bold text-slate-800">{u.displayName}</p>
                            <p className="text-[10px] text-slate-400">{u.email}</p>
                            <p className="text-[9px] text-slate-300">{new Date(u.createdAt).toLocaleString()}</p>
                          </div>
                          <div className="flex gap-2">
                            <button onClick={() => handleApproveUser(u.email)}
                              className="text-[10px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 rounded-lg transition-colors">
                              Approve
                            </button>
                            <button onClick={() => handleRejectUser(u.email)}
                              className="text-[10px] font-bold text-white bg-red-500 hover:bg-red-600 px-3 py-1.5 rounded-lg transition-colors">
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <AdminPanel onClearData={handleClearData} onBackupData={handleBackupData} onResetData={handleResetData} />
            </>
          )}


          {/* Tab 7: Fully Immersive AI Copilot workspace */}
          {activeTab === "copilot" && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch min-h-[500px]">
              
              {/* Left Column Chat (Col 7) */}
              <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden h-[600px]">
                {/* Chat Panel Header */}
                <div className="bg-slate-50 border-b border-slate-150 px-6 py-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-indigo-50 rounded-lg flex items-center justify-center text-indigo-600">
                      <Sparkles className="w-4 h-4 text-indigo-500 fill-current animate-pulse" />
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-slate-800 text-sm">{t("copilot.aiCopilotTitle")}</h3>
                      <p className="text-[10px] text-slate-400 font-semibold font-mono uppercase tracking-wider">
                        {t("langgraph.automatingAnalysis")}
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={() => {
                      setChatMessages([
                        {
                          id: `m-init-${Date.now()}`,
                          role: "assistant",
                          content: "Agent logs flushed. Command console ready. What cargo manifest parameters would you like targeted?",
                          timestamp: "Now"
                        }
                      ]);
                      setActiveChatTrace(null);
                    }}
                    className="text-xs text-slate-400 hover:text-slate-600 font-semibold uppercase flex items-center gap-1 bg-white border border-slate-200 px-2.5 py-1 rounded-lg transition"
                  >
                    <RefreshCw className="w-3 h-3" />
                    {t("copilot.clearChat")}
                  </button>
                </div>

                {/* Chat Message Window Area */}
                <div id="copilot-thread-box" className="flex-1 p-6 overflow-y-auto space-y-4 bg-slate-50/30">
                  {chatMessages.map((msg, index) => {
                    const isBot = msg.role === "assistant";
                    return (
                      <div key={msg.id} className={`flex gap-3 max-w-[85%] ${isBot ? "" : "ml-auto flex-row-reverse"}`}>
                        
                        {/* Avatar */}
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs shrink-0 font-bold ${
                          isBot 
                            ? "bg-slate-900 text-white shadow-sm" 
                            : "bg-indigo-600 text-white"
                        }`}>
                          {isBot ? "AI" : "CO"}
                        </div>

                        {/* Speech Bubble */}
                        <div className={`p-4 rounded-2xl text-xs whitespace-pre-wrap leading-relaxed shadow-sm border ${
                          isBot 
                            ? "bg-white text-slate-800 border-slate-200/60 rounded-tl-none" 
                            : "bg-slate-900 text-white border-slate-800 rounded-tr-none"
                        }`}>
                          {msg.content}

                          {/* Render LangGraph thread log link inside assistant bubble */}
                          {msg.graphTrace && (
                            <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[10px] text-indigo-600 font-semibold font-mono">
                              <span>Trace Log: [UserQueryRouter &mdash;&gt; Complete]</span>
                              <button 
                                onClick={() => setActiveChatTrace(msg.graphTrace || null)}
                                className="bg-indigo-50/50 text-indigo-700 px-2.5 py-0.5 rounded font-bold hover:bg-indigo-100/70 border border-indigo-100 uppercase transition"
                              >
                                {activeChatTrace === msg.graphTrace ? "Inspecting" : "Inspect Trace"}
                              </button>
                            </div>
                          )}

                          <div className="text-[9px] text-slate-400 mt-2 text-right font-mono pr-1 pointer-events-none">
                            {msg.timestamp}
                          </div>
                        </div>

                      </div>
                    );
                  })}
                  {isTyping && (
                    <div className="flex gap-2 items-center text-xs text-slate-500 font-mono italic animate-pulse p-2">
                      <RefreshCw className="w-3 h-3 animate-spin text-indigo-600" />
                      Running LangGraph state steps & calling Gemini API...
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Pre-seed prompt pills */}
                <div className="px-6 py-2.5 bg-slate-50/70 border-t border-slate-100 flex gap-1.5 overflow-x-auto text-[10px] items-center">
                  <span className="font-bold text-slate-400 font-mono uppercase tracking-wider shrink-0 mr-1">{t("copilot.suggestions")}</span>
                  <button 
                    onClick={() => handleSendMessage("Show all high-risk shipments from PVG today")}
                    className="bg-white border border-slate-200 text-slate-700 hover:text-slate-950 font-semibold hover:border-slate-300 py-1 px-2.5 rounded-lg shrink-0 transition"
                  >
                    High-Risk from PVG
                  </button>
                  <button 
                    onClick={() => handleSendMessage("Analyze Shell Company risks for importer XYZ Sdn Bhd")}
                    className="bg-white border border-slate-200 text-slate-700 hover:text-slate-950 font-semibold hover:border-slate-300 py-1 px-2.5 rounded-lg shrink-0 transition"
                  >
                    XYZ Sdn Bhd Risk Analysis
                  </button>
                  <button 
                    onClick={() => handleSendMessage("Give me the summary stats of active watchlists")}
                    className="bg-white border border-slate-200 text-slate-700 hover:text-slate-950 font-semibold hover:border-slate-300 py-1 px-2.5 rounded-lg shrink-0 transition"
                  >
                    Watchlist Stats
                  </button>
                </div>

                {/* Message input */}
                <div className="bg-white p-4 border-t border-slate-200 flex gap-2">
                  <input 
                    type="text" 
                    placeholder={t("copilot.askAboutShipment")}
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
                    className="flex-1 bg-slate-50 rounded-xl border border-slate-200 px-4 py-2.5 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-150 focus:border-indigo-500 focus:outline-none focus:bg-white"
                  />
                  <button
                    onClick={() => handleSendMessage()}
                    className="bg-slate-900 hover:bg-slate-800 text-white rounded-xl px-4 py-2 flex items-center justify-center transition-colors shadow"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>

              </div>

              {/* Right Column (Col 5) LangGraph Real-time Agent Trace Logs */}
              <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col p-5 h-[600px] overflow-hidden">
                <div className="pb-3 border-b border-slate-100 mb-4">
                  <h4 className="font-display font-bold text-slate-800 text-sm">
                    {t("copilot.threadTrace")}
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    {t("copilot.inspectingLogs")}
                  </p>
                </div>

                {activeChatTrace ? (
                  <div className="flex-1 overflow-y-auto space-y-4">
                    {activeChatTrace.map((node, i) => (
                      <div key={node.id} className="p-3.5 bg-slate-50 hover:bg-slate-50/80 rounded-xl border border-slate-150 relative">
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-[9px] font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded tracking-wide uppercase">
                            {t("langgraph.node")} {(i+1).toString().padStart(2, "0")} &mdash; {node.label}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">{node.elapsedMs}ms</span>
                        </div>
                        <div className="space-y-1 mt-2 text-[11px] font-mono">
                          <p className="text-sky-700 font-semibold leading-relaxed">
                            <span className="text-slate-400 select-none">&gt; Input:</span> {node.input}
                          </p>
                          <p className="text-emerald-700 font-semibold leading-relaxed">
                            <span className="text-slate-400 select-none">&gt; Output:</span> {node.output}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col justify-center items-center text-center p-6 bg-slate-50 rounded-2xl border border-slate-100">
                    <Terminal className="w-10 h-10 text-slate-300 mb-3 animate-pulse" />
                    <p className="text-xs font-bold text-slate-600">{t("copilot.noActiveQuery")}</p>
                    <p className="text-[11px] text-slate-400 mt-1 max-w-[200px]">
                      {t("copilot.askQuestion")}
                    </p>
                  </div>
                )}
                
                <div className="p-3.5 bg-[#0f172a] text-slate-200 text-[10px] font-mono leading-relaxed rounded-xl mt-4 border border-slate-800">
                  <span className="text-amber-400 font-bold uppercase tracking-wider block mb-1">State Machine Router Specs:</span>
                  <p className="text-slate-400">● LangGraph schema: acyclic state flow</p>
                  <p className="text-slate-400">● Default model: gemini-3.5-flash-pro</p>
                  <p className="text-slate-400">● User Context: Registered Officer KLIA Cargo</p>
                </div>
              </div>

            </div>
          )}

          {/* Tab: LangGraph Agentic Flow */}
          {activeTab === "langgraph" && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="font-display font-bold text-slate-800 flex items-center gap-2">
                      <GitBranch className="w-5 h-5 text-indigo-600" />
                      Agentic LangGraph Orchestration Flow
                    </h3>
                    <p className="text-xs text-slate-500">
                      Automating multi-step safety analysis & revenue leakage prevention in real-time
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <select
                      value={selectedMawb}
                      onChange={(e) => { setSelectedMawb(e.target.value); triggerLangGraphAgent(e.target.value, false); }}
                      className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 font-mono font-semibold text-slate-700 focus:ring-2 focus:ring-indigo-150 focus:border-indigo-500 focus:outline-none"
                    >
                      {shipments.map((s) => (
                        <option key={s.mawb} value={s.mawb}>{s.mawb}</option>
                      ))}
                    </select>
                    <button
                      onClick={() => triggerLangGraphAgent(selectedMawb, false)}
                      disabled={isScanning}
                      className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold tracking-wide transition-all ${
                        isScanning
                          ? "bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed"
                          : "bg-slate-900 hover:bg-slate-800 text-white shadow-sm"
                      }`}
                    >
                      {isScanning ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          Scanning...
                        </>
                      ) : (
                        <>
                          <RefreshCw className="w-3.5 h-3.5" />
                          Re-run LangGraph Agent
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <LangGraphVisualizer
                  nodes={nodeTrace}
                  selectedNodeId={selectedNodeId}
                  setSelectedNodeId={setSelectedNodeId}
                />
              </div>
            </div>
          )}

          {/* Tab: FHL Parser iframe */}
          {activeTab === "fhl-parser" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden h-[calc(100vh-120px)] w-full">
              <iframe 
                src="/companion" 
                className="w-full h-full border-none"
                title="FHL Parser Companion"
              />
            </div>
          )}

        </div>

      </main>

      {showDailyReport && (
        <DailyReportModal onClose={() => setShowDailyReport(false)} />
      )}
    </div>
  );
}
