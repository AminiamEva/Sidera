import type { Selection, ViewState } from './types';

export interface InteractionHost {
  getView(): ViewState;
  applyView(view: ViewState): void;
  viewport(): { width: number; height: number };
  zoomAt(x: number, y: number, factor: number, rotationDelta?: number): void;
  panBy(dx: number, dy: number): void;
  rotateBy(delta: number): void;
  pick(x: number, y: number, tolerance: number): Selection;
  select(selection: Selection): void;
  resetView(): void;
  dismiss(): void;
}

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  view: ViewState;
  rotate: boolean;
  moved: boolean;
}

interface PinchState {
  distance: number;
  angle: number;
  midX: number;
  midY: number;
}

const CLICK_SLOP = 4;
const KEY_PAN = 44;

/**
 * Pointer, wheel and keyboard input for the chart.
 *
 * One pointer pans; two pointers pinch to zoom and twist to rotate; the wheel
 * zooms around the cursor. A click (rather than a drag) selects the nearest
 * object. Nothing is stored here: every gesture ends up in the host's view.
 */
export class Interactions {
  private readonly host: InteractionHost;
  private readonly canvas: HTMLCanvasElement;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private readonly onPointerDown: (event: PointerEvent) => void;
  private readonly onPointerMove: (event: PointerEvent) => void;
  private readonly onPointerUp: (event: PointerEvent) => void;
  private readonly onWheel: (event: WheelEvent) => void;
  private readonly onDoubleClick: () => void;
  private readonly onContextMenu: (event: Event) => void;
  private readonly onKeyDown: (event: KeyboardEvent) => void;

  private drag: DragState | null = null;
  private pinch: PinchState | null = null;

  constructor(canvas: HTMLCanvasElement, host: InteractionHost) {
    this.canvas = canvas;
    this.host = host;

    this.onPointerDown = (event) => this.pointerDown(event);
    this.onPointerMove = (event) => this.pointerMove(event);
    this.onPointerUp = (event) => this.pointerUp(event);
    this.onWheel = (event) => this.wheel(event);
    this.onDoubleClick = () => this.host.resetView();
    this.onContextMenu = (event) => event.preventDefault();
    this.onKeyDown = (event) => this.keyDown(event);

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('dblclick', this.onDoubleClick);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
  }

  destroy(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('dblclick', this.onDoubleClick);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
  }

  private local(event: PointerEvent | WheelEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private pointerDown(event: PointerEvent): void {
    this.host.dismiss();
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const point = this.local(event);
    this.pointers.set(event.pointerId, point);
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      /* synthetic pointer events have no active pointer to capture */
    }

    if (this.pointers.size === 1) {
      this.drag = {
        pointerId: event.pointerId,
        startX: point.x,
        startY: point.y,
        view: this.host.getView(),
        rotate: event.shiftKey,
        moved: false,
      };
      this.canvas.classList.add('dragging');
    } else if (this.pointers.size === 2) {
      this.beginPinch();
    }
  }

  private pointerMove(event: PointerEvent): void {
    if (!this.pointers.has(event.pointerId)) return;
    const point = this.local(event);
    this.pointers.set(event.pointerId, point);

    if (this.pointers.size >= 2) {
      this.updatePinch();
      return;
    }
    if (!this.drag || this.drag.pointerId !== event.pointerId) return;

    const dx = point.x - this.drag.startX;
    const dy = point.y - this.drag.startY;
    if (Math.hypot(dx, dy) > CLICK_SLOP) this.drag.moved = true;

    if (this.drag.rotate || event.shiftKey) {
      this.host.applyView({
        ...this.drag.view,
        rotation: this.drag.view.rotation + dx * 0.006,
      });
    } else {
      this.host.applyView({
        ...this.drag.view,
        panX: this.drag.view.panX + dx,
        panY: this.drag.view.panY + dy,
      });
    }
    event.preventDefault();
  }

  private pointerUp(event: PointerEvent): void {
    const had = this.pointers.delete(event.pointerId);
    try {
      if (this.canvas.hasPointerCapture(event.pointerId)) {
        this.canvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      /* ignore synthetic pointers */
    }

    if (this.pointers.size === 0) {
      this.canvas.classList.remove('dragging');
      const drag = this.drag;
      this.drag = null;
      this.pinch = null;
      if (had && drag && !drag.moved && !event.shiftKey && event.type === 'pointerup') {
        const point = this.local(event);
        const tolerance = event.pointerType === 'touch' ? 22 : 13;
        this.host.select(this.host.pick(point.x, point.y, tolerance));
      }
      return;
    }

    if (this.pointers.size === 1) {
      const [id] = this.pointers.keys();
      const remaining = this.pointers.get(id);
      this.pinch = null;
      if (remaining) {
        this.drag = {
          pointerId: id,
          startX: remaining.x,
          startY: remaining.y,
          view: this.host.getView(),
          rotate: false,
          moved: false,
        };
      }
    }
  }

  private beginPinch(): void {
    const [a, b] = [...this.pointers.values()];
    this.pinch = {
      distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
      angle: Math.atan2(b.y - a.y, b.x - a.x),
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
    };
    this.drag = null;
  }

  private updatePinch(): void {
    const [a, b] = [...this.pointers.values()];
    if (!a || !b) return;
    const distance = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;
    if (!this.pinch) {
      this.pinch = { distance, angle, midX, midY };
      return;
    }
    const factor = distance / this.pinch.distance;
    let rotation = angle - this.pinch.angle;
    while (rotation > Math.PI) rotation -= Math.PI * 2;
    while (rotation < -Math.PI) rotation += Math.PI * 2;

    if (Math.abs(midX - this.pinch.midX) > 0.5 || Math.abs(midY - this.pinch.midY) > 0.5) {
      this.host.panBy(midX - this.pinch.midX, midY - this.pinch.midY);
    }
    if (Math.abs(factor - 1) > 0.002 || Math.abs(rotation) > 0.002) {
      this.host.zoomAt(midX, midY, factor, rotation);
    }
    this.pinch = { distance, angle, midX, midY };
  }

  private wheel(event: WheelEvent): void {
    event.preventDefault();
    const point = this.local(event);
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    const factor = Math.exp(-event.deltaY * unit * 0.0016);
    this.host.zoomAt(point.x, point.y, factor);
  }

  private keyDown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLTextAreaElement)
    ) {
      return;
    }

    const { width, height } = this.host.viewport();
    const centerX = width / 2;
    const centerY = height / 2;
    let handled = true;
    switch (event.key) {
      case '+':
      case '=':
        this.host.zoomAt(centerX, centerY, 1.3);
        break;
      case '-':
      case '_':
        this.host.zoomAt(centerX, centerY, 1 / 1.3);
        break;
      case 'ArrowLeft':
        this.host.panBy(KEY_PAN, 0);
        break;
      case 'ArrowRight':
        this.host.panBy(-KEY_PAN, 0);
        break;
      case 'ArrowUp':
        this.host.panBy(0, KEY_PAN);
        break;
      case 'ArrowDown':
        this.host.panBy(0, -KEY_PAN);
        break;
      case '[':
        this.host.rotateBy(-Math.PI / 36);
        break;
      case ']':
        this.host.rotateBy(Math.PI / 36);
        break;
      case '0':
      case 'r':
      case 'R':
        this.host.resetView();
        break;
      case 'Escape':
        this.host.dismiss();
        this.host.select(null);
        break;
      default:
        handled = false;
    }
    if (handled) event.preventDefault();
  }
}
