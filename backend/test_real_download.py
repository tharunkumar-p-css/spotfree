import yt_dlp
import os
from pathlib import Path

STORAGE_DIR = Path(__file__).resolve().parent.parent / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

test_target = STORAGE_DIR / "test_kolaveri.mp3"
if test_target.exists():
    os.remove(test_target)

ydl_opts = {
    'format': 'bestaudio/best',
    'outtmpl': str(STORAGE_DIR / "test_kolaveri.%(ext)s"),
    'postprocessors': [{
        'key': 'FFmpegExtractAudio',
        'preferredcodec': 'mp3',
        'preferredquality': '192',
    }],
    'quiet': False
}

print("Downloading real Kolaveri Di audio...")
with yt_dlp.YoutubeDL(ydl_opts) as ydl:
    ydl.download(['ytsearch1:Why This Kolaveri Di Official Audio Song 3 Dhanush Anirudh'])

print("Downloaded size:", os.path.getsize(test_target))
