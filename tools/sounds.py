"""Cut the offline sound bank from the CC0 clips listed in data/sounds.md."""
import json
from pathlib import Path
import subprocess

import numpy as np

rate = 32000
output = Path(__file__).resolve().parents[1] / 'data'
parts = []
cues = {}


def add(name: str, samples: np.ndarray, *, fade: float = .04, loop: float = 0,
        layer: np.ndarray | None = None) -> None:
    # Level by the loudest 40 ms, with headroom for isolated transients.
    samples = samples.astype(float)
    pad = int(.08 * rate)
    if loop:
        # Crossfade the tail into the head, then add matching handles outside
        # both cut points so MP3 frames straddling the seam have real context.
        n = int(loop * rate)
        phase = np.linspace(0, np.pi / 2, n)
        samples[:n] = samples[:n] * np.sin(phase) + samples[-n:] * np.cos(phase)
        samples = samples[:-n]
        if layer is not None:
            samples = samples / np.std(samples) + layer
    else:
        samples[:128] *= np.linspace(0, 1, 128)
        n = int(fade * rate)
        samples[-n:] *= np.linspace(1, 0, n) ** 2
    rms = np.sqrt(np.max(np.convolve(samples**2, np.ones(1280) / 1280, 'valid')))
    samples *= min(.78 / np.max(abs(samples)), .16 / rms)
    start = sum(map(len, parts)) + pad
    cues[name] = [start / rate, (start + len(samples)) / rate]
    clip = np.pad(samples, pad, mode='wrap' if loop else 'constant')
    clip[:pad] *= np.linspace(0, 1, pad)
    clip[-pad:] *= np.linspace(1, 0, pad)
    parts.append(clip)


def cut(source: str, name: str, start: float, end: float, low: int, high: int = 13000,
        *, fade: float = .04, loop: float = 0, layer: np.ndarray | None = None) -> None:
    raw = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', source + '.mp3', '-ss', str(start), '-t', str(end - start),
        '-af', f'highpass=f={low},highpass=f={low},lowpass=f={high}',
        '-ac', '1', '-ar', str(rate), '-f', 'f32le', '-',
    ])
    add(name, np.frombuffer(raw, np.float32), fade=fade, loop=loop, layer=layer)


for i, t in enumerate([.066, .51, .913, 1.38, 1.808, 2.246]):
    cut('boards', f'board{i}', t, t + .25, 65)
for i, t in enumerate([.708, 1.45, 2.225, 2.969]):
    cut('ground', f'soil{i}', t, t + .39, 80, 8500, fade=.13)

cut('line', 'flick', 1.843, 2.094, 270, 9100)
cut('windup', 'reel', 2.91, 5.84, 550, 8800, loop=.11)
cut('reel', 'bearing', 1.82, 4.06, 400, 6200, loop=.17)
cut('spin', 'spool', .62, 1.11, 350, 6200, loop=.085)
cut('spin', 'click', 4.213, 4.346, 380, 7800)
# Rising bubble resonance beneath the small impact of a lure.
t = np.arange(int(.32 * rate)) / rate
bubble = np.sin(2 * np.pi * (345 * t + 1030 * t**2)) * np.exp(-t * 22)
add('plop', bubble)

for i, t in enumerate([.3, 1.455, 2.43, 3.655]):
    cut('paddle', f'pull{i}', t, t + .8, 165, fade=.25)
for i, t in enumerate([6.315, 6.81, 7.182]):
    cut('paddle', f'drip{i}', t, t + .32, 310, fade=.15)
for i, t in enumerate([4.48, 7.85, 10.82, 14.57]):
    cut('splashes', f'splash{i}', t, t + 1.24, 130, fade=.4)
for i, t in enumerate([.16, 4.425]):
    cut('hull', f'lap{i}', t, t + 1.25, 95, 6400, fade=.39)
cut('paddle', 'wash', .15, 4.91, 140, 5200, loop=.32)
cut('motor', 'motor', 12.9, 17.72, 45, 3000, loop=.21)
cut('outboard', 'outboard', 1.3, 6.3, 50, 4900, loop=.34)
# Quiet trolling motor. A turning shaft, blade pulses and winding harmonics.
t = np.arange(3 * rate) / rate
phase = 2 * np.pi * 47 * t + .24 * np.sin(2 * np.pi * t)
hum = np.sin(2 * phase) + .35 * np.sin(4 * phase) + .1 * np.sin(13 * phase)
add('electric', hum * (.9 + .1 * np.cos(phase)), loop=1)
cut('bird', 'chickadee', 0, 1.39, 1650, fade=.12)
for i, (a, b) in enumerate([(.31, 2.35), (3.06, 5.31), (6.32, 8.47)]):
    cut('robin', f'robin{i}', a, b, 1450, fade=.12)
for i, (a, b) in enumerate([(.1, 2.4), (3.17, 5.68), (6.2, 7.82), (9.1, 11.31)]):
    cut('geese', f'flock{i}', a, b, 310, 5300, fade=.24)

# Small two-stroke. Keep the low exhaust pulses phase-continuous across
# the seam. Only the higher, mechanical part of the field recording crossfades.
t = np.arange(4 * rate) / rate
phase = 2 * np.pi * 72 * t + .15 * np.sin(2 * np.pi * 3.75 * t) + .04 * np.sin(2 * np.pi * 13 * t)
exhaust = sum(level * np.sin(n * phase) for n, level in enumerate(
    [1, .78, .57, .35, .26, .21, .19, .17, .1, .08, .04, .03], start=1))
cut('outboard', 'twoStroke', 12.4, 16.65, 315, 3800, loop=.25, layer=1.8 * exhaust)

subprocess.run([
    'ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(rate), '-ac', '1',
    '-i', '-', '-b:a', '96k', str(output / 'sounds.mp3'),
], input=np.concatenate(parts).astype(np.float32).tobytes(), check=True)
(output / 'sounds.json').write_text('{\n' + ',\n'.join(
    f'  "{key}": {value}' for key, value in cues.items()) + '\n}\n')
