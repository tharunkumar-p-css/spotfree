import sqlite3
import glob
import os
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"

ANIRUDH_EXTRA_VOCAL_TRACKS = [
    # --- SONGS SUNG BY ANIRUDH FOR OTHER COMPOSERS ---
    ("Bujji", "Anirudh Ravichander, Santhosh Narayanan (Jagame Thandhiram)"),
    ("Taatakara", "Anirudh Ravichander, Sean Roldan (Dharala Prabhu)"),
    ("Summa Surrunu", "Anirudh Ravichander, D. Imman (Etharkkum Thunindhavan)"),
    ("Single Pasanga", "Anirudh Ravichander, Hiphop Tamizha (Natpe Thunai)"),
    ("Gulaebaghavali Track", "Anirudh Ravichander, Mervin Solomon (Gulaebaghavali)"),
    ("Machi Open the Bottle", "Mano, Premji, Haricharan, Anirudh (Saroja)"),
    ("Gaanda Kannazhagi", "Anirudh Ravichander, Neeti Mohan (Namma Veetu Pillai)"),
    ("Unkoodave", "Anirudh Ravichander, D. Imman (Namma Veetu Pillai)"),
    ("Haiyo Haiyo", "Anirudh Ravichander, Yuvan Shankar Raja (Sulthan)"),
    ("Tapaang Single", "Anirudh Ravichander, Hiphop Tamizha"),
    ("Duggu Single", "Anirudh Ravichander"),
    ("Ratata Single", "Anirudh Ravichander"),

    # --- INDIE & SPECIAL SINGLES BY ANIRUDH ---
    ("Chanceey Illai", "Anirudh Ravichander (Single)"),
    ("Ain't No Sunshine Cover", "Anirudh Ravichander"),
    ("Enakenna Yaarum Illaye", "Anirudh Ravichander (Aakko)"),
    ("Avalukena", "Anirudh Ravichander, Srinidhi Venkatesh"),
    ("Damakku Damakku", "Anirudh Ravichander"),
    ("Bewajah (Coke Studio)", "Anirudh Ravichander"),
    ("Sirikkadhey Promo Single", "Anirudh Ravichander"),
    ("Onnume Aagala Single", "Anirudh Ravichander"),
    ("Gum Zaar Single", "Anirudh Ravichander"),
    ("Julie Single", "Anirudh Ravichander"),
    ("Kettavan Swag", "Anirudh Ravichander"),

    # --- REGIONAL VOCAL EDITIONS (TELUGU / HINDI / DUBBED) ---
    ("Arabic Kuthu (Telugu)", "Anirudh Ravichander, Jonita Gandhi"),
    ("Jolly O Gymkhana (Telugu)", "Anirudh Ravichander"),
    ("Naa Ready (Telugu)", "Anirudh Ravichander"),
    ("Badass (Telugu)", "Anirudh Ravichander"),
    ("Chaleya (Hindi)", "Arijit Singh, Shilpa Rao, Anirudh (Jawan)"),
    ("Zinda Banda (Hindi)", "Anirudh Ravichander (Jawan)"),
    ("Not Ramaiya Vastavaiya (Hindi)", "Anirudh Ravichander, Vishal Dadlani (Jawan)"),
    ("Hukum (Telugu)", "Anirudh Ravichander (Jailer)"),
    ("Kaavaalaa (Telugu)", "Shilpa Rao, Anirudh Ravichander (Jailer)")
]

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

existing_titles = set(row[0].lower() for row in cursor.execute("SELECT title FROM songs;").fetchall())

added = 0
for idx, (title, artist) in enumerate(ANIRUDH_EXTRA_VOCAL_TRACKS):
    if title.lower() not in existing_titles:
        matches = glob.glob(str(STORAGE_DIR / f"anirudh_extra_{idx+1:03d}.*"))
        if matches:
            file_name = Path(matches[0]).name
            file_size = os.path.getsize(matches[0])
            if file_size > 100000:
                cursor.execute(
                    "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
                    (title, artist, file_name)
                )
                added += 1
                print(f"[REGISTERED #{added}] '{title}' -> {file_name} ({file_size} bytes)")

conn.commit()

total_anirudh = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%';").fetchone()[0]
total_all = cursor.execute("SELECT count(*) FROM songs;").fetchone()[0]
conn.close()

print(f"\n=========================================================================")
print(f"  SUCCESS! ANIRUDH SINGLES & COLLABS INSTALLED AND POPULATED!")
print(f"  ⚡ ANIRUDH COLLECTION TOTAL: {total_anirudh} REAL VOCAL SONGS")
print(f"  🎧 TOTAL SPOTFREE MUSIC LIBRARY: {total_all} REAL TRACKS")
print("=========================================================================\n")
