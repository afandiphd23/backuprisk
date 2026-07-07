export interface RiskFactor {
  name: string;
  score: number;
}

export interface HouseAirwayBill {
  hawb: string;
  pieces: number;
  weight: number;
  commodity: string;
  shipper: string;
  consignee: string;
  watchlistMatch?: boolean;
  watchlistReason?: string;
}

export interface Shipment {
  id: string;
  rank: number;
  mawb: string;
  flight: string;
  origin: string;
  originCountry: string; // e.g. "China" for PVG
  commodity: string;
  riskScore: number;
  status: "RED LANE" | "INSPECT" | "GREEN LANE";
  shipper: string;
  consignee: string;
  declaredValue: number;
  estMarketValue: number;
  hsSuggestion: string;
  riskFactors: RiskFactor[];
  aiRecommendations: string[];
  dynamicSummary?: string;
  hawbList?: HouseAirwayBill[];
}

export interface FlightInfo {
  flight: string;
  origin: string;
  dest: string;
  totalMAWB: number;
  highRiskCount: number;
  watchlistHits: number;
  revenueRisk: number; // in RM
  recommendedExam: number; // e.g. 7 Shipments
  eta: string;
  terminal: string;
  carrierImage?: string;
}

export interface LangGraphNodeTrace {
  id: string;
  label: string;
  status: "idle" | "running" | "completed" | "failed";
  elapsedMs: number;
  input: string;
  output: string;
  logs: string[];
}

export interface LangGraphState {
  currentNodeId: string | null;
  history: string[];
  variables: Record<string, any>;
  nodes: LangGraphNodeTrace[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  graphTrace?: LangGraphNodeTrace[];
}

export interface User {
  id: string;
  displayName: string;
  email: string;
  photo?: string;
  role?: string;
}

export interface SystemStats {
  inboundFlights: number;
  totalMAWB: number;
  highRiskShipments: number;
  watchlistMatches: number;
  revenueAtRisk: number;
  revenueIncreaseYesterday: number;
}
