import os
import shutil
from pathlib import Path
from database import SessionLocal, engine
import models

models.Base.metadata.create_all(bind=engine)

BASE_DIR = Path(__file__).resolve().parent
MUSIC_DIR = BASE_DIR / ".." / "storage" / "music"

def reset_entire_library():
    db = SessionLocal()
    print("Wiping all song entries from database...")
    deleted_count = db.query(models.Song).delete()
    db.commit()
    db.close()

    print(f"Deleted {deleted_count} tracks from SQLite database.")

    # Clear physical music files in storage/music
    if MUSIC_DIR.exists():
        for item in MUSIC_DIR.iterdir():
            if item.is_file():
                try:
                    item.unlink()
                except Exception as e:
                    print(f"Could not delete {item.name}: {e}")

    print("\n=========================================================================")
    print("  SPOTFREE MUSIC LIBRARY FULLY RESET & CLEARED")
    print("=========================================================================")
    print("  Total Songs in Library: 0")
    print("  Storage Folder: Clean & Ready")
    print("=========================================================================\n")

if __name__ == "__main__":
    reset_entire_library()
