/**
 * The button of the throw. A short press throws at once; held, it gathers strength, and the die
 * leaves when it is released. It only gives a strength from 0 to 1: never the number.
 */
/** Shorter than this, it is a simple press. */
const SHORT_MS = 200;
/** Held this long, the strength is full. */
const FULL_MS = 1_300;
/** Nobody shakes the die for ever: it leaves by itself. */
const LONGEST_MS = 4_000;
/** The strength of a simple press, and the least of all. */
export const QUICK = 0.2;

export const powerAfter = (ms: number) =>
  QUICK + (1 - QUICK) * Math.max(0, Math.min(1, (ms - SHORT_MS) / FULL_MS));

export function holdToThrow(
  button: HTMLButtonElement,
  {
    ready,
    onHold,
    onThrow,
    onCancel,
  }: {
    /** One throw at a time. */
    ready: () => boolean;
    /** It is held. `power` can be read at any time. */
    onHold: (power: () => number) => void;
    onThrow: (power: number) => void;
    /** Another window, a call, the finger taken by the system: nothing is thrown. */
    onCancel: () => void;
  },
): () => void {
  let since: number | null = null;
  let frame = 0;
  let pressed = -Infinity;
  /** The time of the press itself: a slow device does not add strength. */
  let down = 0;
  const power = () => (since === null ? 0 : powerAfter(performance.now() - since));

  const gauge = () => {
    if (since === null) return;
    button.style.setProperty("--force", power().toFixed(3));
    if (performance.now() - since > LONGEST_MS) return release();
    frame = requestAnimationFrame(gauge);
  };
  const end = () => {
    cancelAnimationFrame(frame);
    since = null;
    button.style.setProperty("--force", "0");
  };
  const hold = (event: Event) => {
    if (since !== null || button.disabled || !ready()) return;
    down = event.timeStamp;
    since = performance.now();
    onHold(power);
    gauge();
  };
  const release = (event?: Event) => {
    // Also after a cancelled press: the click that follows throws nothing.
    pressed = performance.now();
    if (since === null) return;
    const force = event ? powerAfter(event.timeStamp - down) : power();
    end();
    onThrow(force);
  };
  const cancel = () => {
    if (since === null) return;
    end();
    onCancel();
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.button === 0 && event.isPrimary) hold(event);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    if (!event.repeat) hold(event);
  };
  const onKeyUp = (event: KeyboardEvent) => {
    if (event.key === " " || event.key === "Enter") release(event);
  };
  // A screen reader only sends a click.
  const onClick = () => {
    if (since === null && performance.now() - pressed > 400 && !button.disabled && ready()) {
      onHold(() => QUICK);
      onThrow(QUICK);
    }
  };
  const onMenu = (event: Event) => event.preventDefault();
  const onHidden = () => document.hidden && cancel();

  button.addEventListener("pointerdown", onPointerDown);
  button.addEventListener("keydown", onKeyDown);
  button.addEventListener("click", onClick);
  button.addEventListener("contextmenu", onMenu);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", cancel);
  window.addEventListener("blur", cancel);
  document.addEventListener("visibilitychange", onHidden);
  return () => {
    cancel();
    button.removeEventListener("pointerdown", onPointerDown);
    button.removeEventListener("keydown", onKeyDown);
    button.removeEventListener("click", onClick);
    button.removeEventListener("contextmenu", onMenu);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("pointerup", release);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("blur", cancel);
    document.removeEventListener("visibilitychange", onHidden);
  };
}
