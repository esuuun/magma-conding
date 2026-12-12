import { HeroTrail } from '../data/heroTrails.js';

export interface ParsedRecommendation {
  maxRadiusKm: number | null;
  allRadiiKm: number[];
  isSectoral: boolean;
  requiresManualReview: boolean;
  matchedPhrases: string[];
}

export interface AssessedCheckpoint {
  order: number;
  name: string;
  lat: number;
  lng: number;
  elevationM: number;
  description: string;
  officialLayer: {
    krbLevel: number | null;
    krbRemark: string | null;
    laharAdvisory: string | null;
    groundMovementLevel: string | null;
    earthquakeClass: string | null;
  };
  referenceLayer: {
    distanceToCraterKm: number;
    insideIllustrativeRadius: boolean;
  };
  riskTier: 'safe' | 'caution' | 'danger';
  reasons: string[];
}

const SECTORAL_KEYWORDS = [
  'sektor',
  'lembah',
  'sungai',
  'aliran',
  'bukaan kawah',
  'tenggara',
  'barat daya',
  'barat laut',
  'timur laut',
  'selatan',
  'utara',
  'barat',
  'timur',
];

export function parseRecommendationText(text: string): ParsedRecommendation {
  const normalized = (text || '').toLowerCase();
  const radiusRegex = /radius\s+(?:sejauh\s+)?(\d+(?:[.,]\d+)?)\s*km/gi;
  const allRadiiKm: number[] = [];
  const matchedPhrases: string[] = [];

  for (const match of text.matchAll(radiusRegex)) {
    const val = parseFloat(match[1].replace(',', '.'));
    if (!Number.isNaN(val) && val > 0 && val < 100) {
      allRadiiKm.push(val);
      matchedPhrases.push(match[0]);
    }
  }

  const isSectoral = SECTORAL_KEYWORDS.some((kw) => normalized.includes(kw));
  const maxRadiusKm = allRadiiKm.length > 0 ? Math.max(...allRadiiKm) : null;

  return {
    maxRadiusKm,
    allRadiiKm,
    isSectoral,
    requiresManualReview: isSectoral || maxRadiusKm === null,
    matchedPhrases,
  };
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

export async function assessHeroTrail(
  craterLat: number,
  craterLng: number,
  recommendationText: string,
  trail: HeroTrail,
  myLocationFetcher: (lat: number, lng: number) => Promise<any>
): Promise<{
  parsed: ParsedRecommendation;
  checkpoints: AssessedCheckpoint[];
  recommendedSafePosOrder: number;
  recommendedSafePosName: string;
}> {
  const parsed = parseRecommendationText(recommendationText);
  const checkpoints: AssessedCheckpoint[] = [];

  for (const cp of trail.checkpoints) {
    let locData: any = null;
    try {
      const res = await myLocationFetcher(cp.lat, cp.lng);
      locData = res?.data ?? res;
    } catch {
      locData = null;
    }

    const krbLevel = locData?.volcano?.indga != null ? Number(locData.volcano.indga) : null;
    const krbRemark = locData?.volcano?.remark ?? null;
    const laharAdvisory = locData?.volcano_advisory?.remark ?? locData?.volcano_advisory?.namobj ?? null;
    const groundMovementLevel = locData?.ground_movement?.unsur ?? null;
    const earthquakeClass = locData?.earthquake?.kelas ?? null;

    const distanceToCraterKm = haversineKm(craterLat, craterLng, cp.lat, cp.lng);
    const insideIllustrativeRadius =
      parsed.maxRadiusKm !== null ? distanceToCraterKm <= parsed.maxRadiusKm : false;

    const reasons: string[] = [];
    let riskTier: 'safe' | 'caution' | 'danger' = 'safe';

    if (krbLevel !== null && krbLevel >= 3) {
      riskTier = 'danger';
      reasons.push(`Masuk KRB Gunung Api Tingkat ${krbLevel} (Resmi PVMBG)`);
    } else if (krbLevel === 2) {
      riskTier = 'caution';
      reasons.push(`KRB Gunung Api Tingkat 2`);
    }

    if (insideIllustrativeRadius) {
      riskTier = 'danger';
      reasons.push(`Dalam ilustrasi jarak ${parsed.maxRadiusKm} km dari kawah (${distanceToCraterKm} km)`);
    }

    if (laharAdvisory) {
      if (riskTier === 'safe') riskTier = 'caution';
      reasons.push(`Pemodelan Lahar: ${String(laharAdvisory).slice(0, 60)}`);
    }

    if (groundMovementLevel && groundMovementLevel.toLowerCase().includes('tinggi')) {
      if (riskTier === 'safe') riskTier = 'caution';
      reasons.push(`Kerentanan Gerakan Tanah: ${groundMovementLevel}`);
    }

    checkpoints.push({
      ...cp,
      officialLayer: {
        krbLevel,
        krbRemark,
        laharAdvisory,
        groundMovementLevel,
        earthquakeClass,
      },
      referenceLayer: {
        distanceToCraterKm,
        insideIllustrativeRadius,
      },
      riskTier,
      reasons,
    });
  }

  let recommendedSafePosOrder = 0;
  let recommendedSafePosName = 'Tutup Total (Semua Pos di Zona Bahaya)';
  for (const cp of checkpoints) {
    if (cp.riskTier === 'danger') {
      break;
    }
    recommendedSafePosOrder = cp.order;
    recommendedSafePosName = `${cp.name} (${cp.referenceLayer.distanceToCraterKm} km)`;
  }

  return {
    parsed,
    checkpoints,
    recommendedSafePosOrder,
    recommendedSafePosName,
  };
}
