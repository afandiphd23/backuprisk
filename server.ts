import express from "express";
import path from "path";
import dotenv from "dotenv";
import session from "express-session";
import multer from "multer";
import fs from "fs";

dotenv.config();

process.on("unhandledRejection", (err) => {
  console.error("Unhandled Rejection:", err);
});

import { db, pool } from "./src/services/db";
import { LangGraphNodeTrace, Shipment } from "./src/types";
import {
  scanCommodityRisk,
  scoreOriginRisk,
  scoreValuationRisk,
  scoreWatchlistMatch,
  computeStatus,
} from "./src/services/riskEngine";
import { detectAnomalies, toSnapshot } from "./src/services/anomalyEngine";
import { startEmailFetcher } from "./src/services/emailFetcher";

// ─── LangGraph ───────────────────────────────────────────────────────────────
import { StateGraph, Annotation, START, END, MemorySaver } from "@langchain/langgraph";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { BaseMessage, HumanMessage, SystemMessage, AIMessage } from "@langchain/core/messages";

// ─── Gemini LLM ──────────────────────────────────────────────────────────────
const apiKey = process.env.GEMINI_API_KEY;
let llm: ChatGoogleGenerativeAI | null = null;
if (apiKey) {
  llm = new ChatGoogleGenerativeAI({
    apiKey,
    model: "gemini-3.5-flash",
    temperature: 0.2,
  });
}

// ─── Agent State ─────────────────────────────────────────────────────────────
const AgentState = Annotation.Root({
  mawb: Annotation<string>(),
  trace: Annotation<LangGraphNodeTrace[]>({
    reducer: (a, b) => [...a, ...b],
  }),
  watchlistOutput: Annotation<string>(),
  routeOutput: Annotation<string>(),
  valuationOutput: Annotation<string>(),
  anomalyOutput: Annotation<string>(),
  anomalyFlags: Annotation<string[]>({
    reducer: (a, b) => [...a, ...b],
  }),
  aiNarrative: Annotation<string>(),
  riskScore: Annotation<number>(),
});

type State = typeof AgentState.State;
type Update = Partial<typeof AgentState.State>;

// ─── Helper: build a trace entry ─────────────────────────────────────────────
function makeTrace(
  id: string,
  label: string,
  input: string,
  output: string,
  logs: string[],
  elapsed: number,
): LangGraphNodeTrace {
  return { id, label, status: "completed" as const, elapsedMs: elapsed, input, output, logs };
}

// ─── Node 1: IngestCargoManifest ─────────────────────────────────────────────
async function ingestCargoManifest(state: State): Promise<Update> {
  const start = Date.now();
  const shipment = await db.getShipmentByMawb(state.mawb);
  const s = shipment || (await db.getAllShipments())[0];
  const elapsed = Date.now() - start + 10;

  // ── Dynamic commodity risk scan ──
  const { score: commodityScore, flags: commodityFlags } = scanCommodityRisk(s.commodity);
  const commodityLower = s.commodity.toLowerCase();

  // ── Build dynamic risk factors ──
  const riskFactors: { name: string; score: number }[] = [];
  if (commodityScore > 0) {
    riskFactors.push({ name: commodityFlags[0] || "High-Risk Commodity", score: commodityScore });
  }

  // ── Build dynamic recommendations ──
  const aiRecommendations: string[] = [];
  if (commodityLower.includes("lithium") || commodityLower.includes("battery")) {
    aiRecommendations.push("Verify DG (Dangerous Goods) declaration and packaging standards");
    aiRecommendations.push("Check for lithium fire containment certification");
  }
  if (commodityLower.includes("replica") || commodityLower.includes("luxury")) {
    aiRecommendations.push("Physical inspection for counterfeit verification");
    aiRecommendations.push("Request brand authorization letter from importer");
  }
  if (commodityLower.includes("weapon") || commodityLower.includes("firearm")) {
    aiRecommendations.push("IMMEDIATE HOLD — Refer to Enforcement Intelligence Unit");
    aiRecommendations.push("Verify import permit for restricted items");
  }

  return {
    riskScore: commodityScore,
    trace: [
      makeTrace(
        "ingest",
        "Ingest Cargo Manifest",
        `MAWB: ${state.mawb}, Flight: ${s.flight}, Commodity: ${s.commodity}`,
        commodityScore > 0
          ? `FLAGGED: Commodity "${s.commodity}" triggered ${commodityFlags.length} risk keyword(s). Base score: ${commodityScore}.`
          : `CLEAR: Commodity "${s.commodity}" — no high-risk keyword matches.`,
        [
          `[1] Reading MAWB airway-bill record from Inbound Gateway...`,
          `[2] Scanning commodity "${s.commodity}" against risk keyword database...`,
          commodityScore > 0
            ? `[3] MATCH: ${commodityFlags.join("; ")}. Risk increment: +${commodityScore}.`
            : `[3] No commodity risk keywords triggered.`,
        ],
        elapsed,
      ),
    ],
  };
}

// ─── Node 2: CheckWatchlists ──────────────────────────────────────────────────
async function checkWatchlists(state: State): Promise<Update> {
  const start = Date.now();
  const shipment = await db.getShipmentByMawb(state.mawb);
  const s = shipment || (await db.getAllShipments())[0];

  const allWatchlists = await db.getWatchlists();
  const match = scoreWatchlistMatch(s.consignee, s.shipper, allWatchlists);

  const elapsed = Date.now() - start + 20;

  const output = match.matchType
    ? `ALERT: ${match.matchType} Watchlist Match! Entity "${match.matchedEntity}" (${match.threatLevel}). Reason: ${match.reason}`
    : "CLEARED: No active matches (exact or fuzzy) in the Customs Threat Watchlist.";

  return {
    watchlistOutput: output,
    riskScore: (state.riskScore || 0) + match.score,
    trace: [
      makeTrace(
        "watchlists",
        "Cross-Reference Watchlists",
        `Shipper: "${s.shipper}", Consignee: "${s.consignee}"`,
        output,
        [
          `[1] Scanning ${allWatchlists.length} active watchlist entries...`,
          `[2] Match result: ${match.matchType || "none"} — ${match.matchedEntity || "no match"}`,
          `[→] Watchlist risk increment: +${match.score}. Running total: ${(state.riskScore || 0) + match.score}.`,
        ],
        elapsed,
      ),
    ],
  };
}

// ─── Node 3: AssessRouteIntel ─────────────────────────────────────────────────
async function assessRouteIntel(state: State): Promise<Update> {
  const start = Date.now();
  const shipment = await db.getShipmentByMawb(state.mawb);
  const s = shipment || (await db.getAllShipments())[0];
  const elapsed = Date.now() - start + 15;

  const { score: routeScore, transitScore } = scoreOriginRisk(s.origin, s.originCountry);

  let severity: string;
  if (routeScore >= 25) severity = "CRITICAL";
  else if (routeScore >= 15) severity = "WARNING";
  else if (routeScore >= 8) severity = "ELEVATED";
  else severity = "STABLE";

  const output = routeScore >= 15
    ? `${severity}: High-risk corridor. Origin ${s.origin} (${s.originCountry}) carries +${routeScore} risk bias.${transitScore > 0 ? ` Transit hub flag (+${transitScore}).` : ""}`
    : `${severity}: Standard flight corridor ${s.origin}→KUL. Risk bias: +${routeScore}.`;

  return {
    routeOutput: output,
    riskScore: (state.riskScore || 0) + routeScore,
    trace: [
      makeTrace(
        "route",
        "Assess Route Intelligence",
        `Origin: ${s.origin} (${s.originCountry}) → Dest: KUL`,
        output,
        [
          `[1] Fetching corridor incident telemetry for ${s.origin}...`,
          `[2] Origin risk: +${routeScore}${transitScore > 0 ? ` (transit hub +${transitScore})` : ""}`,
          `[→] Route risk increment: +${routeScore}. Running total: ${(state.riskScore || 0) + routeScore}.`,
        ],
        elapsed,
      ),
    ],
  };
}

// ─── Node 4: EvaluateValues ────────────────────────────────────────────────────
async function evaluateValues(state: State): Promise<Update> {
  const start = Date.now();
  const shipment = await db.getShipmentByMawb(state.mawb);
  const s = shipment || (await db.getAllShipments())[0];
  const elapsed = Date.now() - start + 18;

  const { score: valuationScore, label: valuationLabel, ratio } = scoreValuationRisk(s.declaredValue, s.estMarketValue);

  return {
    valuationOutput: valuationLabel,
    riskScore: (state.riskScore || 0) + valuationScore,
    trace: [
      makeTrace(
        "valuation",
        "Evaluate Pricing Valuation",
        `Declared: USD ${s.declaredValue.toLocaleString()}, Benchmark: USD ${s.estMarketValue.toLocaleString()}`,
        valuationLabel,
        [
          `[1] Comparing declared unit price against market benchmarks...`,
          `[2] Market: USD ${s.estMarketValue.toLocaleString()} vs Declared: USD ${s.declaredValue.toLocaleString()}`,
          `[3] Divergence factor: ${ratio.toFixed(1)}x → ${valuationScore > 0 ? "FLAG" : "CLEAR"}.`,
          `[→] Valuation risk increment: +${valuationScore}. Running total: ${(state.riskScore || 0) + valuationScore}.`,
        ],
        elapsed,
      ),
    ],
  };
}

// ─── Node 5: AnomalyDetector ──────────────────────────────────────────────────
async function detectAnomaliesNode(state: State): Promise<Update> {
  const start = Date.now();
  const shipment = await db.getShipmentByMawb(state.mawb);
  const s = shipment || (await db.getAllShipments())[0];

  const allShipments = await db.getAllShipments();
  const snapshot = toSnapshot(s);
  const allSnapshots = allShipments.map((x: any) => toSnapshot(x));

  const { flags, totalScore } = detectAnomalies(snapshot, allSnapshots);
  const elapsed = Date.now() - start + 10;

  let output: string;
  if (flags.length === 0) {
    output = "CLEAR: No anomalous patterns detected in shipment profile.";
  } else {
    output = `FLAGGED: ${flags.length} anomaly pattern(s) detected. ` +
      flags.map((f) => `${f.pattern} (+${f.score})`).join("; ");
  }

  return {
    anomalyOutput: output,
    anomalyFlags: flags.map((f) => f.detail),
    riskScore: (state.riskScore || 0) + totalScore,
    trace: [
      makeTrace(
        "anomaly",
        "Anomaly Pattern Detector",
        `MAWB: ${s.mawb}, Consignee: ${s.consignee}, Value: USD ${s.declaredValue}`,
        output,
        [
          `[1] Running 6 anomaly detection patterns against ${allSnapshots.length} shipments...`,
          ...(flags.length > 0
            ? flags.map((f) => `[!] ${f.pattern}: ${f.detail}`)
            : [`[2] No anomaly patterns triggered.`]),
          `[→] Anomaly risk increment: +${totalScore}. Running total: ${(state.riskScore || 0) + totalScore}.`,
        ],
        elapsed,
      ),
    ],
  };
}

// ─── Conditional Routing Function ─────────────────────────────────────────────
function shouldSynthesize(state: State) {
  const hasAlert =
    state.watchlistOutput?.includes("ALERT") ||
    state.routeOutput?.includes("CRITICAL") || state.routeOutput?.includes("WARNING") ||
    state.valuationOutput?.includes("CRITICAL") || state.valuationOutput?.includes("WARNING") ||
    state.anomalyOutput?.includes("FLAGGED");

  if (!hasAlert && (state.riskScore || 0) < 40) {
    return END;
  }
  return "synthesizer";
}

// ─── Node 5: GeminiSynthesizer ────────────────────────────────────────────────
async function geminiSynthesizer(state: State): Promise<Update> {
  const start = Date.now();
  const shipment = await db.getShipmentByMawb(state.mawb);
  const s = shipment || (await db.getAllShipments())[0];

  const finalScore = state.riskScore || 0;
  const status = computeStatus(finalScore);

  // ── Build recommendation list from node findings ──
  const recs: string[] = [];
  if (state.watchlistOutput?.includes("ALERT")) recs.push("Cross-reference watchlist entity with enforcement database");
  if (state.routeOutput?.includes("CRITICAL") || state.routeOutput?.includes("WARNING")) recs.push("Review flight routing and transshipment documentation");
  if (state.valuationOutput?.includes("CRITICAL")) recs.push("Immediate valuation audit — request original supplier invoices");
  if (state.valuationOutput?.includes("WARNING")) recs.push("Request commercial invoice and packing list for valuation verification");
  if (state.anomalyOutput?.includes("FLAGGED")) recs.push("Investigate anomaly patterns — verify consignee history and shipment consistency");
  if (finalScore >= 85) recs.push("Redirect to RED LANE for full physical inspection");
  else if (finalScore >= 60) recs.push("Assign to INSPECT lane — X-ray scan and document check");
  else recs.push("Standard GREEN LANE processing with periodic post-clearance audit");

  let aiNarrative = "";

  if (llm) {
    try {
      const prompt = `You are the advanced Air Cargo Intelligence Copilot (ACIP) for Royal Malaysian Customs at KLIA.

SHIPMENT DOSSIER:
- MAWB: ${s.mawb} | Flight: ${s.flight}
- Origin: ${s.origin} (${s.originCountry}) → KUL
- Commodity: ${s.commodity} | HS: ${s.hsSuggestion || "N/A"}
- Shipper: ${s.shipper}
- Consignee: ${s.consignee}
- Declared: USD ${s.declaredValue} | Market: USD ${s.estMarketValue}
- COMPUTED RISK SCORE: ${finalScore}/100 → ${status}

NODE FINDINGS:
- Watchlist: ${state.watchlistOutput || "Not evaluated"}
- Route Intel: ${state.routeOutput || "Not evaluated"}
- Valuation: ${state.valuationOutput || "Not evaluated"}
- Anomaly Detection: ${state.anomalyOutput || "Not evaluated"}${(state.anomalyFlags || []).length > 0 ? "\n  Anomaly details: " + (state.anomalyFlags || []).join("; ") : ""}

Write a 3-paragraph executive advisory:
Paragraph 1: Threat assessment — which indicators triggered, their severity, and the composite risk score.
Paragraph 2: Recommended tactical actions for the customs officer.
Paragraph 3: Executive summary — why ${status} is the recommendation.`;

      const response = await llm.invoke([
        { role: "system", content: "You are an elite Customs Risk Intelligence officer at KLIA. Write clinical, authoritative advisories." },
        { role: "human", content: prompt },
      ]);
      aiNarrative = typeof response.content === "string" ? response.content : JSON.stringify(response.content);
    } catch {
      // fall through to local synthesizer
    }
  }

  // ── Local fallback synthesizer ──
  if (!aiNarrative) {
    const watchlistStatus = state.watchlistOutput?.includes("ALERT") ? "ACTIVE" : "CLEAR";
    const routeStatus = state.routeOutput?.includes("CRITICAL") || state.routeOutput?.includes("WARNING") ? "ELEVATED" : "NORMAL";
    const valuationStatus = state.valuationOutput?.includes("CRITICAL") ? "CRITICAL" : state.valuationOutput?.includes("WARNING") ? "ELEVATED" : "NORMAL";

    aiNarrative =
      `THREAT ASSESSMENT: Shipment ${s.mawb} on flight ${s.flight} (${s.origin}→KUL) scored ${finalScore}/100 (${status}). ` +
      `Commodity "${s.commodity}" analysis complete. ` +
      `Watchlist: ${watchlistStatus}. Route corridor: ${routeStatus}. Valuation: ${valuationStatus} ` +
      `(declared USD ${s.declaredValue} vs market USD ${s.estMarketValue}). ` +
      `\n\nRECOMMENDED ACTIONS: ${recs.join(". ")}. ` +
      `\n\nEXECUTIVE SUMMARY: Based on composite risk score of ${finalScore}/100 with ` +
      `${watchlistStatus === "ACTIVE" ? "watchlist alerts, " : ""}${routeStatus === "ELEVATED" ? "route corridor concerns, " : ""}${valuationStatus !== "NORMAL" ? "valuation discrepancies, " : ""}` +
      `the system recommends ${status} processing for MAWB ${s.mawb}.`;
  }

  const elapsed = Date.now() - start + 200;

  // ── Persist computed risk score to DB ──
  try {
    await db.updateShipmentByMawb(s.mawb, {
      riskScore: finalScore,
      status,
      aiRecommendations: recs,
      dynamicSummary: aiNarrative,
    });
  } catch (e) {
    console.error("Failed to persist LangGraph results:", e);
  }

  return {
    aiNarrative,
    trace: [
      makeTrace(
        "synthesizer",
        "Gemini Intelligence Synthesizer",
        `Composite risk: ${finalScore}/100 → ${status}. Watchlist: ${state.watchlistOutput?.includes("ALERT") ? "HIT" : "CLEAR"}. Route: ${state.routeOutput?.includes("CRITICAL") ? "CRITICAL" : state.routeOutput?.includes("WARNING") ? "WARNING" : "NORMAL"}. Valuation: ${state.valuationOutput?.includes("CRITICAL") ? "CRITICAL" : state.valuationOutput?.includes("WARNING") ? "WARNING" : "NORMAL"}. Anomaly: ${state.anomalyOutput?.includes("FLAGGED") ? "FLAGGED" : "CLEAR"}.`,
        aiNarrative,
        [
          `[1] Aggregating risk signals from ingest/watchlist/route/valuation nodes...`,
          `[2] Composite score: ${finalScore}/100. Recommended lane: ${status}.`,
          llm
            ? `[3] Gemini LLM synthesized executive advisory in ${elapsed - 200}ms.`
            : `[3] Local synthesizer produced data-aware advisory.`,
          `[4] Persisted riskScore=${finalScore}, status="${status}" to shipments table.`,
        ],
        elapsed,
      ),
    ],
  };
}

// ─── Build the LangGraph ──────────────────────────────────────────────────────
const graph = new StateGraph(AgentState as any)
  .addNode("ingest", ingestCargoManifest as any)
  .addNode("watchlists", checkWatchlists as any)
  .addNode("route", assessRouteIntel as any)
  .addNode("valuation", evaluateValues as any)
  .addNode("anomaly", detectAnomaliesNode as any)
  .addNode("synthesizer", geminiSynthesizer as any)
  .addEdge(START, "ingest")
  .addEdge("ingest", "watchlists")
  .addEdge("watchlists", "route")
  .addEdge("route", "valuation")
  .addEdge("valuation", "anomaly")
  .addConditionalEdges("anomaly", shouldSynthesize as any, {
    [END]: END,
    synthesizer: "synthesizer"
  })
  .addEdge("synthesizer", END);

const checkpointer = new MemorySaver();
const compiledGraph = graph.compile({ checkpointer });

// ─── Copilot LangGraph Tools ──────────────────────────────────────────────────
const getShipmentTool = tool(
  async ({ mawb }) => {
    const shipment = await db.getShipmentByMawb(mawb);
    if (!shipment) return `Shipment with MAWB ${mawb} not found.`;
    return JSON.stringify(shipment);
  },
  {
    name: "get_shipment_details",
    description: "Look up detailed manifest information, risk scores, and valuations for a specific Airway Bill (MAWB).",
    schema: z.object({
      mawb: z.string().describe("The Master Airway Bill number to search for (e.g. 23212345678)"),
    }),
  }
);

const getHighRiskShipmentsTool = tool(
  async ({ threshold }) => {
    const shipments = await db.getHighRiskShipments(threshold || 75);
    return JSON.stringify(shipments.map(s => ({ mawb: s.mawb, risk: s.riskScore, commodity: s.commodity })));
  },
  {
    name: "get_high_risk_shipments",
    description: "Get a list of currently tracked high-risk shipments.",
    schema: z.object({
      threshold: z.number().optional().describe("Risk score threshold, defaults to 75"),
    }),
  }
);

const getSystemStatsTool = tool(
  async () => {
    const stats = await db.getSystemStats();
    return JSON.stringify(stats);
  },
  {
    name: "get_system_stats",
    description: "Get overall daily statistics like total flights, shipments, high risk counts, and revenue at risk.",
    schema: z.object({}),
  }
);

const copilotTools = [getShipmentTool, getHighRiskShipmentsTool, getSystemStatsTool];
const toolNode = new ToolNode(copilotTools);

// Bind tools to the model
const llmWithTools = llm ? llm.bindTools(copilotTools) : null;

// ─── Copilot LangGraph ────────────────────────────────────────────────────────
const CopilotState = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    reducer: (x, y) => x.concat(y),
    default: () => [],
  }),
  currentMawb: Annotation<string>(),
  trace: Annotation<LangGraphNodeTrace[]>({
    reducer: (a, b) => [...a, ...b],
  }),
});

type CopilotStateType = typeof CopilotState.State;
type CopilotUpdate = Partial<typeof CopilotState.State>;

async function copilotAgent(state: CopilotStateType): Promise<CopilotUpdate> {
  const start = Date.now();
  
  if (!llmWithTools) {
    return {
      messages: [new AIMessage("I am operating in offline mode. I can see your query but cannot execute database tools or synthesize new intelligence. Please configure an API key.")],
      trace: [makeTrace("agent", "Fallback Agent", "...", "Fallback response", ["Offline"], 10)]
    };
  }

  // Inject system context
  const sysMsg = new SystemMessage(`
You are the official Royal Malaysian Customs Air Cargo Intelligence Copilot. 
You operate inside an advanced LangGraph framework to protect national trade corridors and tax revenue.
Current focused MAWB in UI: ${state.currentMawb || "None"}.
You have access to tools to lookup specific MAWBs, check high-risk shipments, or get system stats. Use them to answer user questions accurately. If you don't need a tool, just answer directly. Be concise, professional, and authoritative.
  `);

  const messagesToRun = [sysMsg, ...state.messages];
  const response = await llmWithTools.invoke(messagesToRun);

  const elapsed = Date.now() - start;
  
  // Create a trace log for the agent's thought process
  const toolCalls = response.tool_calls;
  let traceLog = toolCalls && toolCalls.length > 0 
    ? `Agent decided to call tools: ${toolCalls.map(t => t.name).join(", ")}` 
    : `Agent synthesized final response`;

  return {
    messages: [response],
    trace: [
      makeTrace(
        "agent", 
        "Agent Router", 
        "Evaluating messages", 
        traceLog, 
        [`[1] Evaluating intent...`, `[2] ${traceLog}`], 
        elapsed
      )
    ]
  };
}

function shouldContinue(state: CopilotStateType) {
  const messages = state.messages;
  const lastMessage = messages[messages.length - 1];
  if ("tool_calls" in lastMessage && (lastMessage as AIMessage).tool_calls?.length) {
    return "tools";
  }
  return END;
}

const copilotGraph = new StateGraph(CopilotState as any)
  .addNode("agent", copilotAgent as any)
  .addNode("tools", toolNode as any)
  .addEdge(START, "agent")
  .addConditionalEdges("agent", shouldContinue, {
    tools: "tools",
    [END]: END
  })
  .addEdge("tools", "agent");

const copilotCompiled = copilotGraph.compile({ checkpointer: new MemorySaver() });

// ─── Express server ───────────────────────────────────────────────────────────
const app = express();
const PORT = Number(process.env.PORT) || 3000;

// ─── File Upload Configuration ────────────────────────────────────────────────
const uploadDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `profile-${uniqueSuffix}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (_req, file, cb) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed"));
    }
  },
});

app.use(express.json());
app.use(express.text({ type: "text/plain" }));

// CORS for frontend (Vite dev server + cPanel production)
const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://risiko.onrender.com",
  process.env.CORS_ORIGIN,
].filter(Boolean);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.header("Access-Control-Allow-Origin", origin);
  }
  res.header("Access-Control-Allow-Headers", "Content-Type, Authorization, x-api-key");
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.header("Access-Control-Allow-Credentials", "true");
  if (req.method === "OPTIONS") return res.sendStatus(200);
  next();
});

// Separate multer instance for email webhook (accepts .eml, text, and images)
const webhookUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => { cb(null, uploadDir); },
    filename: (_req, file, cb) => {
      const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`;
      cb(null, `email-${uniqueSuffix}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

// Trust proxy for Render/Heroku
app.set("trust proxy", 1);

// ─── Session ──────────────────────────────────────────────────────────────────
const SESSION_SECRET = process.env.SESSION_SECRET || "acip-session-secret-change-in-production";

app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === "production" ? "auto" : false,
    httpOnly: true,
    sameSite: "lax",
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
  },
}));

function ensureAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  if ((req as any).session.user) return next();
  res.status(401).json({ error: "Unauthorized" });
}

function ensureSuperadmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const user = (req as any).session.user;
  if (user && user.role === "superadmin") return next();
  res.status(403).json({ error: "Forbidden" });
}

// ─── Auth Routes ──────────────────────────────────────────────────────────────
app.post("/api/auth/login", async (req, res) => {
  const { email } = req.body;
  if (!email || typeof email !== "string") {
    return res.status(400).json({ error: "Email is required" });
  }

  const userRecord = await db.getUserByEmail(email);
  if (!userRecord) {
    return res.status(401).json({ error: "Email not registered." });
  }
  if (userRecord.status !== "approved") {
    return res.status(401).json({ error: "Account pending approval. Contact your administrator." });
  }

  (req as any).session.user = {
    id: userRecord.email,
    displayName: userRecord.displayName,
    email: userRecord.email,
    role: userRecord.role || "user",
  };

  res.json({ user: (req as any).session.user });
});

app.post("/api/auth/register", async (req, res) => {
  const { email, displayName } = req.body;
  if (!email || !displayName) {
    return res.status(400).json({ error: "Email and display name are required" });
  }
  try {
    const existing = await db.getUserByEmail(email);
    if (existing) {
      if (existing.status === "pending") return res.status(409).json({ error: "Registration already pending approval." });
      if (existing.status === "approved") return res.status(409).json({ error: "Email already registered." });
      if (existing.status === "rejected") return res.status(409).json({ error: "Registration was rejected." });
    }
    const user = await db.registerUser(email, displayName);
    // Notify superadmin
    await pool.query(
      `INSERT INTO notifications (type, title, message) VALUES (?, ?, ?)`,
      ["user", "New user registration", `${displayName} (${email}) registered and awaiting approval.`]
    );
    res.status(201).json({ message: "Registration submitted. Awaiting administrator approval.", user });
  } catch (err: any) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: "Email already registered." });
    }
    res.status(500).json({ error: err.message || "Registration failed" });
  }
});

app.get("/api/auth/pending-users", ensureAuth, ensureSuperadmin, async (_req, res) => {
  try {
    const users = await db.getPendingUsers();
    res.json(users);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/auth/approve-user", ensureAuth, ensureSuperadmin, async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: "Email is required" });
  const ok = await db.approveUser(email);
  if (!ok) return res.status(404).json({ error: "User not found" });
  await pool.query(
    `INSERT INTO notifications (type, title, message) VALUES (?, ?, ?)`,
    ["user", "Account approved", `${email} has been approved.`]
  );
  res.json({ success: true });
});

app.post("/api/auth/reject-user", ensureAuth, ensureSuperadmin, async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: "Email is required" });
  const ok = await db.rejectUser(email);
  if (!ok) return res.status(404).json({ error: "User not found" });
  res.json({ success: true });
});

app.get("/api/auth/me", (req, res) => {
  const user = (req as any).session.user;
  if (user) {
    res.json({ user });
  } else {
    res.status(401).json({ error: "Not authenticated" });
  }
});

app.post("/api/auth/logout", (req, res) => {
  req.session.destroy(() => {
    res.json({ success: true });
  });
});

// API: Update profile photo
app.post("/api/auth/update-photo", ensureAuth, upload.single("photo"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }

  const photoUrl = `/uploads/${req.file.filename}`;
  
  // Update user session with new photo
  const sessionUser = (req as any).session.user;
  if (sessionUser) {
    sessionUser.photo = photoUrl;
  }

  res.json({ success: true, photo: photoUrl });
});

// Serve uploaded files
app.use("/uploads", express.static(uploadDir));

// ─── Serve companion app (fhl-react-app) at /companion/ ───────────────────────
const companionDistPath = path.resolve(process.cwd(), 'fhl-react-app', 'dist');
app.use('/companion', express.static(companionDistPath));
app.get('/companion/*', (_req, res) => {
  res.sendFile(path.join(companionDistPath, 'index.html'));
});

// ─── Email Webhook ───────────────────────────────────────────────────────────
app.post("/api/email-webhook", webhookUpload.single("file"), async (req, res) => {
  const apiKey = process.env.WEBHOOK_API_KEY;
  // Only enforce API key if one is configured
  if (apiKey && req.headers["x-api-key"] !== apiKey && req.query.key !== apiKey) {
    return res.status(401).json({ error: "Invalid API key. Pass ?key=YOUR_KEY or x-api-key header." });
  }
  try {
    let body = "";
    // SendGrid Inbound Parse format
    if (req.body?.email || req.body?.text || req.body?.html) {
      body = (req.body.subject || req.body.email || "") + "\n" + (req.body.text || req.body.html || "");
      // strip HTML if that's all we got
      if (!req.body.text && req.body.html) {
        body = body.replace(/<[^>]*>/g, "\n").replace(/\n+/g, "\n");
      }
    } else if (req.file) {
      const content = fs.readFileSync(req.file.path, "utf8");
      try {
        const { simpleParser } = await import("mailparser");
        const parsed = await simpleParser(content);
        body = (parsed.subject || "") + "\n" + (parsed.text || "");
      } catch {
        // If mailparser fails, treat the file as raw text
        body = content;
      }
    } else if (typeof req.body === "string" || (req.body && req.body.raw)) {
      // Raw text body (e.g. from curl -d "raw text")
      body = typeof req.body === "string" ? req.body : req.body.raw;
    } else {
      return res.status(400).json({ error: "No email content. Upload .eml file, send JSON {text:...}, or raw text with Content-Type: text/plain." });
    }
    if (/\bFHL\//.test(body)) {
      const rows = parseFhlFromText(body);
      if (rows.length) {
        await insertFhlRows(rows);
        await pool.query(
          `INSERT INTO notifications (type, title, message) VALUES (?, ?, ?)`,
          ["FHL", `FHL email processed`, `${rows.length} rows parsed and saved from incoming email.`]
        );
      }
      return res.json({ success: true, type: "FHL", rows: rows.length });
    } else if (/\bFF[LM]\//.test(body)) {
      const manifest = parseFfmFromText(body);
      if (manifest) {
        await insertFfmManifest(manifest);
        await pool.query(
          `INSERT INTO notifications (type, title, message) VALUES (?, ?, ?)`,
          ["FFM", `FFM manifest processed`, `Flight ${manifest.flight} manifest saved from incoming email.`]
        );
      }
      return res.json({ success: true, type: "FFM" });
    } else {
      return res.status(400).json({ error: "No FHL or FFM content found in email" });
    }
  } catch (err: any) {
    console.error("Webhook error:", err);
    res.status(500).json({ error: err.message });
  }
});

function parseFhlFromText(text: string) {
  const lines = text.split(/\r?\n/);
  const rows: { category: string; payload: string }[] = [];
  let inBody = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (!inBody) { if (/^[A-Z]{2,}\//.test(line)) inBody = true; else continue; }
    const match = line.match(/^([A-Z0-9]{2,})\/(.+)/);
    if (match) rows.push({ category: match[1], payload: match[2] });
  }
  return rows;
}

function parseFfmFromText(text: string) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const fflLine = lines.find(l => /^FF[LM]\//.test(l));
  if (!fflLine) return null;
  const parts = fflLine.split("/");
  return { flight: parts[1] || "UNKNOWN", origin: parts[2] || "", dest: parts[4] || "", mawb: parts[3] || "UNKNOWN-" + Date.now() };
}

async function insertFhlRows(rows: { category: string; payload: string }[]) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query("INSERT INTO fhl_rows (category, payload) VALUES ?", [rows.map(r => [r.category, r.payload])]);
    let mawb = "UNKNOWN-" + Math.floor(Math.random() * 10000);
    let commodity = "UNKNOWN CARGO", shipper = "UNKNOWN SHIPPER", consignee = "UNKNOWN CONSIGNEE";
    for (const r of rows) {
      if (r.category === "MBI") { const p = r.payload.split("/"); if (p[0]) mawb = p[0]; }
      else if (r.category === "TXT") commodity = r.payload.replace(/\s+/g, " ").trim();
      else if (r.category === "SHP") shipper = r.payload.replace(/\s+/g, " ").trim();
      else if (r.category === "CNE") consignee = r.payload.replace(/\s+/g, " ").trim();
    }
    const flightCode = "MH" + Math.floor(100 + Math.random() * 900);
    await conn.query("INSERT INTO flights (flight,origin,dest,totalMAWB,highRiskCount,watchlistHits,revenueRisk,recommendedExam,eta,terminal) VALUES (?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE flight=flight",
      [flightCode, "PVG", "KUL", 1, 0, 0, 0, 0, "N/A", "KLIA Cargo Terminal 1"]);
    await conn.query("INSERT INTO shipments (id,rank_order,mawb,flight,origin,originCountry,commodity,riskScore,status,shipper,consignee,declaredValue,estMarketValue,riskFactors,aiRecommendations,dynamicSummary,hawbList) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE rank_order=VALUES(rank_order)",
      ["WEBHOOK-" + Date.now(), 99, mawb, flightCode, "PVG", "China", commodity,
       Math.floor(20 + Math.random() * 50), "Pending Import", shipper, consignee,
       5000 + Math.random() * 10000, 8000 + Math.random() * 15000,
       JSON.stringify([]), JSON.stringify([]), "Webhook ingested", JSON.stringify([])]);
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; }
  finally { conn.release(); }
}

async function insertFfmManifest(m: { flight: string; origin: string; dest: string; mawb: string }) {
  if (!m.flight) return;
  await pool.query(
    "INSERT INTO flights (flight,origin,dest,totalMAWB,highRiskCount,watchlistHits,revenueRisk,recommendedExam,eta,terminal) VALUES (?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE flight=flight",
    [m.flight, m.origin, m.dest, 1, 0, 0, 0, 0, "N/A", "KLIA"]);
  await pool.query(
    "INSERT INTO shipments (id,rank_order,mawb,flight,origin,originCountry,commodity,riskScore,status,shipper,consignee,declaredValue,estMarketValue,riskFactors,aiRecommendations,dynamicSummary,hawbList) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE rank_order=VALUES(rank_order)",
    ["FFM-WEBHOOK-" + Date.now(), 50, m.mawb, m.flight, m.origin, "", "Webhook manifest", 0, "Pending Import", "", "", 0, 0, "[]", "[]", "Webhook FFM", "[]"]);
}

// ─── Health check ─────────────────────────────────────────────────────────────
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", uptime: process.uptime() });
});

// ─── Public API routes (no auth required) ──────────────────────────────────────
// API: Ingest Cargo Manifest (public - no auth required)
app.post("/api/ingest-manifest", async (req, res) => {
  try {
    const { flight, shipments } = req.body;
    if (!flight || !shipments) {
      return res.status(400).json({ error: "flight and shipments are required" });
    }
    await db.addFlight(flight);
    await db.addShipments(shipments);
    res.json({ success: true, message: `Ingested flight ${flight.flight} with ${shipments.length} shipments` });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to ingest manifest" });
  }
});

// API: Bind House Manifest (public - no auth required)
app.post("/api/bind-hawb", async (req, res) => {
  try {
    const { mawb, hawbs } = req.body;
    if (!mawb || !hawbs) {
      return res.status(400).json({ error: "mawb and hawbs are required" });
    }
    const shipment = await db.getShipmentByMawb(mawb);
    if (!shipment) {
      return res.status(404).json({ error: "Shipment not found" });
    }
    const hasWatchlistHit = hawbs.some((h: any) => h.watchlistMatch);
    const scoreBump = hasWatchlistHit ? 15 : 0;
    const newScore = Math.min(99, shipment.riskScore + scoreBump);
    await db.updateShipmentByMawb(mawb, {
      riskScore: newScore,
      status: newScore >= 85 ? "RED LANE" : newScore >= 60 ? "INSPECT" : shipment.status,
      hawbList: hawbs,
    });
    res.json({ success: true, message: `Bound ${hawbs.length} HAWBs to MAWB ${mawb}` });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to bind HAWB" });
  }
});

// ─── Protect all /api/ routes (except /api/auth/ and public routes) ──────────────
app.use("/api", (req, res, next) => {
  if (req.path.startsWith("/auth")) return next();
  if (req.path === "/ingest-manifest" || req.path === "/bind-hawb") return next();
  if (req.path.startsWith("/fhl")) return next();
  if (req.path === "/health") return next();
  ensureAuth(req, res, next);
});

// API: Run LangGraph Agent for a single shipment
app.post("/api/run-langgraph", async (req, res) => {
  const { mawb } = req.body;
  const shipment = await db.getShipmentByMawb(mawb);
  if (!shipment) {
    return res.status(404).json({ error: "Shipment not found" });
  }

  try {
    const threadId = `shipment-${mawb}-${Date.now()}`;
    const result = await compiledGraph.invoke(
      { mawb },
      { configurable: { thread_id: threadId } },
    );

    // Persist computed score even when synthesizer was skipped
    const finalScore = result.riskScore ?? shipment.riskScore;
    const computedStatus = computeStatus(finalScore);

    if (!result.aiNarrative) {
      // Synthesizer was skipped — persist the score directly
      try {
        await db.updateShipmentByMawb(mawb, {
          riskScore: finalScore,
          status: computedStatus,
        });
      } catch (e) {
        console.error("Failed to persist skipped-synthesis result:", e);
      }
    }

    // Re-fetch to get the updated shipment after DB persistence
    const updatedShipment = await db.getShipmentByMawb(mawb);

    const dynamicSummary = result.aiNarrative
      || `System Auto-Cleared. Shipment ${mawb} scored ${finalScore}/100 (${computedStatus}) — no synthesis trigger.`;

    res.json({
      mawb,
      shipment: updatedShipment || shipment,
      trace: result.trace,
      dynamicSummary,
      computedRiskScore: finalScore,
      computedStatus,
    });
  } catch (err: any) {
    console.error("LangGraph invocation error:", err);
    res.status(500).json({ error: err.message || "LangGraph execution failed" });
  }
});

// API: AI Copilot Chat (Streaming implementation)
app.post("/api/copilot", async (req, res) => {
  const { messages, currentMawb } = req.body;
  
  // Map frontend message format to LangChain messages
  const langChainMessages = messages.map((m: any) => {
    if (m.role === "user") return new HumanMessage(m.content);
    return new AIMessage(m.content);
  });

  try {
    const threadId = `copilot-${Date.now()}`;
    
    // Set headers for Server-Sent Events (SSE)
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const stream = await copilotCompiled.streamEvents(
      { messages: langChainMessages, currentMawb: currentMawb || "" },
      { configurable: { thread_id: threadId }, version: "v2" },
    );

    for await (const event of stream) {
      if (event.event === "on_chat_model_stream") {
        if (event.data.chunk.content) {
          res.write(`data: ${JSON.stringify({ type: 'content', content: event.data.chunk.content })}\n\n`);
        }
      } else if (event.event === "on_chain_end" && event.name === "LangGraph") {
         // Optionally send the final state or trace if needed, but for simplicity we'll just send the trace
         if (event.data.output && event.data.output.trace) {
           res.write(`data: ${JSON.stringify({ type: 'trace', trace: event.data.output.trace })}\n\n`);
         }
      }
    }
    
    res.write(`data: [DONE]\n\n`);
    res.end();
  } catch (err: any) {
    console.error("Copilot LangGraph error:", err);
    res.write(`data: ${JSON.stringify({ type: 'error', content: err.message || "Copilot execution failed" })}\n\n`);
    res.end();
  }
});

// API: Fetch All Data
app.get("/api/data", async (req, res) => {
  try {
    const [flights, shipments, watchlists, stats] = await Promise.all([
      db.getAllFlights(),
      db.getAllShipments(),
      db.getWatchlists(),
      db.getSystemStats()
    ]);
    res.json({ flights, shipments, watchlists, stats });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to fetch data" });
  }
});

// API: Clear Data
app.post("/api/clear-data", async (req, res) => {
  try {
    await db.clearData();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to clear data" });
  }
});

// API: Reset Data (restore original mock data)
app.post("/api/reset-data", async (req, res) => {
  try {
    await db.resetData();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to reset data" });
  }
});

// API: Add Watchlist Entry
app.post("/api/watchlists", async (req, res) => {
  try {
    const { entity, type, threatLevel, reason, addedBy } = req.body;
    if (!entity || !type || !threatLevel) {
      res.status(400).json({ error: "Missing required fields" });
      return;
    }
    const watchlist = await db.addWatchlist(entity, type, threatLevel, reason || "", addedBy || "system");
    res.json(watchlist);
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to add watchlist entry" });
  }
});

// API: Delete Watchlist Entry
app.delete("/api/watchlists/:id", async (req, res) => {
  try {
    await db.deleteWatchlist(Number(req.params.id));
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to delete watchlist entry" });
  }
});

// API: FHL Endpoints
app.get("/api/fhl", async (req, res) => {
  try {
    const connection = await pool.getConnection();
    const [rows] = await connection.query('SELECT id, category, payload FROM fhl_rows ORDER BY id ASC');
    connection.release();

    if ((rows as any[]).length > 0) {
      return res.json(rows);
    }

    // Fallback: construct synthetic FHL rows from shipments table
    const shipments = await db.getAllShipments();
    const fallbackRows: { id: number; category: string; payload: string }[] = [];
    let id = 0;

    for (const s of shipments as any[]) {
      fallbackRows.push({ id: ++id, category: "FHL", payload: "ACIP" });
      fallbackRows.push({ id: ++id, category: "MBI", payload: `${s.mawb}/${s.origin}KUL/T1K1/MCARGO/${s.commodity}/` });
      fallbackRows.push({ id: ++id, category: "TXT", payload: s.commodity || "UNKNOWN" });
      fallbackRows.push({ id: ++id, category: "SHP", payload: s.shipper || "UNKNOWN" });
      fallbackRows.push({ id: ++id, category: "CNE", payload: s.consignee || "UNKNOWN" });
      if (s.hsSuggestion) fallbackRows.push({ id: ++id, category: "HTS", payload: s.hsSuggestion });
      if (s.flight) fallbackRows.push({ id: ++id, category: "FLT", payload: `${s.flight}/${s.origin}→KUL` });
    }

    res.json(fallbackRows);
  } catch (error) {
    console.error('Error fetching FHL rows:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.post("/api/fhl", async (req, res) => {
  try {
    const rows = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'Invalid data. Must be an array of rows.' });
      return;
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const values = rows.map((r: any) => [r.category, r.payload]);
      await connection.query(
        'INSERT INTO fhl_rows (category, payload) VALUES ?',
        [values]
      );

      await connection.commit();

      // Extract details for shipments
      let mawb = "UNKNOWN-" + Math.floor(Math.random() * 10000);
      let commodity = "UNKNOWN CARGO";
      let shipper = "UNKNOWN SHIPPER";
      let consignee = "UNKNOWN CONSIGNEE";

      rows.forEach((r: any) => {
        if (r.category === 'MBI') {
          // MBI payload often starts with MAWB
          const parts = r.payload.split('/');
          if (parts[0]) mawb = parts[0];
        } else if (r.category === 'TXT') {
          commodity = r.payload.replace(/\s+/g, ' ').trim();
        } else if (r.category === 'SHP') {
          shipper = r.payload.replace(/\s+/g, ' ').trim();
        } else if (r.category === 'CNE') {
          consignee = r.payload.replace(/\s+/g, ' ').trim();
        }
      });

      // Ensure the flight exists in the flights table (foreign key requirement)
      const fhlFlight = "MH" + Math.floor(100 + Math.random() * 900);
      await db.addFlight({
        flight: fhlFlight,
        origin: "PVG",
        dest: "KUL",
        totalMAWB: 1,
        highRiskCount: 0,
        watchlistHits: 0,
        revenueRisk: 0,
        recommendedExam: 0,
        eta: "N/A",
        terminal: "KLIA Cargo Terminal 1"
      });

      // Create a new shipment in ACIP
      await db.addShipments([{
        id: "FHL-" + Date.now(),
        rank: 99,
        mawb: mawb,
        flight: fhlFlight,
        origin: "PVG",
        originCountry: "China",
        commodity: commodity,
        riskScore: Math.floor(40 + Math.random() * 40),
        status: "Pending Import",
        shipper: shipper,
        consignee: consignee,
        declaredValue: 5000 + Math.random() * 10000,
        estMarketValue: 8000 + Math.random() * 15000,
        hsSuggestion: "8517.12",
        riskFactors: [],
        aiRecommendations: [],
        dynamicSummary: "Synced via FHL Parser.",
        hawbList: []
      }]);

      res.status(201).json({ message: `Inserted ${rows.length} rows successfully and created shipment.` });
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  } catch (error: any) {
    console.error('Error inserting FHL rows:', error);
    res.status(500).json({ error: 'Internal Server Error', details: error.message });
  }
});

app.post("/api/fhl/clear", async (req, res) => {
  try {
    const connection = await pool.getConnection();
    await connection.query('TRUNCATE TABLE fhl_rows');
    connection.release();
    res.json({ message: 'All rows cleared successfully' });
  } catch (error) {
    console.error('Error clearing FHL rows:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// API: Notifications
app.get("/api/notifications", async (_req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, type, title, message, link, `read`, created_at FROM notifications ORDER BY created_at DESC LIMIT 50'
    );
    res.json(rows);
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.post("/api/notifications/read", async (req, res) => {
  try {
    const { id } = req.body;
    if (id === "all") {
      await pool.query('UPDATE notifications SET `read` = 1 WHERE `read` = 0');
    } else {
      await pool.query('UPDATE notifications SET `read` = 1 WHERE id = ?', [id]);
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Error marking notification read:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// API: Sync all existing shipments to fhl_rows (one-time backfill)
app.post("/api/sync-fhl", async (req, res) => {
  try {
    const shipments = await db.getAllShipments();
    const connection = await pool.getConnection();
    let count = 0;
    try {
      for (const s of shipments as any[]) {
        // Check if already synced
        const [existing] = await connection.query(
          "SELECT id FROM fhl_rows WHERE category = 'MBI' AND payload LIKE ?",
          [`${s.mawb}/%`]
        );
        if ((existing as any[]).length > 0) continue;

        const rows = [
          ["MBI", `${s.mawb}/${s.origin}KUL/T1K1/MCARGO/${s.commodity}/`],
          ["TXT", s.commodity || "UNKNOWN"],
          ["SHP", s.shipper || "UNKNOWN"],
          ["CNE", s.consignee || "UNKNOWN"],
        ];
        if (s.hsSuggestion) rows.push(["HTS", s.hsSuggestion]);
        await connection.query("INSERT INTO fhl_rows (category, payload) VALUES ?", [rows]);
        count++;
      }
    } finally {
      connection.release();
    }
    res.json({ success: true, message: `Synced ${count} new shipments to FHL Parser` });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// API: Daily Intelligence Report
app.get("/api/daily-report", async (req, res) => {
  try {
    const [flights, shipments, watchlists, stats] = await Promise.all([
      db.getAllFlights(),
      db.getAllShipments(),
      db.getWatchlists(),
      db.getSystemStats(),
    ]);

    // ── Risk distribution ──
    const redLane = shipments.filter((s: any) => s.status === "RED LANE" || (s.riskScore >= 85));
    const inspect = shipments.filter((s: any) => s.status === "INSPECT" || (s.riskScore >= 60 && s.riskScore < 85));
    const green = shipments.filter((s: any) => s.status === "GREEN LANE" || (s.riskScore < 60));

    // ── Origin breakdown ──
    const originMap: Record<string, { count: number; totalScore: number; red: number; inspect: number; green: number }> = {};
    for (const s of shipments as any[]) {
      const key = `${s.origin} (${s.originCountry})`;
      if (!originMap[key]) originMap[key] = { count: 0, totalScore: 0, red: 0, inspect: 0, green: 0 };
      originMap[key].count++;
      originMap[key].totalScore += s.riskScore;
      if (s.riskScore >= 85) originMap[key].red++;
      else if (s.riskScore >= 60) originMap[key].inspect++;
      else originMap[key].green++;
    }

    // ── Watchlist hits ──
    const watchlistHits = shipments.filter((s: any) => {
      const consigneeLower = (s.consignee || "").toLowerCase();
      const shipperLower = (s.shipper || "").toLowerCase();
      return watchlists.some((w: any) => {
        const e = w.entity.toLowerCase();
        return consigneeLower === e || shipperLower === e ||
               consigneeLower.includes(e) || shipperLower.includes(e) ||
               e.includes(consigneeLower) || e.includes(shipperLower);
      });
    });

    // ── Top threats ──
    const topThreats = [...shipments]
      .sort((a: any, b: any) => b.riskScore - a.riskScore)
      .slice(0, 5)
      .map((s: any) => ({
        mawb: s.mawb,
        commodity: s.commodity,
        flight: s.flight,
        origin: s.origin,
        riskScore: s.riskScore,
        status: s.status,
        consignee: s.consignee,
        shipper: s.shipper,
        declaredValue: s.declaredValue,
        estMarketValue: s.estMarketValue,
      }));

    // ── Financial exposure ──
    const redDeclared = redLane.reduce((sum: number, s: any) => sum + (Number(s.declaredValue) || 0), 0);
    const redMarket = redLane.reduce((sum: number, s: any) => sum + (Number(s.estMarketValue) || 0), 0);
    const avgUndervaluation = redDeclared > 0 ? (redMarket / redDeclared).toFixed(1) : "0";

    // ── Riskiest flight ──
    const riskiestFlight = [...(flights as any[])].sort((a, b) => Number(b.revenueRisk) - Number(a.revenueRisk))[0];

    res.json({
      date: new Date().toISOString().slice(0, 10),
      summary: {
        totalFlights: flights.length,
        totalShipments: shipments.length,
        revenueAtRisk: Number(stats.revenueAtRisk || 0),
        revenueIncrease: stats.revenueIncreaseYesterday || 0,
        highRiskCount: stats.highRiskShipments || 0,
        watchlistMatches: stats.watchlistMatches || 0,
        threatPosture: (redLane.length >= shipments.length * 0.25) ? "ELEVATED" : "NORMAL",
      },
      riskDistribution: {
        redLane: redLane.length,
        inspect: inspect.length,
        greenLane: green.length,
        avgScore: shipments.length > 0
          ? Math.round(shipments.reduce((sum: number, s: any) => sum + s.riskScore, 0) / shipments.length)
          : 0,
        highRiskPct: shipments.length > 0
          ? Math.round((redLane.length + inspect.length) / shipments.length * 100)
          : 0,
      },
      originBreakdown: Object.entries(originMap)
        .map(([origin, data]) => ({
          origin,
          ...data,
          avgScore: Math.round(data.totalScore / data.count),
        }))
        .sort((a, b) => b.avgScore - a.avgScore),
      watchlists,
      watchlistHits: watchlistHits.length,
      topThreats,
      financial: {
        redDeclaredValue: redDeclared,
        redMarketValue: redMarket,
        avgUndervaluation,
        riskiestFlight: riskiestFlight
          ? { flight: riskiestFlight.flight, origin: riskiestFlight.origin, revenueRisk: Number(riskiestFlight.revenueRisk) }
          : null,
        busiestFlight: [...(flights as any[])].sort((a, b) => b.totalMAWB - a.totalMAWB)[0]?.flight || "N/A",
      },
      flights: (flights as any[]).map((f) => ({
        flight: f.flight,
        origin: f.origin,
        eta: f.eta,
        terminal: f.terminal,
        totalMAWB: f.totalMAWB,
        highRiskCount: f.highRiskCount,
        watchlistHits: f.watchlistHits,
        revenueRisk: Number(f.revenueRisk),
      })),
    });
  } catch (err: any) {
    console.error("Error generating daily report:", err);
    res.status(500).json({ error: "Internal Server Error", details: err.message });
  }
});

async function startServer() {
  await db.initializeDatabase();

  const frontendDist = path.join(process.cwd(), "frontend", "dist");
  if (fs.existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(frontendDist, "index.html"));
    });
  } else {
    console.warn(`Frontend dist not found at ${frontendDist}`);
    app.get("/", (_req, res) => {
      res.send(`<html><body><h1>RISIK API</h1><p>Frontend not built. <a href="/api/data">API Status</a></p></body></html>`);
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
    startEmailFetcher(60000);
  });
}

startServer();
