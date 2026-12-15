"""Check cadence, color, full decode and per-frame SHA-256 uniqueness."""
from fractions import Fraction
from pathlib import Path
from subprocess import check_output
from hashlib import sha256
import json
import sys


def run(*args):
    return check_output(args, text=True)


def inspect(file):
    data = json.loads(run("ffprobe", "-v", "error", "-show_streams",
                          "-show_format", "-of", "json", str(file)))
    assert len(data["streams"]) == 1
    stream = data["streams"][0]
    assert stream["codec_type"] == "video"
    fps = int(Fraction(stream["avg_frame_rate"]))
    assert fps in (120, 60)
    assert stream["avg_frame_rate"] == stream["r_frame_rate"] == f"{fps}/1"
    assert (stream["width"], stream["height"]) == (1920, 1080)
    assert stream["pix_fmt"] == "yuv420p" and stream["codec_name"] == "h264"
    assert stream["color_space"] == "bt709"
    count = int(stream["nb_frames"])
    assert count == 34 * fps or (file.stem == "Proof" and count == fps)
    step = 1 / (fps * Fraction(stream["time_base"]))
    rows = json.loads(run("ffprobe", "-v", "error", "-show_packets", "-select_streams",
                          "v:0", "-show_entries", "packet=pts,duration", "-of", "json",
                          str(file)))["packets"]
    assert len(rows) == count
    for i, row in enumerate(sorted(rows, key=lambda p: p["pts"])):
        assert row["pts"] == i * step and row["duration"] == step
    decoded = run("ffmpeg", "-v", "error", "-xerror", "-threads", "5", "-i", str(file),
                  "-map", "0:v:0", "-an", "-fps_mode", "passthrough",
                  "-f", "framehash", "-hash", "sha256", "pipe:1")
    hashes = [line.rsplit(",", 1)[1].strip() for line in decoded.splitlines()
              if line.strip() and not line.startswith("#")]
    assert len(hashes) == len(set(hashes)) == count, "Duplicate or missing decoded frame"
    digest = sha256()
    with file.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return dict(file=file.name, fps=fps, size=[1920, 1080], duration=count/fps,
                frames=count, uniqueDecodedFrames=len(set(hashes)), constantCadence=True,
                format="H.264 High, Rec.709, 4:2:0", audio=False, bytes=file.stat().st_size,
                sha256=digest.hexdigest())


if __name__ == "__main__":
    print(json.dumps([inspect(Path(f)) for f in sys.argv[1:]], indent=2))
