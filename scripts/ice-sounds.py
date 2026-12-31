"""Makes freeze.mp3, ice-no.mp3 and thaw.mp3 (public/sounds) from nothing but maths (needs ffmpeg).

    python3 scripts/ice-sounds.py
"""
import array, math, random, subprocess

RATE = 44_100
random.seed(7)


def ping(out, at, freq, long, loud):
    """One little piece of ice which sings: three partials out of tune, gone at once."""
    start = int(at * RATE)
    for ratio, part in ((1, 1), (2.76, 0.45), (5.4, 0.2)):
        step, fade = 2 * math.pi * freq * ratio / RATE, long / ratio**0.5
        if freq * ratio > 16_000:
            continue
        for i in range(min(int(fade * 6 * RATE), len(out) - start)):
            out[start + i] += loud * part * min(1, i / 40) * math.exp(-i / RATE / fade) * math.sin(step * i)


def crack(out, at, long, loud, dull):
    """Ice which breaks: noise in small jumps. `dull` from 0 (sharp) to 1 (deep)."""
    start, low, gate = int(at * RATE), 0.0, 1.0
    for i in range(min(int(long * 5 * RATE), len(out) - start)):
        if i % 180 == 0:
            gate = random.random() ** 3 if i else 1.0
        noise = random.uniform(-1, 1)
        low += (noise - low) * (1 - dull)
        out[start + i] += loud * gate * low * math.exp(-i / RATE / long)


def refuse(out, at):
    """« Non »: a crack, then two cold notes going down."""
    crack(out, at, 0.05, 0.55, 0.25)
    crack(out, at, 0.09, 0.9, 0.93)
    for wait, freq, long in ((0.02, 392, 0.09), (0.2, 277.2, 0.2)):
        ping(out, at + wait, freq, long, 0.42)
        ping(out, at + wait, freq / 2, long, 0.34)


def save(name, out):
    for wait, back in ((0.071, 0.2), (0.113, 0.13)):  # a small cold room
        far = int(wait * RATE)
        for i in range(far, len(out)):
            out[i] += out[i - far] * back
    top = max(map(abs, out))
    end = int(0.12 * RATE)
    data = array.array("h", (int(v / top * 27_000 * min(1, (len(out) - i) / end)) for i, v in enumerate(out)))
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-b:a", "96k", f"public/sounds/{name}.mp3"],
        input=data.tobytes(), check=True,
    )


no = [0.0] * int(1.1 * RATE)
refuse(no, 0)
save("ice-no", no)

# The same times as frozen.module.css: frost, two chains, the padlock at 1.72 s.
freeze = [0.0] * int(2.9 * RATE)
wind = 0.0
for i in range(int(1.7 * RATE)):
    t = i / RATE
    wind += (random.uniform(-1, 1) - wind) * (0.05 + 0.12 * t)
    freeze[i] += 0.16 * wind * math.sin(math.pi * t / 1.7) ** 2
at = 0.05
while at < 1.6:  # the frost runs faster and faster
    ping(freeze, at, random.uniform(2_200, 6_500), random.uniform(0.012, 0.05), random.uniform(0.03, 0.12))
    if random.random() < 0.3:
        crack(freeze, at, 0.006, 0.25, 0.1)
    at += random.uniform(0.02, 0.09) * (1.7 - at) + 0.012
for hit in (1.19, 1.36):
    crack(freeze, hit, 0.03, 0.35, 0.5)
    ping(freeze, hit, 1_480, 0.05, 0.1)
refuse(freeze, 1.72)
save("freeze", freeze)

# The ice gives way: big cracks, everything falls in pieces, then notes going up.
thaw = [0.0] * int(2.4 * RATE)
for hit, loud in ((0, 0.8), (0.16, 0.6), (0.3, 1.0)):
    crack(thaw, hit, 0.05, loud, 0.3)
    crack(thaw, hit, 0.1, loud, 0.93)
at = 0.32
while at < 1.5:
    ping(thaw, at, random.uniform(1_800, 6_000), random.uniform(0.02, 0.07), 0.16 * (1.7 - at))
    at += random.uniform(0.008, 0.05)
for i, freq in enumerate((523.3, 659.3, 784, 1_046.5)):
    ping(thaw, 0.7 + i * 0.11, freq, 0.28, 0.3)
save("thaw", thaw)
