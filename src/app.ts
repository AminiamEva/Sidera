import { buildFrame } from './astro/frame';
import type { SkyFrame } from './astro/frame';
import type { SkyBody } from './astro/bodies';
import type {
  BodyId,
  City,
  DisplaySettings,
  Lang,
  Prefs,
  SavedLocation,
  Selection,
  ViewState,
} from './types';
import { Clock } from './clock';
import { bodyKey, t } from './i18n';
import type { MessageKey } from './i18n';
import {
  GeolocationError,
  acceptAutoLocation,
  cityLabel,
  requestGeolocation,
  resolveInitialLocation,
  searchCities as searchCityList,
} from './location';
import type { GeoErrorCode } from './location';
import {
  browserStorage,
  loadLocation,
  loadPrefs,
  normaliseSettings,
  saveLocation,
  savePrefs,
  DEFAULT_SETTINGS,
} from './settings';
import { loadCities, loadConstellations, loadMessier, loadStars } from './astro/data';
import type { ConstellationData, MessierObject, StarCatalogue } from './astro/data';
import { isValidTimeZone, parseLocalInput, utcFromZoned } from './astro/time';
import { applyRotation, vecToAltAz } from './astro/vec';
import type { Vec3 } from './astro/vec';
import { DEFAULT_VIEW, Projector, clampView } from './render/projection';
import { Renderer } from './render/renderer';
import type { DebugObject } from './render/renderer';
import {
  formatAngle,
  formatDec,
  formatDistanceAu,
  formatMagnitude,
  formatRa,
  phaseKey,
} from './render/format';
import { Interactions } from './interaction';
import { Ui } from './ui';
import type { InfoModel, TimeView } from './ui';

const GEO_ERROR_KEYS: Record<GeoErrorCode, MessageKey> = {
  denied: 'loc.err.denied',
  unavailable: 'loc.err.unavailable',
  timeout: 'loc.err.timeout',
  generic: 'loc.err.generic',
};

const FALLBACK_VIEW = { ...DEFAULT_VIEW };

export interface DebugBody {
  id: BodyId;
  kind: SkyBody['kind'];
  altitude: number;
  azimuth: number;
  raJ2000: number;
  decJ2000: number;
  raOfDate: number;
  decOfDate: number;
  magnitude: number;
  distanceAu: number;
  phaseFraction: number;
  moonPhaseDeg?: number;
  screen: { x: number; y: number } | null;
}

export interface DebugStar {
  index: number;
  ra: number;
  dec: number;
  magnitude: number;
  ci: number;
  name: string | null;
  designation: string | null;
  constellation: string | null;
  altitude: number;
  azimuth: number;
  screen: { x: number; y: number } | null;
}

export interface DebugState {
  loaded: boolean;
  failed: boolean;
  lang: Lang;
  timeMs: number;
  live: boolean;
  rate: number;
  timeZone: string;
  location: SavedLocation | null;
  locationHint: boolean;
  autoPending: boolean;
  view: ViewState;
  selection: Selection;
  settings: DisplaySettings;
  starCount: number;
  visibleStars: number;
  bodyCount: number;
}

export interface SideraDebug {
  readonly ready: Promise<void>;
  isReady(): boolean;
  state(): DebugState;
  setLocation(
    latitude: number,
    longitude: number,
    elevation?: number,
    options?: { source?: 'manual' | 'auto'; label?: string; persist?: boolean },
  ): void;
  clearLocation(): void;
  setTime(iso: string): number;
  setTimeMs(ms: number): void;
  setNow(): void;
  setLive(live: boolean): void;
  setRate(rate: number): void;
  setTimeZone(timeZone: string): void;
  setView(view: Partial<ViewState>): ViewState;
  getView(): ViewState;
  resetView(): void;
  project(altitude: number, azimuth: number): { x: number; y: number };
  unproject(x: number, y: number): { altitude: number; azimuth: number };
  bodies(): DebugBody[];
  body(id: BodyId): DebugBody | null;
  findStar(name: string): number | null;
  star(index: number): DebugStar | null;
  screenOf(kind: 'star' | 'body', id: string | number): { x: number; y: number } | null;
  listObjects(): DebugObject[];
  pickAt(x: number, y: number): Selection;
  select(kind: 'star' | 'body' | null, id?: string | number): Selection;
  selection(): Selection;
  settings(): DisplaySettings;
  setSetting<K extends keyof DisplaySettings>(key: K, value: DisplaySettings[K]): void;
  prefs(): Prefs;
  ensureCities(): Promise<number>;
  searchCities(query: string): City[];
  requestAutoLocation(): Promise<{ ok: boolean; code?: string }>;
  lastRender(): {
    timeMs: number;
    visibleStars: number;
    selectionScreen: { x: number; y: number } | null;
  };
  moonPhase(): number | null;
}

export class SideraApp {
  private readonly canvas: HTMLCanvasElement;
  private readonly storage: ReturnType<typeof browserStorage>;
  private readonly clock: Clock;
  private readonly renderer: Renderer;
  private readonly projector = new Projector();
  private readonly ui: Ui;
  private readonly baseUrl: URL;

  private preferences: Prefs;
  private currentLocation: SavedLocation | null;
  private revision = 0;
  private autoPending = false;

  private view: ViewState = { ...DEFAULT_VIEW };
  private selection: Selection = null;

  private stars: StarCatalogue | null = null;
  private constellations: ConstellationData | null = null;
  private cities: City[] | null = null;
  private cityLoad: Promise<void> | null = null;
  private constellationNames = new Map<string, string>();

  private frame: SkyFrame | null = null;
  private frameMs = 0;
  private width = 1;
  private height = 1;
  private dirty = true;

  private loaded = false;
  private failed = false;
  private readyResolved = false;
  private resolveReady: () => void = () => {};
  private lastStatus = 0;

  readonly ready: Promise<void>;
  readonly debug: SideraDebug;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.baseUrl = new URL('.', document.baseURI);
    this.storage = browserStorage();
    this.preferences = loadPrefs(this.storage);
    this.currentLocation = loadLocation(this.storage);
    this.clock = new Clock();
    this.renderer = new Renderer(canvas);
    this.ready = new Promise((resolve) => {
      this.resolveReady = resolve;
    });
    this.view = { ...DEFAULT_VIEW };
    this.ui = new Ui(this);
    new Interactions(canvas, {
      getView: () => this.view,
      applyView: (view) => this.applyView(view),
      viewport: () => ({ width: this.width, height: this.height }),
      zoomAt: (x, y, factor, rotationDelta = 0) => {
        this.applyView(this.zoomAround(x, y, factor, rotationDelta));
      },
      panBy: (dx, dy) => {
        this.applyView({
          ...this.view,
          panX: this.view.panX + dx,
          panY: this.view.panY + dy,
        });
      },
      rotateBy: (delta) => {
        this.applyView({ ...this.view, rotation: this.view.rotation + delta });
      },
      pick: (x, y, tolerance) => this.renderer.pickAt(x, y, tolerance)?.selection ?? null,
      select: (selection) => this.applySelection(selection),
      resetView: () => this.applyView({ ...FALLBACK_VIEW }),
      dismiss: () => this.ui.closePanels(),
    });
    this.debug = this.createDebug();
    this.start();
  }

  // ------------------------------------------------------------- public API

  get lang(): Lang {
    return this.preferences.lang;
  }

  get prefs(): Prefs {
    return this.preferences;
  }

  get location(): SavedLocation | null {
    return this.currentLocation;
  }

  timeState(): TimeView {
    return {
      timeMs: this.clock.timeMs(),
      live: this.clock.isLive(),
      rate: this.clock.getRate(),
    };
  }

  requestAutoLocation(): Promise<{ ok: boolean; code?: string }> {
    if (this.autoPending) return Promise.resolve({ ok: false, code: 'pending' });
    const revision = this.revision;
    this.autoPending = true;
    this.ui.setLocationError(null);
    this.ui.setAppStatus(t(this.lang, 'loc.locating'));
    return requestGeolocation()
      .then((position) => {
        if (!acceptAutoLocation(revision, this.revision)) {
          return { ok: false, code: 'superseded' };
        }
        this.applyLocation(
          {
            latitude: position.latitude,
            longitude: position.longitude,
            elevation: position.elevation,
            source: 'auto',
          },
          { persist: true },
        );
        return { ok: true };
      })
      .catch((error: unknown) => {
        if (revision !== this.revision) return { ok: false, code: 'superseded' };
        const code: GeoErrorCode =
          error instanceof GeolocationError ? error.code : 'generic';
        this.ui.setLocationError(GEO_ERROR_KEYS[code]);
        this.ui.setAppStatus(t(this.lang, 'app.locationHint'));
        return { ok: false, code };
      })
      .finally(() => {
        this.autoPending = false;
        this.updateAppStatus();
      });
  }

  setManualLocation(latitude: number, longitude: number, elevation: number): void {
    this.applyLocation(
      { latitude, longitude, elevation, source: 'manual' },
      { persist: true },
    );
  }

  selectCity(city: City): void {
    this.applyLocation(
      {
        latitude: city.latitude,
        longitude: city.longitude,
        elevation: 0,
        source: 'manual',
        label: cityLabel(city),
      },
      { persist: true },
    );
    this.setTimeZone(city.timeZone);
  }

  applyWallClock(value: string): boolean {
    const parts = parseLocalInput(value);
    if (!parts) return false;
    try {
      const ms = utcFromZoned(parts, this.preferences.timeZone);
      this.setTimeMs(ms);
      return true;
    } catch {
      return false;
    }
  }

  setTimeMs(ms: number): void {
    if (!Number.isFinite(ms)) return;
    this.clock.setTime(ms);
    this.afterTimeChange();
  }

  setNow(): void {
    this.clock.setTime(Date.now());
    this.clock.setLive(true);
    this.afterTimeChange();
  }

  setLive(live: boolean): void {
    this.clock.setLive(live);
    this.afterTimeChange();
  }

  setRate(rate: number): void {
    if (!Number.isFinite(rate)) return;
    this.clock.setRate(rate);
    this.ui.syncTime();
    this.dirty = true;
    this.refreshInfo();
  }

  setTimeZone(timeZone: string): void {
    if (!isValidTimeZone(timeZone)) return;
    this.preferences = { ...this.preferences, timeZone };
    savePrefs(this.storage, this.preferences);
    this.ui.syncTime();
  }

  setLanguage(lang: Lang): void {
    if (lang !== 'en' && lang !== 'zh') return;
    this.preferences = { ...this.preferences, lang };
    savePrefs(this.storage, this.preferences);
    this.ui.setLanguageView();
    this.updateAppStatus();
    this.refreshInfo();
    this.dirty = true;
  }

  setSetting<K extends keyof DisplaySettings>(key: K, value: DisplaySettings[K]): void {
    const merged = { ...this.preferences.settings, [key]: value } as DisplaySettings;
    this.preferences = {
      ...this.preferences,
      settings: normaliseSettings(merged, DEFAULT_SETTINGS),
    };
    savePrefs(this.storage, this.preferences);
    this.ui.syncDisplay(this.preferences.settings);
    this.dirty = true;
  }

  resetDisplaySettings(): void {
    this.preferences = {
      ...this.preferences,
      settings: { ...DEFAULT_SETTINGS },
    };
    savePrefs(this.storage, this.preferences);
    this.ui.syncDisplay(this.preferences.settings);
    this.dirty = true;
  }

  clearSelection(): void {
    this.applySelection(null);
  }

  applySelection(selection: Selection): void {
    this.selection = selection;
    this.refreshInfo();
    this.dirty = true;
  }

  pickAt(x: number, y: number): Selection {
    return this.renderer.pickAt(x, y, 13)?.selection ?? null;
  }

  ensureCities(): Promise<number> {
    if (this.cities) return Promise.resolve(this.cities.length);
    const load =
      this.cityLoad ??
      (this.cityLoad = loadCities(this.baseUrl)
        .then((cities) => {
          this.cities = cities;
        })
        .catch((error: unknown) => {
          console.warn('city list unavailable', error);
          this.cities = [];
        }));
    return load.then(() => this.cities?.length ?? 0);
  }

  searchCities(query: string): City[] {
    return this.cities ? searchCityList(this.cities, query) : [];
  }

  // --------------------------------------------------------------- internal

  private start(): void {
    this.ui.syncAll();
    this.ui.setAppStatus(t(this.lang, 'app.loading'));
    this.resize();
    window.addEventListener('resize', this.handleResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    requestAnimationFrame(this.tick);
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [stars, constellations, messier] = await Promise.all([
        loadStars(this.baseUrl),
        loadConstellations(this.baseUrl),
        loadMessier(this.baseUrl).catch(() => [] as MessierObject[]),
      ]);
      this.stars = stars;
      this.constellations = constellations;
      this.constellationNames = new Map(
        constellations.labels.map((label) => [label.id, label.name] as const),
      );
      this.renderer.prepare(stars, constellations);
      this.renderer.setMessier(messier);
      this.loaded = true;
      this.failed = false;
      this.rebuildFrame();
      this.dirty = true;
      const plan = resolveInitialLocation(this.currentLocation);
      if (plan.requestGeolocation) {
        void this.requestAutoLocation();
      } else {
        this.updateAppStatus();
      }
    } catch (error) {
      this.failed = true;
      console.error(error);
      this.ui.setAppStatus(t(this.lang, 'app.error'), true);
      this.finishReady();
    }
  }

  private updateAppStatus(): void {
    if (this.failed) {
      this.ui.setAppStatus(t(this.lang, 'app.error'), true);
      return;
    }
    if (!this.loaded) return;
    if (!this.currentLocation) {
      this.ui.setAppStatus(t(this.lang, 'app.locationHint'));
      return;
    }
    this.ui.setAppStatus(null);
  }

  private applyLocation(
    location: SavedLocation,
    options: { persist: boolean },
  ): void {
    this.revision++;
    this.currentLocation = location;
    if (options.persist) saveLocation(this.storage, location);
    this.ui.setLocationError(null);
    this.ui.setAppStatus(null);
    this.updateAppStatus();
    this.rebuildFrame();
    this.refreshInfo();
    this.dirty = true;
  }

  private afterTimeChange(): void {
    this.rebuildFrame();
    this.ui.syncTime();
    this.refreshInfo();
    this.dirty = true;
  }

  private rebuildFrame(): void {
    const ms = this.clock.timeMs();
    const location = this.currentLocation ?? { latitude: 0, longitude: 0, elevation: 0 };
    this.frame = buildFrame(
      ms,
      location.latitude,
      location.longitude,
      location.elevation,
    );
    this.frameMs = ms;
    this.dirty = true;
  }

  private applyView(view: ViewState): void {
    this.view = clampView(view, this.width, this.height);
    this.projector.setViewport(this.width, this.height);
    this.projector.setView(this.view);
    this.dirty = true;
  }

  private zoomAround(
    x: number,
    y: number,
    factor: number,
    rotationDelta: number,
  ): ViewState {
    this.projector.setViewport(this.width, this.height);
    this.projector.setView(this.view);
    return this.projector.zoomAround(x, y, factor, rotationDelta);
  }

  private readonly handleResize = (): void => {
    this.resize();
  };

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width || window.innerWidth));
    const height = Math.max(1, Math.round(rect.height || window.innerHeight));
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, window.devicePixelRatio || 1);
    this.projector.setViewport(width, height);
    this.projector.setView(this.view);
    this.dirty = true;
  }

  private readonly tick = (): void => {
    requestAnimationFrame(this.tick);
    const perf = performance.now();
    if (this.loaded && this.clock.isRunning()) {
      const ms = this.clock.timeMs();
      const rate = Math.abs(this.clock.getRate());
      const interval = this.clock.isLive()
        ? 400
        : Math.min(400, Math.max(40, 600 / Math.max(1, rate)));
      if (Math.abs(ms - this.frameMs) >= interval) {
        this.rebuildFrame();
      }
    }
    if (this.dirty) {
      this.draw();
      this.dirty = false;
    }
    if (perf - this.lastStatus > 500) {
      this.lastStatus = perf;
      this.ui.syncTime();
      if (this.selection) this.refreshInfo();
    }
  };

  private draw(): void {
    if (!this.loaded || !this.stars || !this.constellations || !this.frame) return;
    this.renderer.render({
      frame: this.frame,
      settings: this.preferences.settings,
      view: this.view,
      selection: this.selection,
      lang: this.lang,
    });
    this.ui.positionInfo(this.renderer.getSelectionScreen());
    this.finishReady();
  }

  private finishReady(): void {
    if (this.readyResolved) return;
    this.readyResolved = true;
    this.resolveReady();
  }

  private refreshInfo(): void {
    if (!this.selection) {
      this.ui.hideInfo();
      return;
    }
    const model = this.buildInfo();
    if (!model) {
      this.ui.hideInfo();
      return;
    }
    this.ui.showInfo(model);
    this.ui.positionInfo(this.renderer.getSelectionScreen());
  }

  private buildInfo(): InfoModel | null {
    if (!this.selection || !this.stars || !this.frame) return null;
    const lang = this.lang;
    const selection = this.selection;
    const frame = this.frame;

    if (selection.kind === 'dso') {
      const obj = this.renderer.getMessierObject(selection.index);
      if (!obj) return null;
      const name = obj.name ? `M ${obj.m} · ${obj.name}` : `M ${obj.m}`;
      const typeLabel = obj.type;
      const sizeArcmin = obj.size > 0 ? `${obj.size.toFixed(1)}′` : '—';
      const rows = [
        { label: t(lang, 'info.dsoType'), value: typeLabel },
        { label: t(lang, 'info.mag'), value: formatMagnitude(obj.mag) },
        { label: t(lang, 'info.dsoSize'), value: sizeArcmin },
        {
          label: t(lang, 'info.epochJ2000'),
          value: `${formatRa(obj.ra, false)} ${formatDec(obj.dec, false)}`,
        },
      ];
      return { name, sub: t(lang, 'info.dsoName'), rows };
    }

    if (selection.kind === 'body') {
      const body = frame.bodies.find((item) => item.id === selection.id);
      if (!body || body.altitude < -0.5) return null;
      const name = t(lang, bodyKey(body.id));
      const percent = Math.round(body.phaseFraction * 100);
      const typeLabel =
        body.kind === 'sun'
          ? t(lang, 'type.sun')
          : body.kind === 'moon'
            ? `${t(lang, 'type.moon')} · ${
                body.moonPhaseDeg === undefined
                  ? '—'
                  : t(lang, phaseKey(body.moonPhaseDeg))
              } · ${percent}%`
            : t(lang, 'type.planet');
      const rows = [
        { label: t(lang, 'info.alt'), value: formatAngle(body.altitude) },
        { label: t(lang, 'info.az'), value: formatAngle(body.azimuth) },
        { label: t(lang, 'info.mag'), value: formatMagnitude(body.magnitude) },
        ...(body.kind === 'sun'
          ? []
          : [
              {
                label: t(lang, 'info.illuminated'),
                value: `${percent}%`,
              },
            ]),
        { label: t(lang, 'info.dist'), value: formatDistanceAu(body.distanceAu) },
        {
          label: t(lang, 'info.epochJ2000'),
          value: `${formatRa(body.raJ2000, false)} ${formatDec(body.decJ2000, false)}`,
        },
        {
          label: t(lang, 'info.epochOfDate'),
          value: `${formatRa(body.raOfDate, false)} ${formatDec(body.decOfDate, false)}`,
        },
      ];
      return { name, sub: typeLabel, rows };
    }

    const index = selection.index;
    const info = this.stars.names.get(index);
    if (!this.renderer.isStarVisible(index)) return null;
    const vector: Vec3 = [
      this.stars.x[index],
      this.stars.y[index],
      this.stars.z[index],
    ];
    const { alt, az } = vecToAltAz(applyRotation(frame.eqjToHor, vector));
    const constellation = info?.constellation
      ? this.constellationNames.get(info.constellation)
      : undefined;
    const designation = info?.designation ?? null;
    const proper = info?.name ?? null;
    const name = proper ?? designation ?? (info?.hip ? `HIP ${info.hip}` : t(lang, 'type.star'));
    const sub = constellation
      ? `${t(lang, 'type.star')} · ${constellation}`
      : t(lang, 'type.star');
    const rows = [
      { label: t(lang, 'info.mag'), value: formatMagnitude(this.stars.mag[index]) },
      {
        label: t(lang, 'info.epochJ2000'),
        value: `${formatRa(this.stars.ra[index])} ${formatDec(this.stars.dec[index])}`,
      },
      { label: t(lang, 'info.alt'), value: formatAngle(alt) },
      { label: t(lang, 'info.az'), value: formatAngle(az) },
      ...(designation && proper
        ? [{ label: t(lang, 'info.type'), value: designation }]
        : []),
    ];
    return { name, sub, rows };
  }

  private createDebug(): SideraDebug {
    const self = this;
    return {
      ready: this.ready,
      isReady: () => self.loaded && self.frame !== null,
      state: () => ({
        loaded: self.loaded,
        failed: self.failed,
        lang: self.lang,
        timeMs: self.clock.timeMs(),
        live: self.clock.isLive(),
        rate: self.clock.getRate(),
        timeZone: self.prefs.timeZone,
        location: self.location,
        locationHint: self.location === null,
        autoPending: self.autoPending,
        view: { ...self.view },
        selection: self.selection,
        settings: { ...self.prefs.settings },
        starCount: self.stars?.count ?? 0,
        visibleStars: self.renderer.getVisibleStarCount(),
        bodyCount: self.frame?.bodies.length ?? 0,
      }),
      setLocation: (latitude, longitude, elevation = 0, options = {}) => {
        self.applyLocation(
          {
            latitude,
            longitude,
            elevation,
            source: options.source ?? 'manual',
            ...(options.label ? { label: options.label } : {}),
          },
          { persist: options.persist !== false },
        );
      },
      clearLocation: () => {
        self.revision++;
        self.currentLocation = null;
        saveLocation(self.storage, null);
        self.ui.setLocationError(null);
        self.updateAppStatus();
        self.rebuildFrame();
        self.dirty = true;
      },
      setTime: (iso) => {
        const ms = Date.parse(iso);
        if (!Number.isFinite(ms)) throw new Error(`Invalid date: ${iso}`);
        self.setTimeMs(ms);
        return ms;
      },
      setTimeMs: (ms) => self.setTimeMs(ms),
      setNow: () => self.setNow(),
      setLive: (live) => self.setLive(live),
      setRate: (rate) => self.setRate(rate),
      setTimeZone: (timeZone) => self.setTimeZone(timeZone),
      setView: (view) => {
        self.applyView({ ...self.view, ...view });
        return { ...self.view };
      },
      getView: () => ({ ...self.view }),
      resetView: () => self.applyView({ ...FALLBACK_VIEW }),
      project: (altitude, azimuth) => {
        self.projector.setViewport(self.width, self.height);
        self.projector.setView(self.view);
        return self.projector.projectAltAz(altitude, azimuth);
      },
      unproject: (x, y) => {
        self.projector.setViewport(self.width, self.height);
        self.projector.setView(self.view);
        return self.projector.unproject(x, y);
      },
      bodies: () => (self.frame ? self.frame.bodies.map((body) => self.debugBody(body)) : []),
      body: (id) => {
        const body = self.frame?.bodies.find((item) => item.id === id);
        return body ? self.debugBody(body) : null;
      },
      findStar: (name) => {
        if (!self.stars) return null;
        const needle = name.trim().toLowerCase();
        for (const [index, info] of self.stars.names) {
          if (
            (info.name && info.name.toLowerCase() === needle) ||
            (info.designation && info.designation.toLowerCase() === needle)
          ) {
            return index;
          }
        }
        return null;
      },
      star: (index) => self.debugStar(index),
      screenOf: (kind, id) =>
        kind === 'body'
          ? self.renderer.getBodyScreen(id as BodyId)
          : self.renderer.getStarScreen(Number(id)),
      listObjects: () => self.renderer.listObjects(self.lang),
      pickAt: (x, y) => self.pickAt(x, y),
      select: (kind, id) => {
        if (!kind || id === undefined) {
          self.applySelection(null);
          return null;
        }
        if (kind === 'star') {
          self.applySelection({ kind: 'star', index: Number(id) });
        } else {
          self.applySelection({ kind: 'body', id: id as BodyId });
        }
        return self.selection;
      },
      selection: () => self.selection,
      settings: () => ({ ...self.prefs.settings }),
      setSetting: <K extends keyof DisplaySettings>(key: K, value: DisplaySettings[K]) =>
        self.setSetting(key, value),
      prefs: () => ({
        ...self.prefs,
        settings: { ...self.prefs.settings },
      }),
      ensureCities: () => self.ensureCities(),
      searchCities: (query) => self.searchCities(query),
      requestAutoLocation: () => self.requestAutoLocation(),
      lastRender: () => ({
        timeMs: self.frameMs,
        visibleStars: self.renderer.getVisibleStarCount(),
        selectionScreen: self.renderer.getSelectionScreen(),
      }),
      moonPhase: () => {
        const moon = self.frame?.bodies.find((body) => body.id === 'moon');
        return moon?.moonPhaseDeg ?? null;
      },
    };
  }

  private debugBody(body: SkyBody): DebugBody {
    return {
      id: body.id,
      kind: body.kind,
      altitude: body.altitude,
      azimuth: body.azimuth,
      raJ2000: body.raJ2000,
      decJ2000: body.decJ2000,
      raOfDate: body.raOfDate,
      decOfDate: body.decOfDate,
      magnitude: body.magnitude,
      distanceAu: body.distanceAu,
      phaseFraction: body.phaseFraction,
      ...(body.moonPhaseDeg === undefined ? {} : { moonPhaseDeg: body.moonPhaseDeg }),
      screen: this.renderer.getBodyScreen(body.id),
    };
  }

  private debugStar(index: number): DebugStar | null {
    if (!this.stars || !Number.isInteger(index) || index < 0 || index >= this.stars.count) {
      return null;
    }
    const info = this.stars.names.get(index);
    let altitude = -90;
    let azimuth = 0;
    if (this.frame) {
      const vector: Vec3 = [
        this.stars.x[index],
        this.stars.y[index],
        this.stars.z[index],
      ];
      const horizontal = applyRotation(this.frame.eqjToHor, vector);
      const altAz = vecToAltAz(horizontal);
      altitude = altAz.alt;
      azimuth = altAz.az;
    }
    return {
      index,
      ra: this.stars.ra[index],
      dec: this.stars.dec[index],
      magnitude: this.stars.mag[index],
      ci: this.stars.ci[index],
      name: info?.name ?? null,
      designation: info?.designation ?? null,
      constellation: info?.constellation ?? null,
      altitude,
      azimuth,
      screen: this.renderer.getStarScreen(index),
    };
  }
}
