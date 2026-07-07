import type { ShipmentRecord } from './shipmentGrouper';

const SYSTEM_INSTRUCTION = (lang: string) => `You are an expert logistics analyst named Cargo Intelligence AI.
Your task is to analyze the provided air cargo shipment data and provide actionable insights.
Focus on identifying anomalies, highlighting key routing patterns, and flagging any missing information (like missing customs codes).
Format your response entirely in valid Markdown. Use headings, bullet points, and bold text for readability.
Keep the analysis concise, professional, and directly useful to a freight forwarder.
IMPORTANT: You must write your entire response in ${lang}.`;

export async function generateCargoInsights(shipments: ShipmentRecord[], apiKey: string, language: string = 'English'): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  
  // We limit the payload to essential fields to save tokens and prevent huge requests
  const payloadData = shipments.map(s => ({
    hbs: s.hbsNumber,
    route: `${s.origin || '?'} -> ${s.destination || '?'}`,
    shipper: s.shipper,
    consignee: s.consignee,
    commodity: s.commodity,
    htsCodes: s.htsCodes,
    ociInfo: s.ociInfo
  }));

  // If there are thousands of records, we might want to truncate, but let's assume < 1000 for typical FHL files
  const requestBody = {
    contents: [{
      parts: [{
        text: `Here is a summary of the current shipment records:\n${JSON.stringify(payloadData.slice(0, 500), null, 2)}\n\nPlease provide a detailed logistics analysis report.`
      }]
    }],
    systemInstruction: {
      parts: [{ text: SYSTEM_INSTRUCTION(language) }]
    },
    generationConfig: {
      temperature: 0.3
    }
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `API Error: ${res.status} ${res.statusText}`);
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('No valid response received from AI model.');
  return text;
}
