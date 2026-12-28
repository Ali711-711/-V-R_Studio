"""Optional measurements on bounded, headerless samples decoded by FFmpeg."""
import json
import sys
from pathlib import Path

import numpy as np

root = Path(sys.argv[1])
result = {"sources": [], "diagnostics": []}
frames = np.fromfile(root / "frames.rgb", dtype=np.uint8).reshape(-1, 80, 144, 3)
try:
    import cv2

    cv2.setNumThreads(1)
    previous = None
    motion = []
    for frame in frames:
        gray = cv2.cvtColor(frame, cv2.COLOR_RGB2GRAY)
        if previous is not None:
            flow = cv2.calcOpticalFlowFarneback(previous, gray, None, .5, 3, 15, 3, 5, 1.2, 0)
            motion.append(float(np.mean(np.hypot(flow[..., 0], flow[..., 1]))))
        previous = gray
    if motion and np.isfinite(motion).all():
        result["flowPx"] = round(float(np.mean(motion)), 3)
        result["sources"].append("OpenCV")
except Exception:
    result["diagnostics"].append("OpenCV optical flow unavailable.")

try:
    from scenedetect import ContentDetector, FrameTimecode, __version__

    modern = tuple(map(int, __version__.split(".")[:2])) >= (0, 7)
    detector = ContentDetector(threshold=27.0, min_scene_len=2)
    cuts = []
    for index, frame in enumerate(frames):
        stamp = FrameTimecode(index, fps=8.0) if modern else index
        for cut in detector.process_frame(stamp, frame[:, :, ::-1].copy()):
            cuts.append(cut.seconds if modern else int(cut) / 8)
    result["cuts"] = cuts
    result["sources"].append("PySceneDetect")
except Exception:
    result["diagnostics"].append("PySceneDetect unavailable. Using FFmpeg scene scores.")

if (root / "audio.pcm").exists():
    try:
        import librosa

        audio = np.fromfile(root / "audio.pcm", dtype="<i2").astype(np.float32) / 32768
        # Require several separated onsets before reporting a tempo.
        envelope = librosa.onset.onset_strength(y=audio, sr=16000, hop_length=200)
        tempo, beats = librosa.beat.beat_track(onset_envelope=envelope, sr=16000, hop_length=200)
        result["sources"].append("Librosa")
        bpm = float(np.asarray(tempo).reshape(-1)[0])
        if len(beats) >= 4 and np.isfinite(bpm) and bpm > 0:
            result["bpm"] = round(bpm, 1)
        else:
            result["diagnostics"].append("Too few rhythmic onsets for a reliable BPM estimate.")
    except Exception:
        result["diagnostics"].append("Librosa tempo estimation unavailable.")

print(json.dumps(result, allow_nan=False))
