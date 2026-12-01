export type Lang = 'en' | 'zh';

export type BodyId =
  | 'sun'
  | 'moon'
  | 'mercury'
  | 'venus'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune';

export interface DisplaySettings {
  constellationLines: boolean;
  constellationNames: boolean;
  starNames: boolean;
  solarSystem: boolean;
  deepSky: boolean;
  ecliptic: boolean;
  celestialEquator: boolean;
  horizontalGrid: boolean;
  equatorialGrid: boolean;
  limitMag: number;
}

export interface Prefs {
  settings: DisplaySettings;
  timeZone: string;
  lang: Lang;
}

export interface SavedLocation {
  latitude: number;
  longitude: number;
  elevation: number;
  source: 'manual' | 'auto';
  label?: string;
}

export interface ViewState {
  zoom: number;
  panX: number;
  panY: number;
  rotation: number;
}

export type Selection =
  | { kind: 'star'; index: number }
  | { kind: 'body'; id: BodyId }
  | { kind: 'dso'; index: number }
  | null;

export interface City {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  population: number;
}
