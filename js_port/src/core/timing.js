// Fixed simulation tick from a monotonic clock (milliseconds, performance.now()).
//
// The original's multimedia timer posted one WM_UPDATE per Timer interval (config.def, default
// 50 ms) while none was pending, so a late machine dropped ticks rather than catching up; the SDL3
// port keeps that schedule (common/presentation/timing.h: PortNextTick). Presentation runs between
// ticks and never advances game time.

export class TickClock {
    constructor(intervalMs = 50) {
        this.interval = intervalMs;
        this.next = 0;
        this.lastTick = 0;
        this.started = false;
    }

    reset(now) {
        this.next = now + this.interval;
        this.lastTick = now;
        this.started = true;
    }

    /** True when a tick is due at `now`; then schedules the next one (missed ticks are dropped). */
    due(now) {
        if (!this.started) this.reset(now);
        if (now < this.next) return false;
        this.next += this.interval;
        if (this.next <= now) this.next = now + this.interval;
        this.lastTick = now;
        return true;
    }

    /** Time since the latest tick, in ticks, clamped to 1 (interpolation alpha). */
    alpha(now) {
        const a = (now - this.lastTick) / this.interval;
        return a < 1 ? a : 1;
    }

    /** Milliseconds until the next tick. */
    wait(now) { return Math.max(0, this.next - now); }
}
