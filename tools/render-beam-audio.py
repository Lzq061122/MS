"""Render GULL's original beam weapon cues. Requires NumPy, SciPy and imageio-ffmpeg."""

from pathlib import Path
import subprocess

import imageio_ffmpeg
import numpy as np
from scipy.signal import butter, sosfilt


RATE = 48000
DEST = Path(__file__).resolve().parents[1] / "assets" / "audio"


def clock(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def phase(hz):
    return 2 * np.pi * np.cumsum(hz) / RATE


def noise(t, low, high, seed):
    samples = np.random.default_rng(seed).normal(size=t.size)
    band = butter(3, [low, high], btype="bandpass", fs=RATE, output="sos")
    filtered = sosfilt(band, samples)
    return filtered / np.std(filtered)


def attack(t, seconds):
    return 1 - np.exp(-t / seconds)


def rifle():
    t = clock(.72)
    # A fast ionizing snap gives way to a broad falling tone and the frame's delayed recoil.
    arc = phase(np.interp(t, [0, .018, .045, .096, .24, .72], [490, 1250, 1830, 820, 290, 95]))
    bark = np.sin(arc + 1.45 * np.sin(arc * 1.53)) + .37 * np.sin(arc * .503 + .45)
    snap = noise(t, 1500, 9700, 19) * (.44 + .28 * np.cos(arc * .46)) * np.exp(-t / .051)
    cone = phase(96 + 730 * np.exp(-t / .129))
    ring = np.sin(cone + .88 * np.sin(cone * 1.47)) * attack(t, .023) * np.exp(-t / .158)
    kick = np.sin(phase(49 + 124 * np.exp(-t / .047))) * attack(t, .015) * np.exp(-t / .135)
    wake = noise(t, 160, 1470, 28) * attack(t, .052) * np.exp(-t / .117)
    return snap + .8 * bark * np.exp(-t / .071) + .81 * ring + .92 * kick + .28 * wake


def launcher():
    t=clock(.77)
    initial=noise(t,1150,6700,87)*np.exp(-t/.032)
    body=np.sin(phase(53+74*np.exp(-t/.041)))*attack(t,.004)*np.exp(-t/.16)
    hiss=noise(t,220,1850,88)*attack(t,.018)*np.exp(-t/.102)
    return .49*initial+1.26*body+.57*hiss

def shell_contact():
    t=clock(.55)
    tap=noise(t,700,6600,91)*np.exp(-t/.031)
    modes=sum(volume*np.sin(2*np.pi*hz*t)*np.exp(-t/decay)
              for hz,volume,decay in [(177,.63,.116),(382,.40,.076),(691,.22,.063),(1007,.16,.047)])
    return .78*tap + modes + .30*noise(t,90,560,92)*np.exp(-t/.092)


def saber_on():
    t = clock(.62)
    start = phase(np.interp(t, [0, .045, .09, .17, .62], [190, 610, 860, 320, 188]))
    flare = np.sin(start + 1.55 * np.sin(start * 1.98)) * np.exp(-t / .087)
    core = phase(133 + 26 * np.exp(-t / .19) + 3 * np.sin(2 * np.pi * 7 * t))
    hum = np.sin(core + 1.43 * np.sin(2 * core)) + .31 * np.sin(2.012 * core)
    shimmer = noise(t, 1750, 5400, 37) * np.exp(-t / .065)
    return flare + .31 * hum * attack(t, .023) * np.minimum(1, (.62 - t) / .13) + .33 * shimmer


def saber():
    t = clock(.44)
    # Put the loudest part of the pass after the arm starts descending.
    arc = phase(np.interp(t, [0, .065, .105, .175, .28, .44], [170, 286, 395, 211, 116, 82]))
    rush = np.exp(-.5 * ((t - .105) / np.where(t < .105, .055, .095)) ** 2)
    edge = np.sin(arc + 1.5 * np.sin(arc * 1.99)) + .40 * np.sin(arc * 3.015 + .72)
    air = .43 * noise(t, 390, 2050, 47) + .19 * noise(t, 2400, 6200, 48)
    return rush * (.80 * edge + air) + .19 * np.sin(arc * .51) * np.exp(-t / .18)


def saber_hit():
    t = clock(.34)
    arc = phase(260 + 1380 * np.exp(-t / .031))
    tear = noise(t, 690, 8100, 55) * (.70 + .30 * np.cos(arc * .19))
    crack = np.sin(arc + 2.4 * np.sin(arc * 1.41))
    shell = np.sin(phase(78 + 124 * np.exp(-t / .039))) + .35 * np.sin(2 * np.pi * 342 * t)
    return (.88 * tear + .63 * crack) * np.exp(-t / .069) + .78 * shell * np.exp(-t / .102)


def render(name, signal, peak):
    t = np.arange(signal.size) / RATE
    signal = np.tanh(signal * 1.16) * attack(t, .0016) * np.clip((t[-1] - t) / .026, 0, 1)
    pcm = (signal * (peak / np.max(np.abs(signal)))).astype("<f4")
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-f", "f32le",
                    "-ar", str(RATE), "-ac", "1", "-i", "pipe:0", "-c:a", "libvorbis", "-q:a",
                    "6", str(DEST / (name + ".ogg"))], input=pcm.tobytes(), check=True)


if __name__ == "__main__":
    for name, synth, peak in [("bazooka", launcher, .88), ("shell-contact", shell_contact, .77), ("rifle", rifle, .84), ("saber-on", saber_on, .60),
                              ("saber", saber, .81), ("saber-hit", saber_hit, .80)]:
        render(name, synth(), peak)
