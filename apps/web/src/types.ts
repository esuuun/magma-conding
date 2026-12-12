export interface ComplianceInfo {
  source: string;
  fetched_at: string;
  stale: boolean;
  disclaimer: string;
}

export interface CheckpointAssessment {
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

export interface VolcanoAssessment {
  volcano: {
    code: string;
    name: string;
    province: string;
    regency: string;
    elevationM: number;
    lat: number;
    lng: number;
    statusLevel: number;
    statusText: string;
  };
  latestVar: {
    noticenumber: string;
    tanggal: string;
    dibuat_oleh: string;
    rekomendasi: string;
    visual?: { deskripsi?: string };
  } | null;
  heroTrail: {
    id: string;
    trailName: string;
    region: string;
    sourceAttribution: string;
    parsed: {
      maxRadiusKm: number | null;
      isSectoral: boolean;
      requiresManualReview: boolean;
    };
    checkpoints: CheckpointAssessment[];
    recommendedSafePosOrder: number;
    recommendedSafePosName: string;
  } | null;
  activeGovernance: any | null;
  cameras: Array<{
    id: string;
    station: string;
    sensor: string;
    captured_at: string | null;
    urls: string[];
  }>;
  compliance: ComplianceInfo;
}
