import { isMuted, subscribeMuted } from "@/lib/sounds";

/**
 * The sounds of the games, made by the browser: no file, nothing copied. Their
 * notes come from one small scale of five sounds. They follow the one mute of
 * the site. Tetris keeps its own file.
 */

const SCALE = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
const LOUD = 1.5;

export type Play = (out: AudioNode, at: number) => void;

let context: AudioContext | null = null;
let output: GainNode | null = null;
let noise: AudioBuffer | null = null;
/** The last touch, in milliseconds. */
let touched = -Infinity;

function connect(audio: AudioContext): GainNode {
  const gain = audio.createGain();
  const limit = audio.createDynamicsCompressor();
  gain.gain.value = LOUD;
  limit.threshold.value = -10;
  limit.ratio.value = 12;
  limit.attack.value = 0.002;
  limit.release.value = 0.12;
  gain.connect(limit);
  limit.connect(audio.destination);
  return gain;
}

function breath(audio: BaseAudioContext): AudioBuffer {
  if (noise?.sampleRate === audio.sampleRate) return noise;
  noise = audio.createBuffer(1, audio.sampleRate * 0.6, audio.sampleRate);
  const data = noise.getChannelData(0);
  let seed = 11;
  for (let i = 0; i < data.length; i += 1) {
    seed = (seed * 16807) % 2147483647;
    data[i] = seed / 1073741823.5 - 1;
  }
  return noise;
}

/** A note that dies away. `to`: the frequency it slides to. */
function note(
  out: AudioNode,
  at: number,
  frequency: number,
  volume: number,
  length: number,
  { shape = "sine", to }: { shape?: OscillatorType; to?: number } = {},
) {
  const oscillator = out.context.createOscillator();
  const gain = out.context.createGain();
  oscillator.type = shape;
  oscillator.frequency.setValueAtTime(frequency, at);
  if (to) oscillator.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  oscillator.connect(gain).connect(out);
  oscillator.start(at);
  oscillator.stop(at + length + 0.02);
}

function rub(
  out: AudioNode,
  at: number,
  [from, to]: readonly [number, number],
  volume: number,
  length: number,
  sharpness = 1.2,
) {
  const source = out.context.createBufferSource();
  const filter = out.context.createBiquadFilter();
  const gain = out.context.createGain();
  source.buffer = breath(out.context);
  filter.type = "bandpass";
  filter.Q.value = sharpness;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(gain).connect(out);
  source.start(at, (at * 7.3) % 0.3, length + 0.02);
}

/** A plucked blade: the notes of the games. */
function blade(out: AudioNode, at: number, frequency: number, volume: number, length = 0.55) {
  note(out, at, frequency, volume, length);
  note(out, at, frequency * 2.01, volume * 0.28, length * 0.5);
  note(out, at, frequency * 5.4, volume * 0.1, 0.05);
}

/** Notes of the scale one after the other; the last one lasts longer. */
const tune = (
  out: AudioNode,
  at: number,
  steps: readonly number[],
  gap: number,
  volume: number,
  length: number,
) =>
  steps.forEach((step, k) =>
    blade(out, at + k * gap, SCALE[step], volume, k === steps.length - 1 ? length * 1.5 : length),
  );

/** The small speaker of an old console. */
const beep = (out: AudioNode, at: number, step: number, volume: number, length: number) =>
  note(out, at, SCALE[step], volume, length, { shape: "square" });

/** `under`: how many pebbles are already in the pit. */
function stone(out: AudioNode, at: number, under: number, strength = 1, chance = 0.5) {
  const pitch = 0.9 + chance * 0.22;
  if (under) {
    note(out, at, 1850 * pitch, 0.16 * strength, 0.032);
    note(out, at, 2930 * pitch, 0.09 * strength, 0.02);
    rub(out, at, [3600, 2600], 0.22 * strength, 0.018);
    note(out, at, 330 * pitch, 0.1 * strength, 0.05);
  } else {
    note(out, at, 268 * pitch, 0.34 * strength, 0.095);
    note(out, at, 705 * pitch, 0.2 * strength, 0.045);
    rub(out, at, [1500, 900], 0.3 * strength, 0.022);
  }
}

/** Full wood on wood, with felt under it. `weight`: 0 for a pawn, 1 for the king. */
function wood(out: AudioNode, at: number, weight: number) {
  const pitch = 250 - 95 * weight;
  note(out, at, pitch, 0.56 + 0.14 * weight, 0.09 + 0.05 * weight, { to: pitch * 0.72 });
  note(out, at, pitch * 2.9, 0.2, 0.035);
  rub(out, at, [1300, 700], 0.42, 0.026);
  rub(out, at + 0.012, [420, 240], 0.2, 0.06, 0.7);
}

/** A flat draughtsman: clearer than a chess piece. */
function token(out: AudioNode, at: number, strength = 1) {
  note(out, at, 385, 0.42 * strength, 0.07, { to: 300 });
  note(out, at, 1090, 0.17 * strength, 0.03);
  rub(out, at, [2100, 1200], 0.32 * strength, 0.02);
}

/** Iron on iron: three notes that do not agree. `strength` 1 for the whole gate. */
function iron(out: AudioNode, at: number, strength: number, pitch = 1) {
  note(out, at, 1180 * pitch, 0.15 * strength, 0.16);
  note(out, at, 1873 * pitch, 0.1 * strength, 0.11);
  note(out, at, 3110 * pitch, 0.06 * strength, 0.06);
  rub(out, at, [4200, 2600], 0.2 * strength, 0.03);
}

export const SOUNDS = {
  /* --- Ikibuguzo --- */
  pebble:
    (under: number, chance: number): Play =>
    (out, at) =>
      stone(out, at, under, 1, chance),
  choose: ((out, at) => stone(out, at, 1, 0.6)) as Play,
  take:
    (count: number): Play =>
    (out, at) => {
      for (let i = 0; i < Math.min(5, count); i += 1) {
        stone(out, at + i * 0.024, 1, 0.55, (i * 0.37) % 1);
      }
    },
  relay:
    (rank: number): Play =>
    (out, at) =>
      blade(out, at, SCALE[Math.min(SCALE.length, rank) - 1], 0.16, 0.42),
  capture:
    (count: number): Play =>
    (out, at) => {
      note(out, at, 98, 0.42, 0.2);
      rub(out, at, [700, 2600], 0.2, 0.2);
      for (let i = 0; i < Math.min(9, count); i += 1) {
        stone(out, at + 0.03 + i * 0.026, 1, 0.6, (i * 0.61) % 1);
      }
      const height = Math.min(4, Math.floor(count / 4));
      blade(out, at + 0.06, SCALE[height + 2], 0.2);
      blade(out, at + 0.15, SCALE[height + 4], 0.2, 0.7);
    },
  lid: ((out, at) => {
    rub(out, at, [380, 1500], 0.34, 0.5, 0.8);
    note(out, at + 0.46, 118, 0.4, 0.2);
    rub(out, at + 0.46, [900, 300], 0.24, 0.07);
  }) as Play,
  round: ((out, at) =>
    [2, 4, 5].forEach((step, k) => blade(out, at + k * 0.13, SCALE[step], 0.24, 0.7))) as Play,

  /* --- Every game --- */
  put: ((out, at) => {
    note(out, at, 190, 0.3, 0.13);
    rub(out, at, [900, 400], 0.16, 0.05);
  }) as Play,
  refuse: ((out, at) => {
    note(out, at, 150, 0.3, 0.12, { shape: "triangle" });
    note(out, at + 0.09, 122, 0.3, 0.16, { shape: "triangle" });
  }) as Play,
  tick: ((out, at) => note(out, at, 1250, 0.13, 0.04)) as Play,
  match: ((out, at) => {
    const times = [0, 0.13, 0.26, 0.39, 0.6, 0.73, 0.88];
    [0, 2, 3, 5, 4, 5, 7].forEach((step, k) =>
      blade(out, at + times[k], SCALE[step], 0.26, k === 6 ? 1.4 : 0.6),
    );
    blade(out, at + 0.88, SCALE[2], 0.2, 1.4);
  }) as Play,
  lost: ((out, at) =>
    [4, 2, 0].forEach((step, k) =>
      blade(out, at + k * 0.2, SCALE[step] / 2, 0.24, 0.8),
    )) as Play,
  draw: ((out, at) =>
    [0, 1].forEach((k) => blade(out, at + k * 0.24, SCALE[2], 0.2, 0.8))) as Play,
  /** A piece is picked up: almost nothing. */
  lift: ((out, at) => {
    rub(out, at, [1500, 2600], 0.09, 0.05);
    note(out, at, 520, 0.05, 0.035);
  }) as Play,
  /** A king, a promotion. */
  crown: ((out, at) => tune(out, at, [2, 4, 5, 7], 0.085, 0.2, 0.55)) as Play,

  /* --- Chess --- */
  piece:
    (weight: number): Play =>
    (out, at) =>
      wood(out, at, weight),
  pieceTaken:
    (weight: number): Play =>
    (out, at) => {
      note(out, at, 1050, 0.13, 0.03);
      rub(out, at, [2600, 1500], 0.24, 0.03);
      wood(out, at + 0.035, weight);
      blade(out, at + 0.09, SCALE[2], 0.13, 0.4);
      blade(out, at + 0.17, SCALE[4], 0.13, 0.5);
    },
  check: ((out, at) => {
    blade(out, at, SCALE[5], 0.24, 0.35);
    blade(out, at + 0.13, SCALE[3], 0.24, 0.6);
    note(out, at, 98, 0.3, 0.25);
  }) as Play,
  /** The king falls on the wood. */
  mate: ((out, at) => {
    note(out, at + 0.44, 105, 0.5, 0.26);
    rub(out, at + 0.44, [900, 260], 0.34, 0.09);
    note(out, at + 0.56, 130, 0.24, 0.14);
  }) as Play,

  /* --- Draughts --- */
  token:
    (strength = 1): Play =>
    (out, at) =>
      token(out, at, strength),
  /** One click for each piece, at the pace of the sparks, then two notes. */
  tokensTaken:
    (count: number): Play =>
    (out, at) => {
      const clicks = Math.min(6, count);
      for (let i = 0; i < clicks; i += 1) {
        token(out, at + i * 0.11);
        note(out, at + i * 0.11 + 0.028, 1480, 0.12, 0.03);
      }
      const end = at + (clicks - 1) * 0.11 + 0.07;
      const height = Math.min(4, clicks);
      blade(out, end, SCALE[height], 0.15, 0.4);
      blade(out, end + 0.09, SCALE[height + 2], 0.16, 0.6);
    },

  /* --- Ludo --- */
  /** The die hits the board, or its wooden border. `force`: up to 1. */
  diceHits:
    (force: number, border: boolean): Play =>
    (out, at) => {
      const pitch = (border ? 0.62 : 1) * (0.9 + 0.3 * Math.random());
      const volume = 0.3 + 0.9 * force;
      note(out, at, 760 * pitch, 0.15 * volume, 0.03);
      note(out, at, 1930 * pitch, 0.07 * volume, 0.016);
      rub(out, at, [2700 * pitch, 1500], 0.24 * volume, 0.018);
      if (force > 0.45) note(out, at, border ? 190 : 260, 0.3 * force, 0.07, { to: 150 });
    },
  /** In the closed hand: duller, and louder as it is shaken harder. */
  diceShakes:
    (force: number): Play =>
    (out, at) => {
      const pitch = 0.8 + 0.35 * Math.random();
      note(out, at, 520 * pitch, 0.07 + 0.1 * force, 0.026);
      rub(out, at, [1700 * pitch, 900], 0.08 + 0.16 * force, 0.022);
    },
  diceStops: ((out, at) => {
    note(out, at, 310, 0.4, 0.09, { to: 235 });
    note(out, at, 940, 0.17, 0.035);
    rub(out, at, [1700, 800], 0.3, 0.03);
  }) as Play,
  /** It comes back at every cell: short and soft, one step in two a little lower. */
  step:
    (low: boolean): Play =>
    (out, at) => {
      const pitch = low ? 470 : 530;
      note(out, at, pitch, 0.42, 0.055, { to: pitch * 0.8 });
      note(out, at, pitch * 2.6, 0.08, 0.022);
      rub(out, at, [1700, 1100], 0.13, 0.016);
    },
  /** A pawn is taken: the knock, then it slides to its base, 0.62 s like the trail. */
  sentBack: ((out, at) => {
    note(out, at, 205, 0.5, 0.12, { to: 140 });
    rub(out, at, [1500, 700], 0.38, 0.035);
    note(out, at + 0.07, 760, 0.17, 0.46, { to: 250 });
    note(out, at + 0.56, 290, 0.34, 0.09, { to: 220 });
    rub(out, at + 0.56, [1200, 600], 0.2, 0.03);
  }) as Play,
  /**
   * A pawn goes to a cell: the knock, the gate that rises click by click, then it falls
   * back and one bar comes loose. `lands`: when the first one is inside, in seconds.
   */
  jailed:
    (count: number, lands: number, each: number): Play =>
    (out, at) => {
      note(out, at, 205, 0.5, 0.12, { to: 140 });
      rub(out, at, [1500, 700], 0.38, 0.035);
      rub(out, at + 0.14, [500, 1900], 0.12, 0.4);
      for (let i = 0; i < 5; i += 1) iron(out, at + lands - 0.28 + i * 0.032, 0.28, 1.1 + i * 0.05);
      for (let i = 0; i < count; i += 1) {
        note(out, at + lands + i * each, 290, 0.34, 0.09, { to: 220 });
      }
      const falls = at + lands + (count - 1) * each + 0.1;
      note(out, falls, 128, 0.5, 0.2, { to: 88 });
      iron(out, falls, 1.15, 0.72);
      iron(out, falls + 0.05, 0.6, 0.86);
      // The loose bar knocks against the stone, less and less.
      [0.15, 0.25, 0.33, 0.39, 0.44].forEach((time, k) =>
        iron(out, falls + time, 0.55 - k * 0.1, 1.02 + (k % 2) * 0.09),
      );
    },
  /** The gate rises, a pawn leaves, the gate falls back. */
  freed: ((out, at) => {
    for (let i = 0; i < 4; i += 1) iron(out, at + i * 0.032, 0.26, 1.1 + i * 0.06);
    note(out, at + 0.14, 330, 0.2, 0.16, { to: 780 });
    blade(out, at + 0.24, SCALE[4], 0.16, 0.4);
    iron(out, at + 0.38, 0.6, 0.8);
    note(out, at + 0.66, 290, 0.3, 0.09, { to: 220 });
  }) as Play,
  six: ((out, at) => {
    blade(out, at, SCALE[4], 0.18, 0.35);
    blade(out, at + 0.09, SCALE[7], 0.2, 0.6);
  }) as Play,
  leaves: ((out, at) => {
    note(out, at, 330, 0.2, 0.16, { to: 780 });
    blade(out, at + 0.1, SCALE[4], 0.16, 0.4);
  }) as Play,
  safe: ((out, at) => {
    blade(out, at, SCALE[2], 0.12, 0.45);
    blade(out, at + 0.07, SCALE[5], 0.1, 0.6);
  }) as Play,
  /** `rank`: how many pawns are home, this one included. */
  home:
    (rank: number): Play =>
    (out, at) =>
      tune(out, at, [rank - 1, rank + 1, rank + 3], 0.1, 0.2, 0.6),
  nothing: ((out, at) => note(out, at, 196, 0.2, 0.2, { shape: "triangle", to: 165 })) as Play,

  /* --- Ping-pong: four noises the ear tells apart. `near`: on the side of the reader --- */
  paddle:
    (hard: boolean, near: boolean): Play =>
    (out, at) => {
      const volume = (near ? 1 : 0.62) * (hard ? 1.25 : 1.6);
      if (hard) {
        note(out, at, 430, 0.4 * volume, 0.08, { to: 210 });
        note(out, at, 1180, 0.2 * volume, 0.03);
        rub(out, at, [2200, 900], 0.42 * volume, 0.045);
        note(out, at, 110, 0.34 * volume, 0.12);
      } else {
        note(out, at, 690, 0.3 * volume, 0.05, { to: 540 });
        note(out, at, 1720, 0.12 * volume, 0.02);
        rub(out, at, [2000, 1300], 0.2 * volume, 0.02);
      }
    },
  table:
    (near: boolean, strength = 1): Play =>
    (out, at) => {
      const volume = (near ? 1 : 0.6) * strength * 1.7;
      note(out, at, 1240, 0.17 * volume, 0.035);
      note(out, at, 2480, 0.07 * volume, 0.018);
      rub(out, at, [3400, 2500], 0.14 * volume, 0.012);
    },
  floor:
    (strength: number): Play =>
    (out, at) => {
      note(out, at, 880, 0.24 * strength, 0.045);
      note(out, at, 1900, 0.08 * strength, 0.02);
    },
  net: ((out, at) => {
    rub(out, at, [1800, 500], 0.6, 0.18, 0.7);
    note(out, at, 240, 0.2, 0.1);
  }) as Play,
  point: ((out, at) => {
    blade(out, at, SCALE[4], 0.2, 0.35);
    blade(out, at + 0.1, SCALE[6], 0.22, 0.6);
  }) as Play,
  pointLost: ((out, at) => {
    blade(out, at, SCALE[2] / 2, 0.22, 0.4);
    blade(out, at + 0.12, SCALE[0] / 2, 0.22, 0.6);
  }) as Play,
  /** 10, 20, 30 hits in a row: `rank` 1, 2, 3… */
  streak:
    (rank: number): Play =>
    (out, at) =>
      blade(out, at, SCALE[Math.min(9, 3 + rank)], 0.09, 0.4),

  /* --- Tetris --- */
  fourLines: ((out, at) => {
    [0, 2, 4, 7].forEach((step, k) =>
      beep(out, at + k * 0.075, step, 0.085, k === 3 ? 0.4 : 0.11),
    );
    note(out, at, 82, 0.36, 0.3);
  }) as Play,
  level: ((out, at) =>
    [2, 4, 7].forEach((step, k) =>
      beep(out, at + k * 0.1, step, 0.07, k === 2 ? 0.32 : 0.12),
    )) as Play,
};

/** Browsers allow sounds only after a first touch, inside the gesture. */
export function wakeSounds() {
  touched = performance.now();
  try {
    if (!context) {
      context = new AudioContext();
      const gain = connect(context);
      output = gain;
      // What is already ringing stops too.
      subscribeMuted(() => {
        gain.gain.value = isMuted() ? 0 : LOUD;
      });
      gain.gain.value = isMuted() ? 0 : LOUD;
    }
    if (context.state === "suspended") void context.resume();
  } catch {
    context = null;
  }
}

/** `delay` in milliseconds: the sound falls when the piece arrives. */
export function playNow(play: Play, delay = 0) {
  if (!context || !output || document.hidden || isMuted()) return;
  const audio = context;
  // The very first touch: the sound wakes up while it is asked for.
  if (audio.state === "suspended" && performance.now() - touched < 250) {
    const asked = performance.now();
    audio.resume().then(
      () => {
        if (audio.state === "running") {
          playNow(play, Math.max(0, delay - (performance.now() - asked)));
        }
      },
      () => {},
    );
    return;
  }
  if (audio.state !== "running") return;
  play(output, audio.currentTime + 0.004 + delay / 1_000);
}

const last = new Map<string, number>();

/** For what may come many times at once: never twice within `gap` milliseconds. */
export function playSpaced(name: string, gap: number, play: Play) {
  const now = performance.now();
  if (now - (last.get(name) ?? -Infinity) < gap) return;
  last.set(name, now);
  playNow(play);
}
