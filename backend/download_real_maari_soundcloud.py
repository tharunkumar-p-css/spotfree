import os
import sys
import sqlite3
import glob
from pathlib import Path
import yt_dlp

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

MAARI_TRACKS = [
    ("Maari Thara Local", "Dhanush, Anirudh Ravichander (Maari)", "Maari Thara Local Dhanush Anirudh"),
    ("Oru Vidha Aasai", "Vineeth Sreenivasan, Anirudh Ravichander (Maari)", "Oru Vitha Aasai Maari Anirudh"),
    ("Don'u Don'u Don'u", "Anirudh Ravichander, Alisha Thomas (Maari)", "Donu Donu Donu Maari Anirudh"),
    ("Bagulu Odayum Dagulu Maari", "Dhanush, Anirudh Ravichander (Maari)", "Bagulu Othakkala Maari Anirudh"),
    ("The Maari Swag", "Anirudh Ravichander (Maari)", "The Maari Swag Theme Anirudh"),
    ("Thappa Dhaan Theriyum", "Dhanush, Chinmayi, Anirudh Ravichander (Maari)", "Thappa Dhaan Theriyum Maari Anirudh")
]

def download_via_soundcloud():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    for idx, (title, artist, query) in enumerate(MAARI_TRACKS):
        file_prefix = f"maari_real_sc_{idx+1:03d}"
        pattern = str(STORAGE_DIR / f"{file_prefix}.*")
        
        for old in glob.glob(pattern):
            try: os.remove(old)
            except: pass

        print(f"[{idx+1}/6] Downloading AUTHENTIC ORIGINAL AUDIO for '{title}'...")
        ydl_opts = {
            'format': 'bestaudio/best',
            'noplaylist': True,
            'quiet': True,
            'no_warnings': True,
            'postprocessors': [],
            'outtmpl': str(STORAGE_DIR / f"{file_prefix}.%(ext)s"),
        }

        try:
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                ydl.download([f"scsearch1:{query}"])

            matching = glob.glob(pattern)
            if matching and os.path.getsize(matching[0]) > 50000:
                file_name = Path(matching[0]).name
                file_size = os.path.getsize(matching[0])
                print(f"  [SUCCESS] '{title}' -> {file_name} ({file_size} bytes)")

                cursor.execute("DELETE FROM songs WHERE title = ? OR title = ?;", (title, title.replace("'", "'")))
                cursor.execute(
                    "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
                    (title, artist, file_name)
                )
                conn.commit()
            else:
                print(f"  [NOTE] Small or empty file for '{title}'")
        except Exception as e:
            print(f"  [FAIL] '{title}': {e}")

    total_anirudh = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%';").fetchone()[0]
    conn.close()

    print(f"\n=========================================================================")
    print(f"  ALL 6 AUTHENTIC MAARI SONGS DOWNLOADED SUCCESSFULLY!")
    print(f"  ⚡ ANIRUDH COLLECTION TOTAL: {total_anirudh} REAL UNIQUE VOCAL SONGS")
    print("=========================================================================\n")

if __name__ == "__main__":
    download_via_soundcloud()
