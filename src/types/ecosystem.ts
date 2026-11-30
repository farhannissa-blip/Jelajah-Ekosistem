export type BiomeId = 'hutan' | 'laut' | 'sawah' | 'pegunungan' | 'gurun';
export type SceneId = BiomeId | 'piramida';

export type DisturbanceMode =
  | 'seimbang'
  | 'predator_puncak_hilang'
  | 'predator_menengah_turun'
  | 'produsen_rusak'
  | 'konsumen_hilang';

export type TimeOfDay = 'pagi' | 'siang' | 'sore';

export type TrophicRole =
  | 'produsen'
  | 'konsumen1'
  | 'konsumen2'
  | 'konsumen3'
  | 'pengurai'
  | 'abiotik';

export type AnimalModelType =
  | 'harimau'
  | 'rusa'
  | 'ular'
  | 'tikus'
  | 'elang'
  | 'katak'
  | 'belalang'
  | 'ikan_kecil'
  | 'penyu'
  | 'hiu'
  | 'kepiting'
  | 'kambing'
  | 'rubah'
  | 'unta'
  | 'kalajengking'
  | 'tikus_kanguru'
  | 'serangga_gurun'
  | 'kelinci_gurun'
  | 'kadal_gurun'
  | 'rubah_fennec'
  | 'ular_derik'
  | 'koyote';

export interface SpeciesData {
  id: string;
  name: string;
  latinOrGroup: string;
  role: TrophicRole;
  roleLabel: string;
  modelType?: AnimalModelType;
  energyKcal: number;
  diet: string;
  eatenBy: string;
  description: string;
  ipaFact: string;
  baseCount: number;
}

export interface AbioticFactor {
  id: string;
  name: string;
  role: string;
  detail: string;
}

export interface SpeciesInteraction {
  type: 'Mutualisme' | 'Komensalisme' | 'Parasitisme' | 'Predasi' | 'Kompetisi';
  pair: string;
  explanation: string;
}

export interface DisturbanceScenario {
  mode: DisturbanceMode;
  label: string;
  shortLabel: string;
  causeTitle: string;
  causes: string[];
  visualSummary: string;
  chainEffect: string[];
  populationMultipliers: {
    produsen: number;
    konsumen1: number;
    konsumen2: number;
    konsumen3: number;
    pengurai: number;
  };
  populationCounts: {
    produsen: number;
    konsumen1: number;
    konsumen2: number;
    konsumen3: number;
  };
}

export interface BiomeData {
  id: BiomeId;
  name: string;
  shortName: string;
  subtitle: string;
  accentHex: string;
  summary: string;
  species: SpeciesData[];
  abiotic: AbioticFactor[];
  interactions: SpeciesInteraction[];
  energyChainOrder: string[]; // names in food chain order
  disturbances: Record<DisturbanceMode, DisturbanceScenario>;
}

export interface PyramidTierData {
  tier: number; // 1 = Produsen (bottom), 4 = Konsumen III (apex), 0 = Pengurai
  id: string;
  name: string;
  roleLabel: string;
  energyKcal: string;
  energyPercent: string;
  colorHex: string;
  examples: string[];
  explanation: string;
  energyTransferNote: string;
  ipaKeyPoint: string;
}

export interface GuidedAnimationStep {
  id: string;
  title: string;
  stageLabel: string;
  narration: string;
  disturbance: DisturbanceMode;
  showEnergyFlow: boolean;
  timeOfDay: TimeOfDay;
  explodeAmount?: number;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  durationSec: number;
}

export interface VoiceoverCue {
  atSec: number;
  sceneId: SceneId;
  disturbance: DisturbanceMode;
  showEnergyFlow: boolean;
  timeOfDay: TimeOfDay;
  explodeAmount?: number;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
}

export interface VoiceoverSection {
  id: string;
  sceneId: SceneId | 'umum' | 'harmoni';
  chapter: string;
  title: string;
  estimatedDuration: string;
  durationSec: number;
  audioUrl: string;
  toneCue: string;
  visualCue: string;
  script: string;
  cues: VoiceoverCue[];
}

export interface SelectedEntity {
  id: string;
  title: string;
  subtitle: string;
  roleLabel: string;
  category: TrophicRole | 'piramida';
  energyText?: string;
  diet?: string;
  eatenBy?: string;
  description: string;
  extraNote?: string;
  ipaFact?: string;
}

export interface HarmonyAction {
  id: string;
  title: string;
  category: string;
  description: string;
  impact: string;
}
