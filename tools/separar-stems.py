#!/usr/bin/env python3
"""Separar una canción en voz y pista para la pestaña Mix (prueba 27 dic 2026).

Modelo real de separación: UVR-MDX-NET-Voc_FT (MDX-Net de Kuielab,
empaquetado por Ultimate Vocal Remover, MIT) corriendo en CPU con
ONNX Runtime. Sin Demucs/torch: esta máquina tiene la RAM justa y el
ONNX de 64 MB separa una canción de ~2 min en alrededor de un minuto.

Uso:
    python3 tools/separar-stems.py <track_id>

Entrada: audio/<id>.m4a del repo; si no está, se baja la ligera de
GitHub Pages (nunca por Vercel). Salida: ~/workspace/stems-tools/salida/
<id>-voz.m4a y <id>-pista.m4a (AAC 128), copiadas también a
audio/stems/ del repo para la web de prueba. La pista es mezcla - voz,
así voz + pista reconstruyen la canción y nunca se desfasan.
"""
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

# Re-ejecutar con el venv de stems si este python no tiene onnxruntime.
try:
    import numpy as np
    import onnxruntime as ort
except ImportError:
    venv_python = Path.home() / "workspace/stems-tools/venv/bin/python"
    if venv_python.exists() and Path(sys.executable) != venv_python:
        os.execv(str(venv_python), [str(venv_python), __file__, *sys.argv[1:]])
    raise

SR = 44100
N_FFT = 7680
HOP = 1024
DIM_F = 3072
DIM_T = 256
COMPENSATE = 1.021  # factor de volumen del modelo Voc_FT en UVR
CHUNK = (DIM_T - 1) * HOP  # muestras por tramo: STFT centrada da 256 frames
TRIM = N_FFT // 2
GEN = CHUNK - 2 * TRIM

REPO = Path(__file__).resolve().parent.parent
TOOLS = Path.home() / "workspace/stems-tools"
MODEL = TOOLS / "modelos/UVR-MDX-NET-Voc_FT.onnx"
MODEL_URL = (
    "https://github.com/TRvlvr/model_repo/releases/download/"
    "all_public_uvr_models/UVR-MDX-NET-Voc_FT.onnx"
)


def decode(path: Path) -> np.ndarray:
    """Audio -> float32 estéreo 44.1 kHz, forma [2, muestras]."""
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le",
         "-ac", "2", "-ar", str(SR), "-"],
        check=True, capture_output=True,
    ).stdout
    audio = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).T.copy()
    return audio


def encode_m4a(audio: np.ndarray, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    clipped = np.clip(audio, -1.0, 1.0).T.astype(np.float32)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "2",
         "-ar", str(SR), "-i", "-", "-c:a", "aac", "-b:a", "128k",
         "-movflags", "+faststart", str(path)],
        check=True, input=clipped.tobytes(),
    )


WINDOW = (0.5 - 0.5 * np.cos(2 * np.pi * np.arange(N_FFT) / N_FFT)).astype(np.float64)


def stft(chunk: np.ndarray) -> np.ndarray:
    """[2, CHUNK] -> tensor MDX [1, 4, DIM_F, DIM_T] (L real/imag, R real/imag)."""
    padded = np.pad(chunk, ((0, 0), (TRIM, TRIM)), mode="reflect")
    frames = np.lib.stride_tricks.sliding_window_view(padded, N_FFT, axis=1)[:, ::HOP]
    spec = np.fft.rfft(frames * WINDOW, axis=-1)  # [2, DIM_T, N_FFT/2+1]
    spec = spec[:, :, :DIM_F].transpose(0, 2, 1)  # [2, DIM_F, DIM_T]
    tensor = np.empty((1, 4, DIM_F, DIM_T), dtype=np.float32)
    tensor[0, 0] = spec[0].real
    tensor[0, 1] = spec[0].imag
    tensor[0, 2] = spec[1].real
    tensor[0, 3] = spec[1].imag
    return tensor


def istft(tensor: np.ndarray) -> np.ndarray:
    """Tensor MDX [1, 4, DIM_F, DIM_T] -> [2, CHUNK]."""
    spec = np.zeros((2, N_FFT // 2 + 1, DIM_T), dtype=np.complex128)
    spec[0, :DIM_F] = tensor[0, 0] + 1j * tensor[0, 1]
    spec[1, :DIM_F] = tensor[0, 2] + 1j * tensor[0, 3]
    frames = np.fft.irfft(spec.transpose(0, 2, 1), n=N_FFT, axis=-1) * WINDOW
    out = np.zeros((2, CHUNK + 2 * TRIM), dtype=np.float64)
    norm = np.zeros(CHUNK + 2 * TRIM, dtype=np.float64)
    for i in range(DIM_T):
        start = i * HOP
        out[:, start:start + N_FFT] += frames[:, i]
        norm[start:start + N_FFT] += WINDOW ** 2
    out /= np.maximum(norm, 1e-10)
    return out[:, TRIM:TRIM + CHUNK].astype(np.float32)


def separate(mix: np.ndarray, session: "ort.InferenceSession") -> np.ndarray:
    """Voz separada, misma longitud que la mezcla."""
    total = mix.shape[1]
    padded = np.concatenate(
        [np.zeros((2, TRIM), np.float32), mix,
         np.zeros((2, GEN - total % GEN + TRIM), np.float32)],
        axis=1,
    )
    pieces = []
    starts = list(range(0, total + GEN - total % GEN, GEN))
    for n, start in enumerate(starts):
        chunk = padded[:, start:start + CHUNK]
        if chunk.shape[1] < CHUNK:
            chunk = np.pad(chunk, ((0, 0), (0, CHUNK - chunk.shape[1])))
        result = session.run(None, {"input": stft(chunk)})[0]
        pieces.append(istft(result)[:, TRIM:-TRIM])
        print(f"  tramo {n + 1}/{len(starts)}", flush=True)
    voz = np.concatenate(pieces, axis=1)[:, :total] * COMPENSATE
    return voz.astype(np.float32)


def rms(audio: np.ndarray) -> float:
    return float(np.sqrt(np.mean(np.square(audio.astype(np.float64)))))


def main() -> int:
    if len(sys.argv) != 2 or not sys.argv[1].isdigit():
        print(__doc__)
        return 2
    track_id = sys.argv[1]
    if not MODEL.exists():
        MODEL.parent.mkdir(parents=True, exist_ok=True)
        print(f"Bajando modelo MDX-Net de {MODEL_URL}")
        urllib.request.urlretrieve(MODEL_URL, MODEL)

    source = REPO / f"audio/{track_id}.m4a"
    if not source.exists():
        entrada = TOOLS / "entrada"
        entrada.mkdir(parents=True, exist_ok=True)
        source = entrada / f"{track_id}.m4a"
        if not source.exists():
            url = f"https://dejota2021.github.io/dejota-musica/audio/{track_id}.m4a"
            print(f"Bajando la ligera de {url}")
            urllib.request.urlretrieve(url, source)

    started = time.time()
    mix = decode(source)
    print(f"Canción {track_id}: {mix.shape[1] / SR:.1f} s, RMS mezcla {rms(mix):.4f}")
    options = ort.SessionOptions()
    options.intra_op_num_threads = os.cpu_count() or 2
    session = ort.InferenceSession(
        str(MODEL), sess_options=options, providers=["CPUExecutionProvider"]
    )
    voz = separate(mix, session)
    pista = (mix - voz).astype(np.float32)
    print(f"RMS voz {rms(voz):.4f} · RMS pista {rms(pista):.4f} · "
          f"pico voz {np.abs(voz).max():.3f} · pico pista {np.abs(pista).max():.3f}")

    salida = TOOLS / "salida"
    voz_path = salida / f"{track_id}-voz.m4a"
    pista_path = salida / f"{track_id}-pista.m4a"
    encode_m4a(voz, voz_path)
    encode_m4a(pista, pista_path)
    stems_dir = REPO / "audio/stems"
    stems_dir.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(voz_path, stems_dir / voz_path.name)
    shutil.copyfile(pista_path, stems_dir / pista_path.name)
    print(f"Listo en {time.time() - started:.0f} s: {voz_path} ({voz_path.stat().st_size} B), "
          f"{pista_path} ({pista_path.stat().st_size} B), copiados a audio/stems/")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
