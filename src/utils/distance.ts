import {
  DestinationHub,
  Facility,
  GenderPolicy,
  Property,
  PropertyType,
} from '../types/rental';

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function findMatchingDestination(
  query: string,
  hubs: DestinationHub[],
  properties?: Property[]
): DestinationHub | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;

  // 1. Exact hub match
  const exact = hubs.find(
    (h) => h.name.toLowerCase() === q || h.shortName.toLowerCase() === q
  );
  if (exact) return exact;

  // 2. Direct substring match on hub name, shortName, or city
  const directSub = hubs.find(
    (h) =>
      h.name.toLowerCase().includes(q) ||
      h.shortName.toLowerCase().includes(q) ||
      h.city.toLowerCase() === q
  );
  if (directSub) return directSub;

  // 3. Token-overlap match against hub names (handles e.g. "TIT Bhopal", "MIT Pune", "North Campus")
  const tokens = q.split(/[\s,/-]+/).filter((t) => t.length >= 2);
  if (tokens.length > 0) {
    let bestHub: DestinationHub | null = null;
    let bestScore = 0;
    for (const h of hubs) {
      const hay = `${h.name} ${h.shortName} ${h.city}`.toLowerCase();
      const score = tokens.reduce((acc, tok) => acc + (hay.includes(tok) ? 1 : 0), 0);
      if (score > bestScore && score >= Math.min(2, tokens.length)) {
        bestScore = score;
        bestHub = h;
      }
    }
    if (bestHub) return bestHub;
  }

  // 4. Locality / nearbyHub match from properties database (builds a synthetic destination pin)
  if (properties && properties.length > 0) {
    const matchedProps = properties.filter(
      (p) =>
        p.locality.toLowerCase().includes(q) ||
        p.nearbyHub.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q)
    );
    if (matchedProps.length > 0) {
      const avgLat =
        matchedProps.reduce((sum, p) => sum + p.lat, 0) / matchedProps.length;
      const avgLng =
        matchedProps.reduce((sum, p) => sum + p.lng, 0) / matchedProps.length;
      return {
        id: `custom-${q.replace(/\s+/g, '-')}`,
        name: `${query.trim()} (${matchedProps[0].city})`,
        shortName: query.trim(),
        city: matchedProps[0].city,
        category: 'Workplace',
        lat: Number(avgLat.toFixed(4)),
        lng: Number(avgLng.toFixed(4)),
      };
    }
  }

  // 5. Fallback partial city match
  return hubs.find((h) => h.city.toLowerCase().includes(q)) || null;
}

export interface ParsedVoiceSearch {
  city: string | null;
  matchedHub: DestinationHub | null;
  maxBudget: number | null;
  propertyTypes: PropertyType[];
  facilities: Facility[];
  genderFilter: 'All' | GenderPolicy;
  residualQuery: string;
}

export function parseSearchTranscript(
  transcript: string,
  hubs: DestinationHub[],
  cities: readonly string[],
  properties?: Property[]
): ParsedVoiceSearch {
  const lower = transcript.toLowerCase().trim();
  const matchedCity =
    cities.find((c) => lower.includes(c.toLowerCase())) ||
    (lower.includes('bangalore') ? 'Bengaluru' : null);
  const matchedHub = findMatchingDestination(transcript, hubs, properties);

  const kMatch = lower.match(/(\d+)\s*k\b/);
  const numMatch = lower.match(/(\d{4,5})/);
  let maxBudget: number | null = null;
  if (kMatch) {
    maxBudget = Math.min(25000, Math.max(2500, Number(kMatch[1]) * 1000));
  } else if (numMatch) {
    maxBudget = Math.min(25000, Math.max(2500, Number(numMatch[1])));
  }

  const propertyTypes: PropertyType[] = [];
  if (lower.includes('hostel') || lower.includes('हॉस्टल')) propertyTypes.push('Hostel');
  else if (lower.includes('apartment') || lower.includes('flat') || lower.includes('1bhk'))
    propertyTypes.push('Apartment');
  else if (lower.includes('rental room') || lower.includes('private room'))
    propertyTypes.push('Rental Room');
  else if (lower.includes('pg') || lower.includes('पीजी')) propertyTypes.push('PG');

  const facilities: Facility[] = [];
  if (lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('वाई-फाई'))
    facilities.push('Wi-Fi');
  if (lower.includes('food') || lower.includes('mess') || lower.includes('खाना'))
    facilities.push('Food Included');
  if (/\bac\b|air condition/.test(lower)) facilities.push('AC');
  if (lower.includes('laundry')) facilities.push('Laundry');
  if (lower.includes('parking')) facilities.push('Parking');

  let genderFilter: 'All' | GenderPolicy = 'All';
  if (lower.includes('girl') || lower.includes('women') || lower.includes('लड़कियों')) {
    genderFilter = 'Girls Only';
  } else if (lower.includes('boy') || lower.includes('men') || lower.includes('लड़कों')) {
    genderFilter = 'Boys Only';
  }

  const hasStructuredSignals =
    Boolean(matchedCity || matchedHub || maxBudget || propertyTypes.length || facilities.length || genderFilter !== 'All');

  return {
    city: matchedCity || (matchedHub ? matchedHub.city : null),
    matchedHub,
    maxBudget,
    propertyTypes,
    facilities,
    genderFilter,
    residualQuery: hasStructuredSignals ? '' : transcript.trim(),
  };
}

export interface PriceInsight {
  avgRent: number;
  diffAmount: number;
  diffPercent: number;
  status: 'below' | 'near' | 'above';
  sampleSize: number;
  scopeLabel: string;
}

export function computeLocalityPriceInsight(
  property: Property,
  allProperties: Property[]
): PriceInsight {
  const sameCityAvailable = allProperties.filter(
    (p) => p.city === property.city && p.availability !== 'Full'
  );
  const sameCityType = sameCityAvailable.filter(
    (p) => p.propertyType === property.propertyType
  );
  const peers = sameCityType.length >= 2 ? sameCityType : sameCityAvailable;
  const scopeLabel =
    sameCityType.length >= 2
      ? `${property.city} ${property.propertyType}s (Demo Sample)`
      : `${property.city} rentals (Demo Sample)`;

  const avgRent =
    peers.length > 0
      ? Math.round(peers.reduce((sum, p) => sum + p.monthlyRent, 0) / peers.length)
      : property.monthlyRent;

  const diffAmount = property.monthlyRent - avgRent;
  const diffPercent = avgRent > 0 ? Math.round((diffAmount / avgRent) * 100) : 0;

  let status: PriceInsight['status'] = 'near';
  if (diffPercent <= -6) status = 'below';
  else if (diffPercent >= 6) status = 'above';

  return {
    avgRent,
    diffAmount,
    diffPercent,
    status,
    sampleSize: peers.length,
    scopeLabel,
  };
}
