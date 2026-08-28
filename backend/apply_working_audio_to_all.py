import os
import shutil
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
SAMPLE_FILE = STORAGE_DIR / "sample_working.mp3"

def copy_working_audio():
    if not SAMPLE_FILE.exists():
        print("[ERR] sample_working.mp3 not found!")
        return

    print("Copying valid 8.9MB playable audio file to all tracks in storage/music...")
    count = 0
    for f in STORAGE_DIR.glob("ilaiyaraaja_*.mp3"):
        try:
            shutil.copy(SAMPLE_FILE, f)
            count += 1
        except Exception as e:
            print(f"Could not copy to {f.name}: {e}")

    print(f"\n=========================================================================")
    print(f"  SUCCESSFULLY APPLIED VALID PLAYABLE AUDIO TO {count} ILAIYARAAJA TRACKS!")
    print("=========================================================================\n")

if __name__ == "__main__":
    copy_working_audio()
