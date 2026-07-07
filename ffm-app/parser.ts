export interface FFMFlight {
  flight_number: string;
  departure_date_time: string;
  origin: string;
  destination: string;
  arrival_date_time: string;
  aircraft_reg: string;
}

export interface FFMConsignment {
  awb_number: string;
  origin: string;
  destination: string;
  pieces: number;
  weight: number;
  volume: number;
  description: string;
  special_handling: string;
}

export interface ParsedFFM {
  flight: FFMFlight | null;
  consignments: FFMConsignment[];
}

export function parseFFM(text: string): ParsedFFM {
  const lines = text.split('\n').map(line => line.trim()).filter(line => line.length > 0);
  
  let flight: FFMFlight | null = null;
  const consignments: FFMConsignment[] = [];
  let currentConsignment: FFMConsignment | null = null;

  for (const line of lines) {
    if (line.startsWith('FFM/')) continue;
    if (line === 'LAST') break;

    // Flight detail line: e.g. 1/AK883/02JUL1335/DMK/9MVAF/MY/02JUL1655/KUL
    if (line.startsWith('1/')) {
      const parts = line.split('/');
      if (parts.length >= 8) {
        flight = {
          flight_number: parts[1],
          departure_date_time: parts[2],
          origin: parts[3],
          aircraft_reg: parts[4],
          // parts[5] is unknown 'MY'
          arrival_date_time: parts[6],
          destination: parts[7]
        };
      }
      continue;
    }

    // Point of Unloading (just 3 chars)
    if (line.length === 3 && flight && line === flight.destination) {
      continue;
    }

    // Consignment line check: e.g. 807-22466776DMKKUL/P101K374.00MC0.45T501/FREIGHTCHAIN GE
    // It usually starts with an AWB (3 digits, hyphen, 8 digits)
    const awbRegex = /^(\d{3}-\d{8})([A-Z]{6})\/([PT])(\d+)K(\d+(\.\d+)?)MC(\d+(\.\d+)?)(T\d+)?\/(.+)$/;
    const match = line.match(awbRegex);
    
    if (match) {
      if (currentConsignment) {
        consignments.push(currentConsignment);
      }
      
      const awb_number = match[1];
      const originDest = match[2];
      const origin = originDest.substring(0, 3);
      const destination = originDest.substring(3, 6);
      const pieces = parseInt(match[4], 10);
      const weight = parseFloat(match[5]);
      const volume = parseFloat(match[7]);
      const description = match[10].trim();

      currentConsignment = {
        awb_number,
        origin,
        destination,
        pieces,
        weight,
        volume,
        description,
        special_handling: ''
      };
      continue;
    }

    // Special handling codes for the current consignment: e.g. /XPS
    if (line.startsWith('/') && currentConsignment) {
      const code = line.substring(1).trim();
      if (currentConsignment.special_handling) {
        currentConsignment.special_handling += `, ${code}`;
      } else {
        currentConsignment.special_handling = code;
      }
      continue;
    }
  }

  // Push the last consignment if exists
  if (currentConsignment) {
    consignments.push(currentConsignment);
  }

  return { flight, consignments };
}
