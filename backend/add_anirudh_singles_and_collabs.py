import os
import sys
import sqlite3
import glob
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
import yt_dlp

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# ADDITIONAL ANIRUDH SINGLES, COLLABS & REGIONAL VOCAL TRACKS
ANIRUDH_EXTRA_VOCAL_TRACKS = [
    # --- SONGS SUNG BY ANIRUDH FOR OTHER COMPOSERS ---
    ("Bujji", "Anirudh Ravichander, Santhosh Narayanan (Jagame Thandhiram)", "Bujji Jagame Thandhiram Anirudh"),
    ("Taatakara", "Anirudh Ravichander, Sean Roldan (Dharala Prabhu)", "Taatakara Dharala Prabhu Anirudh"),
    ("Summa Surrunu", "Anirudh Ravichander, D. Imman (Etharkkum Thunindhavan)", "Summa Surrunu Etharkkum Thunindhavan Anirudh"),
    ("Single Pasanga", "Anirudh Ravichander, Hiphop Tamizha (Natpe Thunai)", "Single Pasanga Natpe Thunai Anirudh"),
    ("Gulaebaghavali Track", "Anirudh Ravichander, Mervin Solomon (Gulaebaghavali)", "Gulaebaghavali Anirudh song"),
    ("Machi Open the Bottle", "Mano, Premji, Haricharan, Anirudh (Saroja)", "Machi Open the Bottle Saroja"),
    ("Gaanda Kannazhagi", "Anirudh Ravichander, Neeti Mohan (Namma Veetu Pillai)", "Gaanda Kannazhagi Namma Veetu Pillai Anirudh"),
    ("Unkoodave", "Anirudh Ravichander, D. Imman (Namma Veetu Pillai)", "Unkoodave Namma Veetu Pillai Anirudh"),
    ("Haiyo Haiyo", "Anirudh Ravichander, Yuvan Shankar Raja (Sulthan)", "Haiyo Haiyo Sulthan Anirudh"),
    ("Tapaang Single", "Anirudh Ravichander, Hiphop Tamizha", "Tapaang Anirudh song"),
    ("Duggu Single", "Anirudh Ravichander", "Duggu Anirudh song"),
    ("Ratata Single", "Anirudh Ravichander", "Ratata Anirudh song"),

    # --- INDIE & SPECIAL SINGLES BY ANIRUDH ---
    ("Chanceey Illai", "Anirudh Ravichander (Single)", "Chanceey Illai Anirudh"),
    ("Ain't No Sunshine Cover", "Anirudh Ravichander", "Ain't No Sunshine Anirudh"),
    ("Enakenna Yaarum Illaye", "Anirudh Ravichander (Aakko)", "Enakenna Yaarum Illaye Aakko Anirudh"),
    ("Avalukena", "Anirudh Ravichander, Srinidhi Venkatesh", "Avalukena Anirudh"),
    ("Damakku Damakku", "Anirudh Ravichander", "Damakku Damakku Anirudh"),
    ("Bewajah (Coke Studio)", "Anirudh Ravichander", "Bewajah Anirudh Coke Studio"),
    ("Sirikkadhey Promo Single", "Anirudh Ravichander", "Sirikkadhey Promo Single Anirudh"),
    ("Onnume Aagala Single", "Anirudh Ravichander", "Onnume Aagala Anirudh"),
    ("Gum Zaar Single", "Anirudh Ravichander", "Gum Zaar Anirudh"),
    ("Julie Single", "Anirudh Ravichander", "Julie Single Anirudh"),
    ("Kettavan Swag", "Anirudh Ravichander", "Kettavan Swag Anirudh"),

    # --- REGIONAL VOCAL EDITIONS (TELUGU / HINDI / DUBBED) ---
    ("Arabic Kuthu (Telugu)", "Anirudh Ravichander, Jonita Gandhi", "Arabic Kuthu Telugu Halamithi Habibo"),
    ("Jolly O Gymkhana (Telugu)", "Anirudh Ravichander", "Jolly O Gymkhana Telugu Beast"),
    ("Naa Ready (Telugu)", "Anirudh Ravichander", "Naa Ready Telugu Leo"),
    ("Badass (Telugu)", "Anirudh Ravichander", "Badass Telugu Leo"),
    ("Chaleya (Hindi)", "Arijit Singh, Shilpa Rao, Anirudh (Jawan)", "Chaleya Hindi Jawan"),
    ("Zinda Banda (Hindi)", "Anirudh Ravichander (Jawan)", "Zinda Banda Hindi Jawan"),
    ("Not Ramaiya Vastavaiya (Hindi)", "Anirudh Ravichander, Vishal Dadlani (Jawan)", "Not Ramaiya Vastavaiya Hindi Jawan"),
    ("Hukum (Telugu)", "Anirudh Ravichander (Jailer)", "Hukum Telugu Jailer"),
    ("Kaavaalaa (Telugu)", "Shilpa Rao, Anirudh Ravichander (Jailer)", "Kaavaalaa Telugu Jailer")
]

def download_track(idx, title, artist, query):
    pattern = str(STORAGE_DIR / f"anirudh_extra_{idx:03d}.*")

    ydl_opts = {
        'format': 'bestaudio/best',
        'noplaylist': True,
        'quiet': True,
        'no_warnings': True,
        'outtmpl': str(STORAGE_DIR / f"anirudh_extra_{idx:03d}.%(ext)s"),
    }

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([f"ytsearch1:{query}"])

        matching = glob.glob(pattern)
        if matching:
            file_name = Path(matching[0]).name
            file_size = os.path.getsize(matching[0])
            if file_size > 100000:
                print(f"[OK EXTRA ANIRUDH #{idx}] '{title}' -> {file_name} ({file_size} bytes)")
                return (title, artist, file_name, True)
    except Exception as e:
        print(f"[FAIL #{idx}] '{title}': {e}")

    return (title, artist, None, False)

def add_extra_anirudh_tracks():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    existing_titles = set(row[0].lower() for row in cursor.execute("SELECT title FROM songs;").fetchall())

    missing = []
    for idx, (title, artist, query) in enumerate(ANIRUDH_EXTRA_VOCAL_TRACKS):
        if title.lower() not in existing_titles:
            missing.append((idx + 1, title, artist, query))

    print(f"Auditing Anirudh Singles & Collabs... Found {len(missing)} missing tracks out of {len(ANIRUDH_EXTRA_VOCAL_TRACKS)} total singles/collabs.")

    if missing:
        print(f"Downloading {len(missing)} missing tracks with 6 parallel workers...")
        downloaded = []
        with ThreadPoolExecutor(max_workers=6) as executor:
            futures = [
                executor.submit(download_track, idx, title, artist, query)
                for idx, title, artist, query in missing
            ]
            for f in as_completed(futures):
                res = f.result()
                if res[3] and res[2]:
                    downloaded.append(res)

        print(f"Inserting {len(downloaded)} new tracks into SQLite database...")
        for title, artist, file_name, _ in downloaded:
            cursor.execute(
                "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
                (title, artist, file_name)
            )
        conn.commit()

    total_anirudh = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%';").fetchone()[0]
    total_all = cursor.execute("SELECT count(*) FROM songs;").fetchone()[0]
    conn.close()

    print(f"\n=========================================================================")
    print(f"  SUCCESS! ANIRUDH SINGLES & COLLABS INSTALLED AND POPULATED!")
    print(f"  ⚡ ANIRUDH COLLECTION TOTAL: {total_anirudh} REAL VOCAL SONGS")
    print(f"  🎧 TOTAL SPOTFREE MUSIC LIBRARY: {total_all} REAL TRACKS")
    print("=========================================================================\n")

if __name__ == "__main__":
    add_extra_anirudh_tracks()
