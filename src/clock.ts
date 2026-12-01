/**
 * Simulation clock.
 *
 * Internally everything is a UTC instant in milliseconds. "Live" means the
 * instant is read straight from the wall clock; otherwise the instant advances
 * from an anchor at a chosen rate. A rate of zero freezes the sky.
 */
export type NowReader = () => number;
export type PerfReader = () => number;

export class Clock {
  private live = true;
  private rate = 1;
  private anchorMs: number;
  private anchorPerf: number;

  constructor(
    private readonly readNow: NowReader = () => Date.now(),
    private readonly readPerf: PerfReader = () =>
      typeof performance === 'undefined' ? 0 : performance.now(),
  ) {
    this.anchorMs = readNow();
    this.anchorPerf = readPerf();
  }

  timeMs(): number {
    if (this.live) return this.readNow();
    return this.anchorMs + (this.readPerf() - this.anchorPerf) * this.rate;
  }

  isLive(): boolean {
    return this.live;
  }

  getRate(): number {
    return this.rate;
  }

  isRunning(): boolean {
    return this.live || this.rate !== 0;
  }

  setLive(live: boolean): void {
    if (live) {
      this.live = true;
      this.rate = 1;
      return;
    }
    const ms = this.timeMs();
    this.live = false;
    this.anchor(ms);
  }

  setTime(ms: number): void {
    this.live = false;
    this.anchor(ms);
  }

  setRate(rate: number): void {
    const ms = this.timeMs();
    this.live = false;
    this.rate = rate;
    this.anchor(ms);
  }

  private anchor(ms: number): void {
    this.anchorMs = ms;
    this.anchorPerf = this.readPerf();
  }
}
