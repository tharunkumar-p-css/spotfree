import os
import json
import urllib.request
import urllib.parse
import uuid
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from database import SessionLocal, engine
import models

models.Base.metadata.create_all(bind=engine)

BASE_DIR = Path(__file__).resolve().parent
MUSIC_DIR = BASE_DIR / ".." / "storage" / "music"
os.makedirs(MUSIC_DIR, exist_ok=True)

# High-quality Tamil Collections on Archive.org
ARCHIVE_COLLECTIONS = [
    "voice-of-ilaiyaraaja-love-songs",
    "spidey-ilaiyaraaja",
    "rain-songs-of-ilaiyaraaja-vol.-01",
    "rain-songs-of-ilaiyaraaja-vol.-02",
    "anirudh-hit-songs-tamil",
    "anirudh-ravichander-latest-blockbuster-hits-jukebox-happy-birthday-anirudhravich",
    "harris-jayaraj-hits-all-time-magic-super-hit-songs-hearts-of-harris-jayaraj-mp-3-160-k",
    "harris-jayaraj-mass-hits-harris-jayaraj-all-time-mass-hits-senthilofficialyt-harrisjayaraj",
    "vijay-and-trisha-hits-audio-tamil-songs-jukebox-music-stream-8cp-ti-1-h-3d-qo",
    "golden-hits-of-all-time-evergreen-romantic-hits-jukebox-tamil-songs-192_202607",
    "ilaiyaraaja-unreleased-isaignaniyin-innisai-geethangal",
    "AlaigalOyvathillai"
]

HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}

def clean_song_name(raw_name):
    name = raw_name.replace('.mp3', '').replace('_', ' ').replace('-', ' - ')
    name = re.sub(r'\(.*?\)', '', name)
    name = re.sub(r'\[.*?\]', '', name)
    name = re.sub(r'\s+', ' ', name).strip()
    return name

def fetch_files_from_identifier(identifier):
    url = f"https://archive.org/metadata/{identifier}"
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.loads(resp.read().decode('utf-8'))
            files = data.get('files', [])
            mp3_list = []
            for f in files:
                if isinstance(f, dict) and f.get('name', '').lower().endswith('.mp3'):
                    size_str = str(f.get('size', 0))
                    try:
                        size_bytes = int(size_str)
                    except ValueError:
                        size_bytes = 0

                    if size_bytes > 500000:
                        name = f.get('name')
                        title = f.get('title') or clean_song_name(name)
                        artist = f.get('artist') or f.get('creator') or "Tamil Hits"
                        download_url = f"https://archive.org/download/{identifier}/{urllib.parse.quote(name)}"
                        mp3_list.append({
                            "title": title,
                            "artist": artist,
                            "url": download_url,
                            "filename": name
                        })
            return mp3_list
    except Exception as e:
        print(f"Error fetching metadata for {identifier}: {e}")
        return []

def download_and_save_track(track):
    db = SessionLocal()
    try:
        existing = db.query(models.Song).filter(models.Song.title == track["title"]).first()
        if existing:
            db.close()
            return f"[EXISTS] {track['title']}"

        safe_title = re.sub(r'[^a-zA-Z0-9]', '_', track['title'])[:35]
        unique_name = f"{uuid.uuid4()}_{safe_title}.mp3"
        target_path = MUSIC_DIR / unique_name

        req = urllib.request.Request(track["url"], headers=HEADERS)
        with urllib.request.urlopen(req, timeout=60) as response, open(target_path, 'wb') as out_file:
            out_file.write(response.read())

        song = models.Song(
            title=track["title"],
            artist=track["artist"],
            file_path=unique_name
        )
        db.add(song)
        db.commit()
        db.close()
        return f"[OK] Downloaded: {track['title']}"
    except Exception as e:
        db.close()
        return f"[FAIL] {track['title']}: {e}"

def main():
    print("Starting high-speed parallel Tamil song library download...")

    all_tracks = []
    seen_titles = set()

    for item_id in ARCHIVE_COLLECTIONS:
        tracks = fetch_files_from_identifier(item_id)
        for t in tracks:
            title_key = t["title"].lower().strip()
            if title_key not in seen_titles and len(t["title"]) > 2:
                seen_titles.add(title_key)
                all_tracks.append(t)

    print(f"Discovered {len(all_tracks)} unique Tamil song tracks! Downloading concurrently with 6 parallel threads...")

    completed = 0
    with ThreadPoolExecutor(max_workers=6) as executor:
        futures = {executor.submit(download_and_save_track, track): track for track in all_tracks}
        for future in as_completed(futures):
            res = future.result()
            completed += 1
            print(f"[{completed}/{len(all_tracks)}] {res}")

    print(f"\n[DONE] Finished processing all {len(all_tracks)} Tamil songs!")

if __name__ == "__main__":
    main()
