import type { SideraApp } from './app';
import { applyTranslations, t } from './i18n';
import type { MessageKey } from './i18n';
import {
  formatOffset,
  formatWallClock,
  listTimeZones,
  localInputValue,
  zonedParts,
  zoneOffsetMs,
} from './astro/time';
import { formatCoordinates, parseCoordinate } from './location';
import { clamp } from './astro/vec';
import type { DisplaySettings, Lang } from './types';

const PANELS = ['location', 'time', 'display'] as const;
type PanelName = (typeof PANELS)[number];

export interface InfoRow {
  label: string;
  value: string;
}

export interface InfoModel {
  name: string;
  sub: string;
  rows: InfoRow[];
}

export interface TimeView {
  timeMs: number;
  live: boolean;
  rate: number;
}

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element as T;
}

function formatRate(rate: number): string {
  return rate < 0 ? `−${Math.abs(rate)}` : String(rate);
}

/**
 * The entire user-visible chrome: three edge buttons, three small panels and a
 * compact object card. Everything the chart itself draws stays on the canvas.
 */
export class Ui {
  private readonly app: SideraApp;

  private readonly buttons: Record<PanelName, HTMLButtonElement>;
  private readonly panels: Record<PanelName, HTMLElement>;
  private activePanel: PanelName | null = null;

  private readonly locAuto = byId<HTMLButtonElement>('loc-auto');
  private readonly locStatus = byId<HTMLParagraphElement>('loc-status');
  private readonly locForm = byId<HTMLFormElement>('loc-form');
  private readonly locLat = byId<HTMLInputElement>('loc-lat');
  private readonly locLon = byId<HTMLInputElement>('loc-lon');
  private readonly locElev = byId<HTMLInputElement>('loc-elev');
  private readonly locSearch = byId<HTMLInputElement>('loc-search');
  private readonly locResults = byId<HTMLUListElement>('loc-results');

  private readonly timeInput = byId<HTMLInputElement>('time-input');
  private readonly tzSelect = byId<HTMLSelectElement>('tz-select');
  private readonly timeNow = byId<HTMLButtonElement>('time-now');
  private readonly timeLive = byId<HTMLButtonElement>('time-live');
  private readonly rateSelect = byId<HTMLSelectElement>('rate-select');
  private readonly rateCustom = byId<HTMLInputElement>('rate-custom');
  private readonly timeStatus = byId<HTMLParagraphElement>('time-status');

  private readonly limitInput = byId<HTMLInputElement>('set-limit');
  private readonly limitOut = byId<HTMLOutputElement>('limit-out');
  private readonly langSelect = byId<HTMLSelectElement>('set-lang');
  private readonly resetButton = byId<HTMLButtonElement>('set-reset');

  private readonly info = byId<HTMLElement>('info');
  private readonly infoName = byId<HTMLDivElement>('info-name');
  private readonly infoSub = byId<HTMLDivElement>('info-sub');
  private readonly infoRows = byId<HTMLDListElement>('info-rows');
  private readonly appStatus = byId<HTMLParagraphElement>('app-status');
  private readonly liveRegion = byId<HTMLDivElement>('live-region');

  private locationError: MessageKey | null = null;
  private searchTimer: number | null = null;
  private searchSeq = 0;
  private infoVisible = false;

  constructor(app: SideraApp) {
    this.app = app;
    this.buttons = {
      location: byId<HTMLButtonElement>('btn-location'),
      time: byId<HTMLButtonElement>('btn-time'),
      display: byId<HTMLButtonElement>('btn-display'),
    };
    this.panels = {
      location: byId<HTMLElement>('panel-location'),
      time: byId<HTMLElement>('panel-time'),
      display: byId<HTMLElement>('panel-display'),
    };

    for (const name of PANELS) {
      this.buttons[name].addEventListener('click', () => this.toggle(name));
    }
    for (const name of PANELS) {
      this.panels[name].dataset.panelName = name;
    }
    document.querySelectorAll<HTMLElement>('[data-close]').forEach((element) => {
      element.addEventListener('click', () => {
        if (element.closest('.info')) this.app.clearSelection();
        else this.closePanels();
      });
    });

    document.addEventListener('pointerdown', (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (
        target.closest('.panel') ||
        target.closest('.edge-controls') ||
        target.closest('.info')
      ) {
        return;
      }
      this.closePanels();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (!this.locResults.hidden) {
        this.locResults.hidden = true;
        return;
      }
      if (this.activePanel) {
        this.closePanels();
        return;
      }
      if (this.infoVisible) this.app.clearSelection();
    });

    this.wireLocation();
    this.wireTime();
    this.wireDisplay();
  }

  // ---------------------------------------------------------------- panels

  openPanel(name: PanelName): void {
    this.closePanels();
    this.panels[name].hidden = false;
    this.buttons[name].setAttribute('aria-expanded', 'true');
    this.activePanel = name;
    if (name === 'location') void this.app.ensureCities();
  }

  closePanels(): void {
    for (const name of PANELS) {
      this.panels[name].hidden = true;
      this.buttons[name].setAttribute('aria-expanded', 'false');
    }
    this.activePanel = null;
    this.locResults.hidden = true;
  }

  private toggle(name: PanelName): void {
    if (this.activePanel === name) this.closePanels();
    else this.openPanel(name);
  }

  // -------------------------------------------------------------- location

  private wireLocation(): void {
    this.locAuto.addEventListener('click', () => {
      this.locationError = null;
      this.syncLocation();
      this.app.requestAutoLocation();
    });

    this.locForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const latitude = parseCoordinate(this.locLat.value, 'latitude');
      const longitude = parseCoordinate(this.locLon.value, 'longitude');
      const elevation = Number(this.locElev.value || '0');
      if (latitude === null || longitude === null) {
        this.setLocationError('loc.err.invalid');
        this.announce(t(this.app.lang, 'loc.err.invalid'));
        return;
      }
      this.locationError = null;
      this.app.setManualLocation(
        latitude,
        longitude,
        Number.isFinite(elevation) ? clamp(elevation, -500, 9000) : 0,
      );
    });

    this.locSearch.addEventListener('focus', () => {
      void this.app.ensureCities().then(() => this.runSearch());
    });
    this.locSearch.addEventListener('input', () => {
      if (this.searchTimer !== null) window.clearTimeout(this.searchTimer);
      this.searchTimer = window.setTimeout(() => this.runSearch(), 140);
    });
    this.locSearch.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        this.locResults.hidden = true;
        return;
      }
      if (event.key === 'Enter') {
        const first = this.locResults.querySelector('button');
        if (!this.locResults.hidden && first instanceof HTMLElement) {
          event.preventDefault();
          first.click();
        }
      }
    });
  }

  private async runSearch(): Promise<void> {
    const seq = ++this.searchSeq;
    await this.app.ensureCities();
    if (seq !== this.searchSeq) return;
    const query = this.locSearch.value;
    if (!query.trim()) {
      this.locResults.hidden = true;
      this.locResults.replaceChildren();
      return;
    }
    const results = this.app.searchCities(query);
    this.locResults.replaceChildren();
    for (const city of results) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.append(document.createTextNode(city.name));
      const country = document.createElement('span');
      country.className = 'country';
      country.textContent = city.country;
      button.append(country);
      button.addEventListener('click', () => {
        this.locSearch.value = '';
        this.locResults.hidden = true;
        this.locResults.replaceChildren();
        this.locationError = null;
        this.app.selectCity(city);
        this.locSearch.blur();
      });
      item.append(button);
      this.locResults.append(item);
    }
    this.locResults.hidden = results.length === 0;
  }

  setLocationError(error: MessageKey | null): void {
    this.locationError = error;
    this.syncLocation();
  }

  syncLocation(): void {
    const lang = this.app.lang;
    const location = this.app.location;
    const coords = location
      ? formatCoordinates(location.latitude, location.longitude)
      : '';

    if (location) {
      this.locLat.value = String(round(location.latitude));
      this.locLon.value = String(round(location.longitude));
      this.locElev.value = String(Math.round(location.elevation));
    }

    if (this.locationError) {
      this.locStatus.textContent = t(lang, this.locationError);
      this.locStatus.classList.add('error');
      return;
    }
    this.locStatus.classList.remove('error');
    if (!location) {
      this.locStatus.textContent = '';
      return;
    }
    this.locStatus.textContent =
      location.source === 'auto'
        ? t(lang, 'loc.auto', { coords })
        : location.label
          ? t(lang, 'loc.city', { name: location.label, coords })
          : t(lang, 'loc.manual', { coords });
  }

  // ------------------------------------------------------------------ time

  private wireTime(): void {
    this.tzSelect.replaceChildren();
    const zones = listTimeZones();
    if (!zones.includes(this.app.prefs.timeZone)) zones.unshift(this.app.prefs.timeZone);
    for (const zone of zones) {
      const option = document.createElement('option');
      option.value = zone;
      option.textContent = zone.replace(/_/g, ' ');
      this.tzSelect.append(option);
    }
    this.tzSelect.value = this.app.prefs.timeZone;

    this.tzSelect.addEventListener('change', () => {
      this.app.setTimeZone(this.tzSelect.value);
    });
    this.timeInput.addEventListener('change', () => {
      if (!this.app.applyWallClock(this.timeInput.value)) {
        this.syncTime();
        this.announce(t(this.app.lang, 'loc.err.invalid'));
      }
    });
    this.timeNow.addEventListener('click', () => this.app.setNow());
    this.timeLive.addEventListener('click', () => {
      this.app.setLive(!this.app.timeState().live);
    });
    this.rateSelect.addEventListener('change', () => {
      this.app.setRate(Number(this.rateSelect.value));
    });
    this.rateCustom.addEventListener('change', () => {
      const value = Number(this.rateCustom.value);
      if (Number.isFinite(value) && Math.abs(value) <= 100000) {
        this.app.setRate(value);
        this.rateCustom.value = String(value);
      } else {
        this.syncTime();
      }
    });
  }

  syncTime(): void {
    const lang = this.app.lang;
    const state = this.app.timeState();
    const timeZone = this.app.prefs.timeZone;
    const local = formatWallClock(zonedParts(state.timeMs, timeZone));
    const offset = formatOffset(zoneOffsetMs(state.timeMs, timeZone));

    if (document.activeElement !== this.timeInput) {
      this.timeInput.value = localInputValue(state.timeMs, timeZone);
    }
    this.tzSelect.value = timeZone;
    this.timeLive.setAttribute('aria-pressed', String(state.live));

    const rateText = String(state.rate);
    if (this.rateSelect.querySelector(`option[value="${rateText}"]`)) {
      this.rateSelect.value = rateText;
    } else {
      this.rateSelect.value = '';
    }
    if (document.activeElement !== this.rateCustom) {
      this.rateCustom.value = rateText;
    }

    this.timeStatus.classList.remove('error');
    if (state.live) {
      this.timeStatus.textContent = t(lang, 'time.liveStatus', { time: local, offset });
    } else if (state.rate === 0) {
      this.timeStatus.textContent = t(lang, 'time.pausedStatus', { time: local, offset });
    } else {
      this.timeStatus.textContent = t(lang, 'time.rateStatus', {
        rate: formatRate(state.rate),
        time: local,
        offset,
      });
    }
  }

  // --------------------------------------------------------------- display

  private wireDisplay(): void {
    document.querySelectorAll<HTMLInputElement>('input[data-setting]').forEach((input) => {
      input.addEventListener('change', () => {
        const key = input.dataset.setting;
        if (!key || key === 'limitMag') return;
        if (!(key in this.app.prefs.settings)) return;
        const settingKey = key as Exclude<keyof DisplaySettings, 'limitMag'>;
        this.app.setSetting(settingKey, input.checked);
      });
    });

    this.limitInput.addEventListener('input', () => {
      const value = Math.round(clamp(Number(this.limitInput.value), 4, 7.5) * 10) / 10;
      this.limitOut.textContent = value.toFixed(1);
      this.app.setSetting('limitMag', value);
    });

    this.langSelect.addEventListener('change', () => {
      this.app.setLanguage(this.langSelect.value as Lang);
    });

    this.resetButton.addEventListener('click', () => {
      this.app.resetDisplaySettings();
      this.syncDisplay(this.app.prefs.settings);
      this.announce(t(this.app.lang, 'display.reset'));
    });
  }

  syncDisplay(settings: DisplaySettings): void {
    document.querySelectorAll<HTMLInputElement>('input[data-setting]').forEach((input) => {
      const key = input.dataset.setting as keyof DisplaySettings | undefined;
      if (!key) return;
      input.checked = Boolean(settings[key]);
    });
    this.limitInput.value = settings.limitMag.toFixed(1);
    this.limitOut.textContent = settings.limitMag.toFixed(1);
    this.langSelect.value = this.app.lang;
  }

  // ------------------------------------------------------------- lifecycle

  syncAll(): void {
    applyTranslations(document, this.app.lang);
    this.langSelect.value = this.app.lang;
    this.syncDisplay(this.app.prefs.settings);
    this.syncLocation();
    this.syncTime();
  }

  setLanguageView(): void {
    applyTranslations(document, this.app.lang);
    this.langSelect.value = this.app.lang;
    this.syncLocation();
    this.syncTime();
  }

  // ------------------------------------------------------------------ info

  showInfo(model: InfoModel): void {
    this.infoName.textContent = model.name;
    this.infoSub.textContent = model.sub;
    const rows = document.createDocumentFragment();
    for (const row of model.rows) {
      const wrapper = document.createElement('div');
      wrapper.className = 'info-row';
      const term = document.createElement('dt');
      term.textContent = row.label;
      const value = document.createElement('dd');
      value.textContent = row.value;
      wrapper.append(term, value);
      rows.append(wrapper);
    }
    this.infoRows.replaceChildren(rows);
    this.info.hidden = false;
    this.infoVisible = true;
  }

  hideInfo(): void {
    this.info.hidden = true;
    this.infoVisible = false;
  }

  positionInfo(point: { x: number; y: number } | null): void {
    if (!this.infoVisible || !point) return;
    const rect = this.info.getBoundingClientRect();
    const margin = 12;
    const buttonZone = { right: 60, bottom: 60 }; // avoid bottom-right edge buttons
    let left = point.x + 16;
    let top = point.y + 16;
    if (left + rect.width > window.innerWidth - margin) left = point.x - rect.width - 16;
    if (top + rect.height > window.innerHeight - margin) top = point.y - rect.height - 16;
    // Shift left if overlapping the button zone
    if (left + rect.width > window.innerWidth - buttonZone.right && top + rect.height > window.innerHeight - buttonZone.bottom) {
      left = Math.max(margin, window.innerWidth - buttonZone.right - rect.width - margin);
    }
    left = clamp(left, margin, Math.max(margin, window.innerWidth - rect.width - margin));
    top = clamp(top, margin, Math.max(margin, window.innerHeight - rect.height - margin));
    this.info.style.left = `${Math.round(left)}px`;
    this.info.style.top = `${Math.round(top)}px`;
    this.info.style.right = 'auto';
    this.info.style.bottom = 'auto';
  }

  // ---------------------------------------------------------------- status

  setAppStatus(text: string | null, error = false): void {
    if (!text) {
      this.appStatus.hidden = true;
      this.appStatus.textContent = '';
      return;
    }
    this.appStatus.hidden = false;
    this.appStatus.textContent = text;
    this.appStatus.classList.toggle('error', error);
  }

  announce(text: string): void {
    this.liveRegion.textContent = '';
    window.setTimeout(() => {
      this.liveRegion.textContent = text;
    }, 30);
  }

  updateInfoIfVisible(model: InfoModel | null): void {
    if (!model) {
      this.hideInfo();
      return;
    }
    this.showInfo(model);
  }

  isInfoVisible(): boolean {
    return this.infoVisible;
  }
}

function round(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}
