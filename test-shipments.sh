#!/usr/bin/env bash
# Sample shipments to test the LangGraph analysis pipeline.
# Usage: bash test-shipments.sh
# Prerequisites: server running on localhost:3000, logged in via /auth/developer

BASE="http://localhost:3000"
COOKIE="cookies.txt"

# Login as developer
curl -s -c "$COOKIE" "$BASE/auth/developer" -o /dev/null

echo "=== Injecting 5 test shipments ==="

# ── 1. HIGH RISK: Lithium batteries from high-risk origin + undervalued ──
echo ""
echo "[1/5] Lithium Batteries from Shenzhen — expect RED LANE (score ~85+)"
curl -s -b "$COOKIE" -X POST "$BASE/api/ingest-manifest" \
  -H "Content-Type: application/json" \
  -d '{
    "flight": {
      "flight": "MH388",
      "origin": "SZX",
      "dest": "KUL",
      "totalMAWB": 1,
      "highRiskCount": 1,
      "watchlistHits": 0,
      "revenueRisk": 150000,
      "recommendedExam": 1,
      "eta": "18:30 MYT",
      "terminal": "KLIA Cargo Terminal 1"
    },
    "shipments": [{
      "id": "test-lit-001",
      "rank": 1,
      "mawb": "99887766551",
      "flight": "MH388",
      "origin": "SZX",
      "originCountry": "China",
      "commodity": "Lithium Ion Batteries Model XR-9",
      "riskScore": 0,
      "status": "Pending Import",
      "shipper": "Shenzhen Power Cell Co Ltd",
      "consignee": "XYZ Sdn Bhd",
      "declaredValue": 5000,
      "estMarketValue": 35000,
      "hsSuggestion": "8507.60.00",
      "riskFactors": [],
      "aiRecommendations": [],
      "dynamicSummary": "",
      "hawbList": []
    }]
  }'

# ── 2. MEDIUM-HIGH: Luxury goods from Dubai + fuzzy watchlist ──
echo ""
echo "[2/5] Luxury Handbags from Dubai — expect INSPECT/RED (score ~65+)"
curl -s -b "$COOKIE" -X POST "$BASE/api/ingest-manifest" \
  -H "Content-Type: application/json" \
  -d '{
    "flight": {
      "flight": "EK305",
      "origin": "DXB",
      "dest": "KUL",
      "totalMAWB": 1,
      "highRiskCount": 1,
      "watchlistHits": 0,
      "revenueRisk": 80000,
      "recommendedExam": 1,
      "eta": "20:15 MYT",
      "terminal": "KLIA Cargo Terminal 1"
    },
    "shipments": [{
      "id": "test-lux-002",
      "rank": 1,
      "mawb": "99887766552",
      "flight": "EK305",
      "origin": "DXB",
      "originCountry": "UAE",
      "commodity": "Designer Luxury Handbags",
      "riskScore": 0,
      "status": "Pending Import",
      "shipper": "Dubai Luxury Goods Ltd",
      "consignee": "KL Premium Retail Sdn Bhd",
      "declaredValue": 8000,
      "estMarketValue": 28000,
      "hsSuggestion": "4202.21.00",
      "riskFactors": [],
      "aiRecommendations": [],
      "dynamicSummary": "",
      "hawbList": []
    }]
  }'

# ── 3. MEDIUM: Replica goods from Thailand ──
echo ""
echo "[3/5] Replica Watches from Bangkok — expect INSPECT (score ~55+)"
curl -s -b "$COOKIE" -X POST "$BASE/api/ingest-manifest" \
  -H "Content-Type: application/json" \
  -d '{
    "flight": {
      "flight": "TG415",
      "origin": "BKK",
      "dest": "KUL",
      "totalMAWB": 1,
      "highRiskCount": 0,
      "watchlistHits": 0,
      "revenueRisk": 30000,
      "recommendedExam": 1,
      "eta": "16:00 MYT",
      "terminal": "KLIA Cargo Terminal 2"
    },
    "shipments": [{
      "id": "test-rep-003",
      "rank": 1,
      "mawb": "99887766553",
      "flight": "TG415",
      "origin": "BKK",
      "originCountry": "Thailand",
      "commodity": "Replica Designer Watches",
      "riskScore": 0,
      "status": "Pending Import",
      "shipper": "Bangkok Timepiece Trading",
      "consignee": "Street Market Wholesale KL",
      "declaredValue": 3000,
      "estMarketValue": 15000,
      "hsSuggestion": "9102.11.00",
      "riskFactors": [],
      "aiRecommendations": [],
      "dynamicSummary": "",
      "hawbList": []
    }]
  }'

# ── 4. LOW: Medical supplies from Japan ──
echo ""
echo "[4/5] Surgical Masks from Tokyo — expect GREEN LANE (score <30)"
curl -s -b "$COOKIE" -X POST "$BASE/api/ingest-manifest" \
  -H "Content-Type: application/json" \
  -d '{
    "flight": {
      "flight": "NH816",
      "origin": "NRT",
      "dest": "KUL",
      "totalMAWB": 1,
      "highRiskCount": 0,
      "watchlistHits": 0,
      "revenueRisk": 5000,
      "recommendedExam": 0,
      "eta": "21:30 MYT",
      "terminal": "KLIA Cargo Terminal 1"
    },
    "shipments": [{
      "id": "test-med-004",
      "rank": 1,
      "mawb": "99887766554",
      "flight": "NH816",
      "origin": "NRT",
      "originCountry": "Japan",
      "commodity": "Surgical Masks N95",
      "riskScore": 0,
      "status": "Pending Import",
      "shipper": "Nippon Medical Supply Corp",
      "consignee": "KL Healthcare Distributors",
      "declaredValue": 18000,
      "estMarketValue": 19500,
      "hsSuggestion": "6307.90.40",
      "riskFactors": [],
      "aiRecommendations": [],
      "dynamicSummary": "",
      "hawbList": []
    }]
  }'

# ── 5. HIGH: Counterfeit electronics from Pakistan + over-invoiced ──
echo ""
echo "[5/5] Mobile Phones from Karachi — expect RED LANE (score ~70+)"
curl -s -b "$COOKIE" -X POST "$BASE/api/ingest-manifest" \
  -H "Content-Type: application/json" \
  -d '{
    "flight": {
      "flight": "EK607",
      "origin": "KHI",
      "dest": "KUL",
      "totalMAWB": 1,
      "highRiskCount": 1,
      "watchlistHits": 0,
      "revenueRisk": 60000,
      "recommendedExam": 1,
      "eta": "23:00 MYT",
      "terminal": "KLIA Cargo Terminal 1"
    },
    "shipments": [{
      "id": "test-mob-005",
      "rank": 1,
      "mawb": "99887766555",
      "flight": "EK607",
      "origin": "KHI",
      "originCountry": "Pakistan",
      "commodity": "Mobile Phones Refurbished",
      "riskScore": 0,
      "status": "Pending Import",
      "shipper": "Karachi Electronics Bazaar",
      "consignee": "Budget Gadgets Wholesale KL",
      "declaredValue": 25000,
      "estMarketValue": 18000,
      "hsSuggestion": "8517.13.00",
      "riskFactors": [],
      "aiRecommendations": [],
      "dynamicSummary": "",
      "hawbList": []
    }]
  }'

echo ""
echo "=== Injection complete ==="
echo ""
echo "Now run analysis on each:"
echo ""
echo "  # High risk: Lithium batteries + watchlist hit"
echo "  curl -s -b $COOKIE -X POST $BASE/api/run-langgraph -H 'Content-Type: application/json' -d '{\"mawb\":\"99887766551\"}'"
echo ""
echo "  # Med-high: Luxury goods + fuzzy watchlist"
echo "  curl -s -b $COOKIE -X POST $BASE/api/run-langgraph -H 'Content-Type: application/json' -d '{\"mawb\":\"99887766552\"}'"
echo ""
echo "  # Medium: Replica watches"
echo "  curl -s -b $COOKIE -X POST $BASE/api/run-langgraph -H 'Content-Type: application/json' -d '{\"mawb\":\"99887766553\"}'"
echo ""
echo "  # Low: Surgical masks"
echo "  curl -s -b $COOKIE -X POST $BASE/api/run-langgraph -H 'Content-Type: application/json' -d '{\"mawb\":\"99887766554\"}'"
echo ""
echo "  # High: Mobile phones from Pakistan"
echo "  curl -s -b $COOKIE -X POST $BASE/api/run-langgraph -H 'Content-Type: application/json' -d '{\"mawb\":\"99887766555\"}'"
echo ""
