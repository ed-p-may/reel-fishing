"""Build the three stereo lake loops from the CC0 previews in data/sounds.md."""
from pathlib import Path
import subprocess

import numpy as np

RATE = 32000
OUTPUT = Path(__file__).resolve().parents[1] / "data"


def take(source: int, start: float, seconds: float, filters: str) -> np.ndarray:
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", f"{source}.mp3", "-ss", str(start), "-t", str(seconds),
        "-af", filters, "-ac", "2", "-ar", str(RATE), "-f", "f32le", "-",
    ])
    samples = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)
    if len(samples) != round(seconds * RATE):
        raise ValueError(f"Incomplete preview for {source}")
    return samples / samples.std(axis=0)


def splice(samples: np.ndarray, overlap: float) -> np.ndarray:
    # Equal-power splice. The sample following the tail is the head of the blend.
    n = round(overlap * RATE)
    t = np.linspace(0, np.pi / 2, n)[:, None]
    samples[:n] = samples[:n] * np.sin(t) + samples[-n:] * np.cos(t)
    return samples[:-n]


def save(name: str, samples: np.ndarray) -> None:
    # Round off the sharp peaks of individual bubbles without pumping the quieter water.
    samples = .74 * np.tanh(samples * (.085 / samples.std()))
    subprocess.run([
        "ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "2",
        "-i", "-", "-c:a", "libvorbis", "-q:a", "4", str(OUTPUT / f"{name}.ogg"),
    ], input=samples.astype(np.float32).tobytes(), check=True)


# Let one side of a gust build a little ahead of the other.
air = take(319207, 1, 20, "highpass=f=85,lowpass=f=4400,equalizer=f=450:t=o:w=2:g=3")
air = splice(air, 2.4)
air[:, 1] = .46 * air[:, 0] + .76 * np.roll(air[:, 1], round(2.7 * RATE))
save("breeze", air)

# Keep both wave sets and the quiet water between them.
bank = take(568819, 32, 41, "highpass=f=125,lowpass=f=7200")
save("waterline", splice(bank, 2.1))

# The dock recording has opposite polarity across the stereo pair. Centre the
# water and add just the low, hollow body of the wave strikes on a fishing boat.
water = take(260263, 4, 33, "highpass=f=130,lowpass=f=5100")
water[:, 1] *= -1
body = take(637645, 15, 33, "highpass=f=82,lowpass=f=240,lowpass=f=260")
save("hull", splice(water + .53 * body, 1.6))
