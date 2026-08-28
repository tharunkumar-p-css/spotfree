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

# Broad collection of Anirudh identifiers and search terms
ANIRUDH_COLLECTIONS = [
    "anirudh_20230524",
    "anirudh_202305",
    "anirudh-hit-songs-tamil-2-gkomfckrew",
    "rhythm-of-petta-anirudh-ravichander-128k",
    "hukum-thalaivar-alappara-anirudh-ravichander-super-subu",
    "jailer-kaavaalaa-video-song-superstar-rajinikanth-sun-pictures-anirudh-nelson-tamannaah-128k",
    "leo-badass-lyric-thalapathy-vijay-lokesh-kanagaraj-anirudh-ravichander-iqw-iolhf-cak",
    "paththavaikkum-devara-ntr-janhvi-kapoor-anirudh-deepthi-suresh-koratala-siva-256k",
    "why-this-kolaveri-di-the-soup-of-love-dhanush-anirudh-ravichander",
    "fear-song-from-devara-part-1-tamil-anirudh-ravichander-vishnu-edavan",
    "all-hail-the-tiger-from-devara-part-1-anirudh-ravichander-natalie-di-luccio-heisenberg",
    "the-theri-theme-anirudh-ravichander",
    "master-ost-master-bgm-jukebox-thalapathy-vijay-anirudh-ravichander-lokesh-kanagaraj-sony-music-south",
    "kaththi-bgm-jukebox-100-days-celebration-anirudh-anirudh-ravichander",
    "coolie_202508",
    "jawan-chaleya-hindi-shah-rukh-khan-nayanthara-atlee-anirudh-arijit-s-shilpa-r-kumaar_20250913"
]

SEARCH_QUERIES = [
    'Anirudh%20AND%20mediatype:(audio)',
    'Anirudh%20Ravichander%20AND%20mediatype:(audio)',
    'Master%20Anirudh%20AND%20mediatype:(audio)',
    'Leo%20Anirudh%20AND%20mediatype:(audio)',
    'Jailer%20Anirudh%20AND%20mediatype:(audio)',
    'Vikram%20Anirudh%20AND%20mediatype:(audio)',
    'Beast%20Anirudh%20AND%20mediatype:(audio)',
    'Don%20Anirudh%20AND%20mediatype:(audio)',
    'Petta%20Anirudh%20AND%20mediatype:(audio)',
    'Kaththi%20Anirudh%20AND%20mediatype:(audio)',
    'Thiruchitrambalam%20Anirudh%20AND%20mediatype:(audio)',
    'Remo%20Anirudh%20AND%20mediatype:(audio)',
    'Velaiilla%20Pattadhari%20Anirudh%20AND%20mediatype:(audio)',
    'Doctor%20Anirudh%20AND%20mediatype:(audio)',
    'Jawan%20Anirudh%20AND%20mediatype:(audio)'
]

HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}

def clean_song_name(raw_name):
    name = raw_name.replace('.mp3', '').replace('_', ' ').replace('-', ' - ')
    name = re.sub(r'MassTamilan\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'5StarMusiQ\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'Isaimini\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'\(.*?\)', '', name)
    name = re.sub(r'\[.*?\]', '', name)
    name = re.sub(r'\s+', ' ', name).strip()
    return name

def discover_additional_identifiers():
    identifiers = set(ANIRUDH_COLLECTIONS)
    for q in SEARCH_QUERIES:
        url = f"https://archive.org/advancedsearch.php?q={q}&fl[]=identifier,title&rows=25&output=json"
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read().decode('utf-8'))
                docs = data.get('response', {}).get('docs', [])
                for d in docs:
                    ident = d.get('identifier')
                    title = d.get('title', '').lower()
                    if ident and ('anirudh' in ident.lower() or 'anirudh' in title or 'tamil' in title or 'devara' in title or 'jawan' in title or 'jailer' in title or 'leo' in title or 'vikram' in title):
                        identifiers.add(ident)
        except Exception as e:
            pass
    return list(identifiers)

def fetch_anirudh_tracks():
    all_tracks = []
    seen_titles = set()
    identifiers = discover_additional_identifiers()
    print(f"Found {len(identifiers)} Anirudh collections/items on Archive.org...")

    for identifier in identifiers:
        url = f"https://archive.org/metadata/{identifier}"
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.loads(resp.read().decode('utf-8'))
                files = data.get('files', [])
                for f in files:
                    if isinstance(f, dict) and f.get('name', '').lower().endswith('.mp3'):
                        size_str = str(f.get('size', 0))
                        try:
                            size_bytes = int(size_str)
                        except ValueError:
                            size_bytes = 0

                        if size_bytes > 500000:  # Must be > 500 KB to avoid dummy files
                            file_name = f.get('name')
                            raw_title = f.get('title') or file_name
                            clean_t = clean_song_name(raw_title)

                            artist = f.get('creator') or f.get('artist') or "Anirudh Ravichander"
                            artist = re.sub(r' - MassTamilan\.[a-z0-9]+', '', str(artist), flags=re.IGNORECASE)
                            if "Anirudh" not in artist:
                                artist = f"Anirudh Ravichander, {artist}"

                            title_key = clean_t.lower().strip()
                            if title_key not in seen_titles and len(clean_t) > 2:
                                seen_titles.add(title_key)
                                download_url = f"https://archive.org/download/{identifier}/{urllib.parse.quote(file_name)}"
                                all_tracks.append({
                                    "title": clean_t,
                                    "artist": artist,
                                    "url": download_url,
                                    "filename": file_name
                                })
        except Exception as e:
            pass

    return all_tracks

def download_track(track):
    db = SessionLocal()
    try:
        existing = db.query(models.Song).filter(models.Song.title == track["title"]).first()
        if existing:
            db.close()
            return f"[EXISTS] {track['title']}"

        safe_title = re.sub(r'[^a-zA-Z0-9]', '_', track['title'])[:35]
        unique_name = f"{uuid.uuid4()}_Anirudh_{safe_title}.mp3"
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
    print("Searching Archive.org for complete Anirudh Ravichander catalog...")
    tracks = fetch_anirudh_tracks()
    print(f"Found {len(tracks)} unique Anirudh Ravichander songs! Downloading in parallel with 6 worker threads...")

    completed = 0
    with ThreadPoolExecutor(max_workers=6) as executor:
        futures = {executor.submit(download_track, track): track for track in tracks}
        for future in as_completed(futures):
            res = future.result()
            completed += 1
            print(f"[{completed}/{len(tracks)}] {res}")

    print(f"\n[DONE] Anirudh Ravichander complete catalog download finished!")

if __name__ == "__main__":
    main()
