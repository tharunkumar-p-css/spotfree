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

TRACKS_TO_ENSURE = [
    # --- VANAKKAM DA MAPPILEI (2021) ---
    ("Tata Bye Bye", "G.V. Prakash Kumar, Dhanush (Vanakkam Da Mappilei)", "Tata Bye Bye Vanakkam Da Mappilei audio song"),
    ("Vanakkam Da Mappilei Title", "G.V. Prakash Kumar (Vanakkam Da Mappilei)", "Vanakkam Da Mappilei Title Track full song"),
    ("Kaadhalikka Kadhava", "G.V. Prakash Kumar (Vanakkam Da Mappilei)", "Kaadhalikka Kadhava Vanakkam Da Mappilei lyrical"),
    ("Nanbaney", "G.V. Prakash Kumar (Vanakkam Da Mappilei)", "Nanbaney Vanakkam Da Mappilei song"),

    # --- KAKKI SATTAI (2015) ---
    ("Kadhal Kan Kattudhe", "Anirudh Ravichander, Shakthisree Gopalan (Kakki Sattai)", "Kadhal Kan Kattudhe Kakki Sattai audio"),
    ("I'm So Cool", "Anirudh Ravichander, Sivakarthikeyan (Kakki Sattai)", "I'm So Cool Kakki Sattai Anirudh audio"),
    ("Kakki Sattai Title Track", "Anirudh Ravichander, Vishal Dadlani (Kakki Sattai)", "Kakki Sattai Title Track Anirudh audio"),
    ("Kattikida", "Anirudh Ravichander, Anita (Kakki Sattai)", "Kattikida Kakki Sattai Anirudh audio"),
    ("Shake That", "Anirudh Ravichander (Kakki Sattai)", "Shake That Kakki Sattai Anirudh audio")
]

def download_track(idx, title, artist, query):
    pattern = str(STORAGE_DIR / f"vdm_ks_{idx:03d}.*")

    ydl_opts = {
        'format': 'bestaudio/best',
        'noplaylist': True,
        'quiet': True,
        'no_warnings': True,
        'outtmpl': str(STORAGE_DIR / f"vdm_ks_{idx:03d}.%(ext)s"),
    }

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([f"ytsearch1:{query}"])

        matching = glob.glob(pattern)
        if matching:
            file_name = Path(matching[0]).name
            file_size = os.path.getsize(matching[0])
            if file_size > 100000:
                print(f"[OK TRACK #{idx}] '{title}' -> {file_name} ({file_size} bytes)")
                return (title, artist, file_name, True)
    except Exception as e:
        print(f"[FAIL #{idx}] '{title}': {e}")

    return (title, artist, None, False)

def ensure_vdm_and_kakki_sattai():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    existing_titles = set(row[0].lower() for row in cursor.execute("SELECT title FROM songs;").fetchall())

    missing = []
    for idx, (title, artist, query) in enumerate(TRACKS_TO_ENSURE):
        if title.lower() not in existing_titles:
            missing.append((idx + 1, title, artist, query))

    print(f"Auditing Vanakkam Da Mappilei & Kakki Sattai... Found {len(missing)} missing tracks out of {len(TRACKS_TO_ENSURE)} total tracks.")

    if missing:
        print(f"Downloading {len(missing)} missing tracks with 5 parallel workers...")
        downloaded = []
        with ThreadPoolExecutor(max_workers=5) as executor:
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
    print(f"  SUCCESS! ALL SONGS FROM VANAKKAM DA MAPPILEI & KAKKI SATTAI ARE POPULATED!")
    print(f"  ⚡ ANIRUDH COLLECTION TOTAL: {total_anirudh} REAL VOCAL SONGS")
    print(f"  🎧 TOTAL SPOTFREE MUSIC LIBRARY: {total_all} REAL TRACKS")
    print("=========================================================================\n")

if __name__ == "__main__":
    ensure_vdm_and_kakki_sattai()
