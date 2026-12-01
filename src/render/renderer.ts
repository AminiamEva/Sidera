import type { BodyId, DisplaySettings, Lang, Selection, ViewState } from '../types';
import type { ConstellationData, MessierObject, StarCatalogue } from '../astro/data';
import {
  CELESTIAL_EQUATOR,
  ECLIPTIC,
  EQUATORIAL_GRID,
  HORIZONTAL_GRID,
} from '../astro/frame';
import type { SkyFrame } from '../astro/frame';
import type { SkyBody } from '../astro/bodies';
import { angularDistance, clamp, DEG, raDecToVec, slerp, TAU } from '../astro/vec';
import type { Vec3 } from '../astro/vec';
import { bodyKey, t } from '../i18n';
import { horizonPolylines } from './clip';
import type { ClippedPoint } from './clip';
import { bodyColor, colorBucket, STAR_COLORS, starRadius } from './colors';
import { Projector } from './projection';

const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const BG = '#04060a';

interface PreparedSegment {
  points: Vec3[];
}

interface PreparedConstellation {
  id: string;
  segments: PreparedSegment[];
}

interface LabelCandidate {
  index: number;
  magnitude: number;
  name: string;
}

interface BodyScreen {
  body: SkyBody;
  x: number;
  y: number;
  radius: number;
}

export interface RenderInput {
  frame: SkyFrame;
  settings: DisplaySettings;
  view: ViewState;
  selection: Selection;
  lang: Lang;
}

export interface PickResult {
  selection: Selection;
  screen: { x: number; y: number };
}

export interface DebugObject {
  kind: 'star' | 'body' | 'dso';
  id: string;
  name: string;
  magnitude: number;
  x: number;
  y: number;
}

export class Renderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly projector = new Projector();

  private dpr = 1;
  private width = 1;
  private height = 1;

  private stars: StarCatalogue | null = null;
  private order = new Int32Array(0);
  private starGroup = new Int32Array(0);
  private starRadii = new Float32Array(0);
  private groupColors: string[] = [];
  private groupRadii: number[] = [];
  private constellations: PreparedConstellation[] = [];
  private constellationLabels: Array<{ name: string; vec: Vec3 }> = [];
  private labelCandidates: LabelCandidate[] = [];
  private messier: MessierObject[] = [];
  private messierProjected: Array<{
    x: number;
    y: number;
    altitude: number;
    obj: MessierObject;
  }> = [];

  private starX = new Float32Array(0);
  private starY = new Float32Array(0);
  private starVisible = new Uint8Array(0);
  private visibleStars = new Int32Array(0);
  private visibleCount = 0;

  private bodyScreens: BodyScreen[] = [];
  private labelRects: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  private selectionScreen: { x: number; y: number } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.canvas = canvas;
    this.ctx = ctx;
  }

  setSize(width: number, height: number, dpr: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.dpr = Math.min(Math.max(dpr, 1), 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.projector.setViewport(this.width, this.height);
  }

  get viewport(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  prepare(stars: StarCatalogue, constellations: ConstellationData): void {
    this.stars = stars;
    this.constellationLabels = constellations.labels.map((label) => ({
      name: label.name,
      vec: raDecToVec(label.ra, label.dec),
    }));
    this.constellations = constellations.constellations.map((figure) => ({
      id: figure.id,
      segments: figure.segments.map((segment) => {
        const points: Vec3[] = [];
        for (let i = 0; i < segment.length - 1; i++) {
          const [raA, decA] = segment[i];
          const [raB, decB] = segment[i + 1];
          const a = raDecToVec(raA, decA);
          const b = raDecToVec(raB, decB);
          const length = angularDistance(a, b);
          const steps = clamp(Math.ceil(length / 1.5), 2, 24);
          for (let step = 0; step < steps; step++) {
            points.push(step === 0 ? a : slerp(a, b, step / steps));
          }
          points.push(b);
        }
        return { points };
      }),
    }));

    const groupKeyToId = new Map<number, number>();
    this.starGroup = new Int32Array(stars.count);
    this.starRadii = new Float32Array(stars.count);
    this.groupColors = [];
    this.groupRadii = [];
    for (let i = 0; i < stars.count; i++) {
      const radius = starRadius(stars.mag[i]);
      const radiusBucket = Math.round(radius * 4);
      const key = colorBucket(stars.ci[i]) * 64 + radiusBucket;
      let id = groupKeyToId.get(key);
      if (id === undefined) {
        id = this.groupColors.length;
        groupKeyToId.set(key, id);
        this.groupColors.push(STAR_COLORS[colorBucket(stars.ci[i])]);
        this.groupRadii.push(radiusBucket / 4);
      }
      this.starGroup[i] = id;
      this.starRadii[i] = radiusBucket / 4;
    }

    const counts = new Int32Array(this.groupColors.length);
    for (let i = 0; i < stars.count; i++) counts[this.starGroup[i]]++;
    const offsets = new Int32Array(counts.length);
    for (let i = 1; i < counts.length; i++) offsets[i] = offsets[i - 1] + counts[i - 1];
    const cursor = offsets.slice();
    this.order = new Int32Array(stars.count);
    for (let i = 0; i < stars.count; i++) {
      this.order[cursor[this.starGroup[i]]++] = i;
    }

    this.labelCandidates = [];
    for (const [index, name] of stars.names) {
      const label = name.name ?? name.designation;
      if (!label) continue;
      this.labelCandidates.push({ index, magnitude: stars.mag[index], name: label });
    }
    this.labelCandidates.sort((a, b) => a.magnitude - b.magnitude);

    this.starX = new Float32Array(stars.count);
    this.starY = new Float32Array(stars.count);
    this.starVisible = new Uint8Array(stars.count);
    this.visibleStars = new Int32Array(stars.count);
  }

  setMessier(objects: MessierObject[]): void {
    this.messier = objects;
  }

  render(input: RenderInput): void {
    const { frame, settings } = input;
    const ctx = this.ctx;
    this.projector.setViewport(this.width, this.height);
    this.projector.setView(input.view);
    this.bodyScreens = [];
    this.labelRects = [];
    this.visibleCount = 0;
    this.selectionScreen = null;
    this.starVisible.fill(0);
    this.bodyScreens.length = 0;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (settings.horizontalGrid) this.drawHorizontalGrid();
    if (settings.equatorialGrid) this.drawEquatorialGrid(frame);
    if (settings.celestialEquator) this.drawCelestialEquator(frame);
    if (settings.ecliptic) this.drawEcliptic(frame);
    if (settings.constellationLines) this.drawConstellationLines(frame);
    if (settings.deepSky) this.drawDeepSky(frame);
    this.drawStars(settings, frame.eqjToHorFlat);
    this.projectBodies(frame);
    if (settings.solarSystem) this.drawBodies(frame);
    this.drawHorizon();
    this.drawSelection(input.selection);

    if (settings.constellationNames) this.drawConstellationNames(frame);
    if (settings.solarSystem) this.drawBodyLabels(input.lang);
    if (settings.starNames) this.drawStarNames();
    this.drawCardinals();
  }

  getSelectionScreen(): { x: number; y: number } | null {
    return this.selectionScreen;
  }

  getVisibleStarCount(): number {
    return this.visibleCount;
  }

  isStarVisible(index: number): boolean {
    return this.starVisible[index] === 1;
  }

  pickAt(x: number, y: number, tolerance: number): PickResult | null {
    let best: PickResult | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const item of this.bodyScreens) {
      const distance = Math.hypot(item.x - x, item.y - y);
      const score = distance - item.radius * 0.8;
      if (distance <= tolerance + item.radius && score < bestScore) {
        bestScore = score;
        best = { selection: { kind: 'body', id: item.body.id }, screen: { x: item.x, y: item.y } };
      }
    }
    if (best) return best;

    for (let k = 0; k < this.messierProjected.length; k++) {
      const item = this.messierProjected[k];
      const distance = Math.hypot(item.x - x, item.y - y);
      if (distance <= tolerance + 6) {
        bestScore = distance;
        best = {
          selection: { kind: 'dso', index: k },
          screen: { x: item.x, y: item.y },
        };
      }
    }
    if (best) return best;

    for (let k = 0; k < this.visibleCount; k++) {
      const index = this.visibleStars[k];
      const distance = Math.hypot(this.starX[index] - x, this.starY[index] - y);
      const score = distance - this.starRadii[index] * 0.6;
      if (distance <= tolerance + this.starRadii[index] && score < bestScore) {
        bestScore = score;
        best = {
          selection: { kind: 'star', index },
          screen: { x: this.starX[index], y: this.starY[index] },
        };
      }
    }
    return best;
  }

  getStarScreen(index: number): { x: number; y: number } | null {
    return this.starVisible[index] ? { x: this.starX[index], y: this.starY[index] } : null;
  }

  getBodyScreen(id: BodyId): { x: number; y: number } | null {
    const found = this.bodyScreens.find((item) => item.body.id === id);
    return found ? { x: found.x, y: found.y } : null;
  }

  getMessierScreen(index: number): { x: number; y: number } | null {
    const item = this.messierProjected[index];
    return item ? { x: item.x, y: item.y } : null;
  }

  getMessierObject(index: number): MessierObject | null {
    const item = this.messierProjected[index];
    return item ? item.obj : null;
  }

  listObjects(lang: Lang, limit = 40): DebugObject[] {
    const stars = this.stars;
    const result: DebugObject[] = [];
    for (const body of this.bodyScreens) {
      result.push({
        kind: 'body',
        id: body.body.id,
        name: t(lang, bodyKey(body.body.id)),
        magnitude: body.body.magnitude,
        x: body.x,
        y: body.y,
      });
    }
    if (stars) {
      for (const candidate of this.labelCandidates) {
        if (result.length >= limit) break;
        if (!this.starVisible[candidate.index]) continue;
        result.push({
          kind: 'star',
          id: String(candidate.index),
          name: candidate.name,
          magnitude: candidate.magnitude,
          x: this.starX[candidate.index],
          y: this.starY[candidate.index],
        });
      }
    }
    return result;
  }

  private strokePolyline(points: Array<{ x: number; y: number }>): void {
    if (points.length < 2) return;
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();
  }

  private drawHorizontalGrid(): void {
    const ctx = this.ctx;
    const { centerX, centerY, radius } = this.projector;
    ctx.save();
    ctx.strokeStyle = 'rgba(118,144,180,0.15)';
    ctx.lineWidth = 0.7;
    for (const altitude of HORIZONTAL_GRID.altitudeCircles) {
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius * ((90 - altitude) / 90), 0, TAU);
      ctx.stroke();
    }
    for (const azimuth of HORIZONTAL_GRID.azimuthMeridians) {
      const rim = this.projector.projectAltAz(0, azimuth);
      ctx.beginPath();
      ctx.moveTo(centerX, centerY);
      ctx.lineTo(rim.x, rim.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawEquatorialGrid(frame: SkyFrame): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = 'rgba(116,138,172,0.17)';
    ctx.lineWidth = 0.65;
    const m = frame.eqdToHor;
    for (const meridian of EQUATORIAL_GRID.meridians) this.strokeRotated(m, meridian);
    for (const parallel of EQUATORIAL_GRID.parallels) this.strokeRotated(m, parallel);
    ctx.restore();
  }

  private drawCelestialEquator(frame: SkyFrame): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = 'rgba(150,174,204,0.34)';
    ctx.lineWidth = 0.85;
    this.strokeRotated(frame.eqdToHor, CELESTIAL_EQUATOR);
    ctx.restore();
  }

  private drawEcliptic(frame: SkyFrame): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = 'rgba(168,156,124,0.3)';
    ctx.lineWidth = 0.85;
    const points: ClippedPoint[] = [];
    for (const eclipticPoint of ECLIPTIC) {
      const eqj = rotate(eclipticPoint, frame.ectToEqj);
      const horizontal = rotate(eqj, frame.eqjToHor);
      const projected = this.projector.projectVector(
        horizontal[0],
        horizontal[1],
        horizontal[2],
      );
      points.push({ x: projected.x, y: projected.y, altitude: projected.altitude });
    }
    for (const line of horizonPolylines(points, -0.2)) this.strokePolyline(line);
    ctx.restore();
  }

  private drawConstellationLines(frame: SkyFrame): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = 'rgba(105,130,168,0.52)';
    ctx.lineWidth = 0.75;
    for (const figure of this.constellations) {
      for (const segment of figure.segments) {
        const points: ClippedPoint[] = [];
        for (const v of segment.points) {
          const horizontal = rotate(v, frame.eqjToHor);
          const projected = this.projector.projectVector(
            horizontal[0],
            horizontal[1],
            horizontal[2],
          );
          points.push({ x: projected.x, y: projected.y, altitude: projected.altitude });
        }
        for (const line of horizonPolylines(points, -0.15)) this.strokePolyline(line);
      }
    }
    ctx.restore();
  }

  private drawDeepSky(frame: SkyFrame): void {
    const ctx = this.ctx;
    this.messierProjected = [];
    ctx.save();
    const margin = 6;
    for (const obj of this.messier) {
      if (obj.mag > 12) continue;
      const v = raDecToVec(obj.ra, obj.dec);
      const horizontal = rotate(v, frame.eqjToHor);
      const point = this.projector.projectVector(
        horizontal[0],
        horizontal[1],
        horizontal[2],
      );
      if (point.altitude < -0.3) continue;
      if (
        point.x < -margin ||
        point.y < -margin ||
        point.x > this.width + margin ||
        point.y > this.height + margin
      ) {
        continue;
      }
      const pixelsPerDegree = this.projector.radius / 90;
      const rawSize = Math.max(0.5, obj.size * pixelsPerDegree);
      const size = clamp(rawSize, 1.5, 12);
      const alpha = clamp(0.3 + (6.5 - obj.mag) * 0.12, 0.15, 0.9);
      const type = obj.type;

      ctx.globalAlpha = alpha;

      if (type === 'G' || type === 'GGroup' || type === 'GPair' || type === 'GTrpl') {
        // Galaxy: ellipse oriented roughly along position angle
        ctx.strokeStyle = 'rgba(180,200,230,0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(point.x, point.y, size, size * 0.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (type === 'OCl' || type === 'Cl+N' || type === '*Ass' || type === '*') {
        // Open cluster or asterism: dashed circle
        ctx.strokeStyle = 'rgba(200,220,245,0.6)';
        ctx.lineWidth = 0.8;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.arc(point.x, point.y, size, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (type === 'GCl') {
        // Globular cluster: filled circle
        ctx.fillStyle = 'rgba(210,225,250,0.3)';
        ctx.beginPath();
        ctx.arc(point.x, point.y, size, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(210,225,250,0.7)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(point.x, point.y, size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (type === 'Neb' || type === 'SNR' || type === 'HII' || type === 'EmN' || type === 'RfN' || type === 'PlNb') {
        // Nebula: diamond shape
        ctx.strokeStyle = 'rgba(160,210,240,0.6)';
        ctx.lineWidth = 0.8;
        const r = size;
        ctx.beginPath();
        ctx.moveTo(point.x, point.y - r);
        ctx.lineTo(point.x + r, point.y);
        ctx.lineTo(point.x, point.y + r);
        ctx.lineTo(point.x - r, point.y);
        ctx.closePath();
        ctx.stroke();
      } else {
        // Unknown/other: small cross
        ctx.strokeStyle = 'rgba(180,200,230,0.5)';
        ctx.lineWidth = 0.7;
        const r = Math.max(2, size * 0.5);
        ctx.beginPath();
        ctx.moveTo(point.x - r, point.y - r);
        ctx.lineTo(point.x + r, point.y + r);
        ctx.moveTo(point.x + r, point.y - r);
        ctx.lineTo(point.x - r, point.y + r);
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
      this.messierProjected.push({ x: point.x, y: point.y, altitude: point.altitude, obj });
    }
    ctx.restore();
  }

  private drawStars(settings: DisplaySettings, flat: Float64Array): void {
    const stars = this.stars;
    if (!stars) return;
    const ctx = this.ctx;
    const limit = settings.limitMag;
    const margin = 6;
    let currentGroup = -1;

    for (let k = 0; k < this.order.length; k++) {
      const index = this.order[k];
      if (stars.mag[index] > limit) continue;
      const x = stars.x[index];
      const y = stars.y[index];
      const z = stars.z[index];
      const hx = flat[0] * x + flat[1] * y + flat[2] * z;
      const hy = flat[3] * x + flat[4] * y + flat[5] * z;
      const hz = flat[6] * x + flat[7] * y + flat[8] * z;
      const point = this.projector.projectVector(hx, hy, hz);
      if (point.altitude < -0.05) continue;
      if (
        point.x < -margin ||
        point.y < -margin ||
        point.x > this.width + margin ||
        point.y > this.height + margin
      ) {
        continue;
      }

      this.starX[index] = point.x;
      this.starY[index] = point.y;
      this.starVisible[index] = 1;
      this.visibleStars[this.visibleCount++] = index;

      const group = this.starGroup[index];
      if (group !== currentGroup) {
        if (currentGroup >= 0) ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = this.groupColors[group];
        currentGroup = group;
      }
      const radius = this.groupRadii[group];
      ctx.moveTo(point.x + radius, point.y);
      ctx.arc(point.x, point.y, radius, 0, TAU);
    }
    if (currentGroup >= 0) ctx.fill();
  }

  private projectBodies(frame: SkyFrame): void {
    for (const body of frame.bodies) {
      if (body.altitude < -0.3) continue;
      const point = this.projector.projectAltAz(body.altitude, body.azimuth);
      if (
        point.x < -20 ||
        point.y < -20 ||
        point.x > this.width + 20 ||
        point.y > this.height + 20
      ) {
        continue;
      }
      const pixelsPerDegree = this.projector.radius / 90;
      const physical = body.angularRadiusDeg * pixelsPerDegree;
      let radius: number;
      if (body.kind === 'sun') radius = Math.max(3.6, physical);
      else if (body.kind === 'moon') radius = Math.max(4.2, physical);
      else radius = clamp(1.5 + (2.5 - body.magnitude) * 0.35, 1.5, 3.4);
      this.bodyScreens.push({ body, x: point.x, y: point.y, radius });
    }
  }

  private drawBodies(frame: SkyFrame): void {
    const ctx = this.ctx;
    const sun = frame.bodies.find((body) => body.id === 'sun');
    for (const item of this.bodyScreens) {
      const { x, y, radius, body } = item;
      if (body.kind === 'moon') {
        this.drawMoon(x, y, radius, body, sun);
      } else if (body.kind === 'sun') {
        ctx.fillStyle = 'rgba(246,237,217,0.07)';
        ctx.beginPath();
        ctx.arc(x, y, radius * 2.6, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#f7eeda';
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(247,238,218,0.4)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(x, y, radius + 1.6, 0, TAU);
        ctx.stroke();
      } else {
        ctx.fillStyle = bodyColor(body.id);
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(215,228,244,0.28)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.arc(x, y, radius + 1.4, 0, TAU);
        ctx.stroke();
      }
    }
  }

  private drawMoon(
    x: number,
    y: number,
    radius: number,
    moon: SkyBody,
    sun: SkyBody | undefined,
  ): void {
    const ctx = this.ctx;
    const fraction = moon.phaseFraction;
    const sunPoint = sun ? this.projector.projectAltAz(sun.altitude, sun.azimuth) : null;

    ctx.save();
    ctx.translate(x, y);
    if (sunPoint) {
      ctx.rotate(Math.atan2(sunPoint.y - y, sunPoint.x - x));
    }

    // Dark limb.
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.fillStyle = '#161b23';
    ctx.fill();
    ctx.strokeStyle = 'rgba(198,214,234,0.22)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    if (fraction > 0.985) {
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, TAU);
      ctx.fillStyle = '#e9eff8';
      ctx.fill();
    } else if (fraction > 0.012) {
      const cos = Math.cos(moon.phaseAngle * DEG);
      ctx.beginPath();
      ctx.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2, false);
      ctx.ellipse(
        0,
        0,
        Math.abs(cos) * radius,
        radius,
        0,
        Math.PI / 2,
        -Math.PI / 2,
        cos < 0,
      );
      ctx.closePath();
      ctx.fillStyle = '#e4ebf5';
      ctx.fill();
    }
    ctx.restore();
  }

  private drawHorizon(): void {
    const ctx = this.ctx;
    const { centerX, centerY, radius } = this.projector;
    ctx.save();
    ctx.strokeStyle = 'rgba(126,152,186,0.34)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(126,152,186,0.22)';
    ctx.lineWidth = 0.8;
    for (let azimuth = 0; azimuth < 360; azimuth += 10) {
      const major = azimuth % 30 === 0;
      const outer = this.projector.projectAltAz(0, azimuth);
      const inner = this.projector.projectAltAz(major ? 2.4 : 1.2, azimuth);
      ctx.beginPath();
      ctx.moveTo(outer.x, outer.y);
      ctx.lineTo(inner.x, inner.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawCardinals(): void {
    const ctx = this.ctx;
    const { centerX, centerY } = this.projector;
    ctx.save();
    ctx.font = `500 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(160,180,203,0.9)';
    const cardinals: Array<[number, string]> = [
      [0, 'N'],
      [90, 'E'],
      [180, 'S'],
      [270, 'W'],
    ];
    for (const [azimuth, label] of cardinals) {
      const point = this.projector.projectAltAz(0, azimuth);
      const dx = point.x - centerX;
      const dy = point.y - centerY;
      const length = Math.hypot(dx, dy) || 1;
      const x = point.x + (dx / length) * 14;
      const y = point.y + (dy / length) * 14;
      if (x < -10 || y < -10 || x > this.width + 10 || y > this.height + 10) continue;
      ctx.fillText(label, x, y);
    }
    ctx.restore();
  }

  private drawConstellationNames(frame: SkyFrame): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `500 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    setLetterSpacing(ctx, '1.1px');
    ctx.strokeStyle = BG;
    ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(122,145,177,0.9)';
    for (const label of this.constellationLabels) {
      const horizontal = rotate(label.vec, frame.eqjToHor);
      const point = this.projector.projectVector(
        horizontal[0],
        horizontal[1],
        horizontal[2],
      );
      if (point.altitude < 2) continue;
      if (point.x < 0 || point.y < 0 || point.x > this.width || point.y > this.height) {
        continue;
      }
      const width = ctx.measureText(label.name).width;
      const rect = {
        x1: point.x - width / 2 - 3,
        y1: point.y - 8,
        x2: point.x + width / 2 + 3,
        y2: point.y + 8,
      };
      if (!this.placeLabel(rect)) continue;
      ctx.strokeText(label.name, point.x, point.y);
      ctx.fillText(label.name, point.x, point.y);
    }
    setLetterSpacing(ctx, '0px');
    ctx.restore();
  }

  private drawBodyLabels(lang: Lang): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `400 11px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = BG;
    ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(203,217,234,0.95)';
    for (const item of this.bodyScreens) {
      const name = t(lang, bodyKey(item.body.id));
      const width = ctx.measureText(name).width;
      const gap = item.radius + 6;
      const candidates: Array<{ x: number; y: number; align: CanvasTextAlign; rect: Rect }> = [
        { x: item.x + gap, y: item.y, align: 'left', rect: { x1: item.x + gap, y1: item.y - 7, x2: item.x + gap + width, y2: item.y + 7 } },
        { x: item.x - gap, y: item.y, align: 'right', rect: { x1: item.x - gap - width, y1: item.y - 7, x2: item.x - gap, y2: item.y + 7 } },
        { x: item.x, y: item.y + gap + 8, align: 'center', rect: { x1: item.x - width / 2, y1: item.y + gap + 1, x2: item.x + width / 2, y2: item.y + gap + 15 } },
      ];
      for (const candidate of candidates) {
        if (!this.placeLabel(candidate.rect)) continue;
        ctx.textAlign = candidate.align;
        ctx.strokeText(name, candidate.x, candidate.y);
        ctx.fillText(name, candidate.x, candidate.y);
        break;
      }
    }
    ctx.restore();
  }

  private drawStarNames(): void {
    const stars = this.stars;
    if (!stars) return;
    const ctx = this.ctx;
    const limit = this.starLabelLimit(this.projector.view.zoom);
    ctx.save();
    ctx.font = `400 10.5px ${FONT}`;
    ctx.textBaseline = 'bottom';
    ctx.strokeStyle = BG;
    ctx.lineWidth = 2.6;
    ctx.fillStyle = 'rgba(176,194,217,0.92)';
    for (const candidate of this.labelCandidates) {
      if (candidate.magnitude > limit) break;
      const index = candidate.index;
      if (!this.starVisible[index]) continue;
      const point = { x: this.starX[index], y: this.starY[index] };
      const radius = this.starRadii[index];
      const width = ctx.measureText(candidate.name).width;
      const right = {
        x1: point.x + radius + 4,
        y1: point.y - 13,
        x2: point.x + radius + 4 + width,
        y2: point.y - 1,
      };
      const left = {
        x1: point.x - radius - 4 - width,
        y1: point.y - 13,
        x2: point.x - radius - 4,
        y2: point.y - 1,
      };
      if (this.placeLabel(right)) {
        ctx.textAlign = 'left';
        ctx.strokeText(candidate.name, right.x1, point.y - 3);
        ctx.fillText(candidate.name, right.x1, point.y - 3);
      } else if (this.placeLabel(left)) {
        ctx.textAlign = 'right';
        ctx.strokeText(candidate.name, left.x2, point.y - 3);
        ctx.fillText(candidate.name, left.x2, point.y - 3);
      }
    }
    ctx.restore();
  }

  private drawSelection(selection: Selection): void {
    if (!selection) return;
    let screen: { x: number; y: number } | null = null;
    let radius = 5;
    if (selection.kind === 'body') {
      const body = this.bodyScreens.find((item) => item.body.id === selection.id);
      if (body) {
        screen = { x: body.x, y: body.y };
        radius = body.radius;
      }
    } else if (selection.kind === 'dso') {
      const item = this.messierProjected[selection.index];
      if (item) {
        screen = { x: item.x, y: item.y };
        radius = 5;
      }
    } else {
      if (this.starVisible[selection.index]) {
        screen = { x: this.starX[selection.index], y: this.starY[selection.index] };
        radius = this.starRadii[selection.index];
      }
    }
    if (!screen) return;
    this.selectionScreen = screen;
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = 'rgba(222,234,250,0.8)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, Math.max(6, radius + 4.5), 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  private strokeRotated(rotation: number[][], points: Vec3[]): void {
    const clipped: ClippedPoint[] = [];
    for (const v of points) {
      const horizontal = rotate(v, rotation);
      const p = this.projector.projectVector(horizontal[0], horizontal[1], horizontal[2]);
      clipped.push({ x: p.x, y: p.y, altitude: p.altitude });
    }
    for (const line of horizonPolylines(clipped, -0.2)) this.strokePolyline(line);
  }

  private starLabelLimit(zoom: number): number {
    if (zoom < 1.6) return 2.7;
    if (zoom < 3) return 3.9;
    if (zoom < 6) return 5.1;
    return 7.5;
  }

  private placeLabel(rect: Rect): boolean {
    if (
      rect.x1 < 2 ||
      rect.y1 < 2 ||
      rect.x2 > this.width - 2 ||
      rect.y2 > this.height - 2
    ) {
      return false;
    }
    for (const other of this.labelRects) {
      if (
        rect.x1 < other.x2 &&
        rect.x2 > other.x1 &&
        rect.y1 < other.y2 &&
        rect.y2 > other.y1
      ) {
        return false;
      }
    }
    this.labelRects.push(rect);
    return true;
  }
}

interface Rect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function rotate(v: Vec3, rot: number[][]): Vec3 {
  const [x, y, z] = v;
  return [
    rot[0][0] * x + rot[1][0] * y + rot[2][0] * z,
    rot[0][1] * x + rot[1][1] * y + rot[2][1] * z,
    rot[0][2] * x + rot[1][2] * y + rot[2][2] * z,
  ];
}

function setLetterSpacing(ctx: CanvasRenderingContext2D, value: string): void {
  const withSpacing = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in ctx) withSpacing.letterSpacing = value;
}
