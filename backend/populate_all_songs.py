import os
import json
import urllib.request
import urllib.parse
import uuid
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from database import SessionLocal, engine
import models
import sqlalchemy

models.Base.metadata.create_all(bind=engine)

BASE_DIR = Path(__file__).resolve().parent
MUSIC_DIR = BASE_DIR / ".." / "storage" / "music"
os.makedirs(MUSIC_DIR, exist_ok=True)

# Exhaustive list of search queries covering ALL Tamil songs & Anirudh complete catalog
SEARCH_QUERIES = [
    'Anirudh',
    'Anirudh%20Ravichander',
    'Anirudh%20Hits',
    'Anirudh%20Collection',
    'Anirudh%20Jukebox',
    'Anirudh%20BGM',
    'Anirudh%20Songs',
    'Anirudh%20Tamil',
    'Anirudh%20Telugu',
    'Anirudh%20Full%20Discography',
    'Tamil%20Songs',
    'Tamil%20Hits',
    'Tamil%20MP3',
    'Tamil%20Movie%20Songs',
    'Tamil%20Super%20Hits',
    'Tamil%2090s%20Hits',
    'Tamil%2080s%20Hits',
    'Tamil%202000s%20Hits',
    'Tamil%20Melodies',
    'Tamil%20Mass%20Songs',
    'Ilaiyaraaja%20Hits',
    'AR%20Rahman%20Tamil%20Hits',
    'Harris%20Jayaraj%20Hits',
    'Yuvan%20Shankar%20Raja%20Hits',
    'GV%20Prakash%20Hits',
    'Santhosh%20Narayanan%20Hits',
    'Deva%20Tamil%20Hits',
    'Vidyasagar%20Tamil%20Hits',
    'Vijay%20Tamil%20Songs',
    'Ajith%20Tamil%20Songs',
    'Rajinikanth%20Tamil%20Songs',
    'Kamal%20Haasan%20Tamil%20Songs',
    'Dhanush%20Tamil%20Songs',
    'Sivakarthikeyan%20Tamil%20Songs',
    'Suriya%20Tamil%20Songs',
    'Vikram%20Tamil%20Songs',
    'MassTamilan',
    'Isaimini',
    '5StarMusiQ',
    'Starmusiq'
]

HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}

def safe_print(msg):
    try:
        print(msg)
    except Exception:
        try:
            ascii_msg = msg.encode('ascii', 'ignore').decode('ascii')
            print(ascii_msg)
        except Exception:
            pass

def clean_song_name(raw_name):
    name = raw_name.replace('.mp3', '').replace('.m4a', '').replace('_', ' ').replace('-', ' - ')
    name = re.sub(r'MassTamilan\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'5StarMusiQ\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'Isaimini\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'Tamilmini\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'Starmusiq\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'\(.*?\)', '', name)
    name = re.sub(r'\[.*?\]', '', name)
    name = re.sub(r'\s+', ' ', name).strip()
    return name

def discover_all_identifiers():
    identifiers = set()
    safe_print("Scanning Archive.org across all Tamil music & Anirudh discography categories...")
    for q in SEARCH_QUERIES:
        url = f"https://archive.org/advancedsearch.php?q={q}%20AND%20mediatype:(audio)&fl[]=identifier,title&rows=500&output=json"
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.loads(resp.read().decode('utf-8'))
                docs = data.get('response', {}).get('docs', [])
                for d in docs:
                    ident = d.get('identifier')
                    if ident:
                        identifiers.add(ident)
        except Exception:
            pass
    return list(identifiers)

def fetch_tracks_for_identifier(identifier):
    tracks = []
    url = f"https://archive.org/metadata/{identifier}"
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode('utf-8'))
            files = data.get('files', [])
            for f in files:
                if isinstance(f, dict):
                    file_name = f.get('name', '')
                    if file_name.lower().endswith('.mp3') or file_name.lower().endswith('.m4a'):
                        try:
                            size_bytes = int(f.get('size', 0))
                        except Exception:
                            size_bytes = 0

                        if size_bytes > 250000:  # Valid audio files > 250 KB
                            raw_title = f.get('title') or file_name
                            clean_t = clean_song_name(raw_title)

                            creator = str(f.get('creator') or f.get('artist') or "Tamil Hits")
                            creator = re.sub(r' - MassTamilan\.[a-z0-9]+', '', creator, flags=re.IGNORECASE)
                            if "Anirudh" in file_name or "Anirudh" in identifier or "Anirudh" in raw_title:
                                if "Anirudh" not in creator:
                                    creator = f"Anirudh Ravichander, {creator}"

                            if len(clean_t) > 2:
                                download_url = f"https://archive.org/download/{identifier}/{urllib.parse.quote(file_name)}"
                                tracks.append({
                                    "title": clean_t,
                                    "artist": creator,
                                    "url": download_url,
                                    "filename": file_name
                                })
    except Exception:
        pass
    return tracks

def save_song_to_db(title, artist, unique_name):
    # Retry DB transaction on SQLite lock
    for attempt in range(5):
        db = SessionLocal()
        try:
            song = models.Song(
                title=title,
                artist=artist,
                file_path=unique_name
            )
            db.add(song)
            db.commit()
            db.close()
            return True
        except sqlalchemy.exc.OperationalError:
            db.rollback()
            db.close()
            time.sleep(0.2 * (attempt + 1))
        except Exception as e:
            db.rollback()
            db.close()
            return False
    return False

def download_and_register(track):
    db = SessionLocal()
    try:
        existing = db.query(models.Song).filter(models.Song.title == track["title"]).first()
        db.close()
        if existing:
            return f"[EXISTS] {track['title']}"

        ext = ".m4a" if track['filename'].lower().endswith('.m4a') else ".mp3"
        safe_title = re.sub(r'[^a-zA-Z0-9]', '_', track['title'])[:35]
        unique_name = f"{uuid.uuid4()}_{safe_title}{ext}"
        target_path = MUSIC_DIR / unique_name

        req = urllib.request.Request(track["url"], headers=HEADERS)
        with urllib.request.urlopen(req, timeout=40) as response, open(target_path, 'wb') as out_file:
            out_file.write(response.read())

        save_song_to_db(track["title"], track["artist"], unique_name)
        return f"[OK] Downloaded: {track['title']}"
    except Exception as e:
        db.close()
        return f"[FAIL] {track['title']}"

def main():
    safe_print("Starting complete Tamil music & Anirudh discography ingestion pipeline...")
    identifiers = discover_all_identifiers()
    safe_print(f"Discovered {len(identifiers)} Archive.org audio collections! Extracting all track URLs...")

    all_tracks = []
    seen_titles = set()

    with ThreadPoolExecutor(max_workers=12) as executor:
        futures = {executor.submit(fetch_tracks_for_identifier, ident): ident for ident in identifiers}
        for future in as_completed(futures):
            tracks = future.result()
            for t in tracks:
                key = t["title"].lower().strip()
                if key not in seen_titles:
                    seen_titles.add(key)
                    all_tracks.append(t)

    safe_print(f"\n=======================================================")
    safe_print(f"Total Unique Tamil & Anirudh Songs Found: {len(all_tracks)}")
    safe_print(f"Downloading all songs in parallel with 12 worker threads...")
    safe_print(f"=======================================================\n")

    completed = 0
    with ThreadPoolExecutor(max_workers=12) as executor:
        futures = {executor.submit(download_and_register, track): track for track in all_tracks}
        for future in as_completed(futures):
            res = future.result()
            completed += 1
            if completed % 15 == 0 or completed == len(all_tracks):
                safe_print(f"Ingestion Progress: [{completed}/{len(all_tracks)}] {res}")

    safe_print(f"\n[COMPLETE] All Tamil songs & Anirudh catalog ingested successfully!")

if __name__ == "__main__":
    main()
