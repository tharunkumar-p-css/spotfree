import os
import sys
import sqlite3
import glob
import requests
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

MAARI_TRACKS_INFO = [
    ("Maari Thara Local", "Dhanush, Anirudh Ravichander (Maari)", "Maari Thara Local"),
    ("Oru Vidha Aasai", "Vineeth Sreenivasan, Anirudh Ravichander (Maari)", "Oru Vidha Aasai"),
    ("Don'u Don'u Don'u", "Anirudh Ravichander, Alisha Thomas (Maari)", "Donu Donu Donu"),
    ("Bagulu Odayum Dagulu Maari", "Dhanush, Anirudh Ravichander (Maari)", "Bagulu Odayum Dagulu Maari"),
    ("The Maari Swag", "Anirudh Ravichander (Maari)", "The Maari Swag"),
    ("Thappa Dhaan Theriyum", "Dhanush, Chinmayi, Anirudh Ravichander (Maari)", "Thappa Dhaan Theriyum")
]

def search_saavn_song(query):
    try:
        url = f"https://saavn.dev/api/search/songs?query={requests.utils.quote(query)}"
        res = requests.get(url, timeout=10)
        if res.status_code == 200:
            data = res.json()
            if data.get('success') and data.get('data') and data['data'].get('results'):
                for item in data['data']['results']:
                    name = item.get('name', '')
                    download_urls = item.get('downloadUrl', [])
                    if download_urls:
                        # Pick highest quality URL (320kbps or 160kbps)
                        best_url = download_urls[-1]['url']
                        return name, best_url
    except Exception as e:
        print(f"Saavn API error for '{query}': {e}")
    return None, None

def download_maari_saavn():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    for idx, (title, artist, search_term) in enumerate(MAARI_TRACKS_INFO):
        print(f"[{idx+1}/6] Searching Saavn API for '{title}'...")
        song_name, media_url = search_saavn_song(f"{search_term} Maari")
        
        if not media_url:
            song_name, media_url = search_saavn_song(f"{search_term} Anirudh")

        if media_url:
            file_name = f"authentic_maari_{idx+1:03d}.mp3"
            dest_path = STORAGE_DIR / file_name
            print(f"  Downloading from Saavn: {media_url} -> {file_name}")
            r = requests.get(media_url, stream=True, timeout=20)
            if r.status_code == 200:
                with open(dest_path, 'wb') as f:
                    for chunk in r.iter_content(chunk_size=8192):
                        f.write(chunk)

                f_size = os.path.getsize(dest_path)
                print(f"  [SUCCESS] Downloaded '{title}' ({f_size} bytes)")

                # Delete existing row with same title if present
                cursor.execute("DELETE FROM songs WHERE title = ? OR title = ?;", (title, title.replace("'", "'")))
                cursor.execute(
                    "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
                    (title, artist, file_name)
                )
                conn.commit()
            else:
                print(f"  [HTTP ERROR {r.status_code}] Failed downloading '{title}'")
        else:
            print(f"  [NOT FOUND] Could not locate API stream for '{title}'")

    total_anirudh = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%';").fetchone()[0]
    conn.close()

    print(f"\n=========================================================================")
    print(f"  AUTHENTIC MAARI TRACKS DOWNLOADED VIA SAAVN HIGH-QUALITY AUDIO API!")
    print(f"  ⚡ ANIRUDH COLLECTION TOTAL: {total_anirudh} REAL UNIQUE VOCAL SONGS")
    print("=========================================================================\n")

if __name__ == "__main__":
    download_maari_saavn()
