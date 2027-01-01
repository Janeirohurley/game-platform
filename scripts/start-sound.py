"""Makes depart.mp3 (public/sounds) from nothing but maths (needs ffmpeg).

    python3 scripts/start-sound.py

The countdown before a game: one soft wooden note for 3, 2 and 1, then a warm chord when it starts.
"""
import array, math, subprocess

RATE = 44_100
out = [0.0] * int(4.6 * RATE)


def wood(at, freq, long, loud):
    """A wooden blade under a soft mallet: a round note, and a short one two octaves above."""
    start = int(at * RATE)
    for ratio, part, fade in ((1, 1, long), (2, 0.12, long * 0.6), (3.98, 0.16, long * 0.22)):
        step = 2 * math.pi * freq * ratio / RATE
        for i in range(min(int(fade * 7 * RATE), len(out) - start)):
            out[start + i] += loud * part * min(1, i / 260) * math.exp(-i / RATE / fade) * math.sin(step * i)


for second, freq in enumerate((392.0, 440.0, 523.25)):
    wood(second, freq, 0.2, 0.6)
    wood(second, freq / 2, 0.16, 0.3)
for rank, freq in enumerate((261.63, 392.0, 523.25, 659.26, 783.99)):
    wood(3 + rank * 0.055, freq, 0.42, 0.42)

for wait, back in ((0.083, 0.16), (0.131, 0.1)):  # a small room
    far = int(wait * RATE)
    for i in range(far, len(out)):
        out[i] += out[i - far] * back
top = max(map(abs, out))
end = int(0.3 * RATE)
data = array.array("h", (int(v / top * 24_000 * min(1, (len(out) - i) / end)) for i, v in enumerate(out)))
subprocess.run(
    ["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-b:a", "96k", "public/sounds/depart.mp3"],
    input=data.tobytes(), check=True,
)
