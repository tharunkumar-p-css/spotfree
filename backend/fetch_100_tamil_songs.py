import os
import json
import urllib.request
import urllib.parse
import uuid
import re
from pathlib import Path
from sqlalchemy.orm import Session
from database import SessionLocal, engine
import models

models.Base.metadata.create_all(bind=engine)

BASE_DIR = Path(__file__).resolve().parent
MUSIC_DIR = BASE_DIR / ".." / "storage" / "music"
os.makedirs(MUSIC_DIR, exist_ok=True)

# Search queries for Archive.org
SEARCH_QUERIES = [
    "title:(Tamil) AND mediatype:(audio)",
    "title:(Ilaiyaraaja) AND mediatype:(audio)",
    "title:(AR Rahman) AND mediatype:(audio)",
    "title:(Anirudh) AND mediatype:(audio)",
    "title:(Harris Jayaraj) AND mediatype:(audio)",
    "title:(Yuvan) AND mediatype:(audio)",
    "title:(Vijay Hits) AND mediatype:(audio)",
    "title:(Tamil Songs) AND mediatype:(audio)"
]

HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}

def clean_song_name(raw_name):
    """Clean filename into title and artist."""
    name = raw_name.replace('.mp3', '').replace('_', ' ').replace('-', ' - ')
    # Remove metadata noise
    name = re.sub(r'\(.*?\)', '', name)
    name = re.sub(r'\[.*?\]', '', name)
    name = re.sub(r'\s+', ' ', name).strip()
    return name

def fetch_archive_items(query, rows=15):
    encoded_q = urllib.parse.quote(query)
    url = f"https://archive.org/advancedsearch.php?q={encoded_q}&fl[]=identifier,title,creator&rows={rows}&output=json"
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode('utf-8'))
            return data.get('response', {}).get('docs', [])
    except Exception as e:
        print(f"Error fetching search query '{query}': {e}")
        return []

def get_item_files(identifier):
    url = f"https://archive.org/metadata/{identifier}/files"
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode('utf-8'))
            files = data.get('result', [])
            mp3_files = [f for f in files if isinstance(f, dict) and f.get('name', '').endswith('.mp3') and f.get('size', 0) > 1000000]
            return mp3_files
    except Exception as e:
        print(f"Error getting files for item {identifier}: {e}")
        return []

def main():
    db: Session = SessionLocal()
    print("Collecting 100+ Tamil songs from Archive.org datasets...")

    items = []
    seen_ids = set()
    for q in SEARCH_QUERIES:
        docs = fetch_archive_items(q, rows=20)
        for doc in docs:
            item_id = doc.get('identifier')
            if item_id and item_id not in seen_ids:
                seen_ids.add(item_id)
                items.append(doc)

    print(f"Found {len(items)} Tamil audio collections on Archive.org. Scanning track files...")

    all_tracks = []
    for item in items:
        identifier = item.get('identifier')
        creator = item.get('creator', 'Tamil Artists')
        files = get_item_files(identifier)
        for f in files:
            file_name = f.get('name')
            title = f.get('title') or clean_song_name(file_name)
            artist = f.get('artist') or f.get('creator') or creator
            
            # Normalize title & artist
            if not title or len(title) < 3:
                title = clean_song_name(file_name)
            if not artist or len(artist) < 2:
                artist = "Tamil Hit Artist"

            download_url = f"https://archive.org/download/{identifier}/{urllib.parse.quote(file_name)}"
            
            all_tracks.append({
                "title": title,
                "artist": artist,
                "url": download_url,
                "file_name": file_name,
                "identifier": identifier
            })
            if len(all_tracks) >= 120:
                break
        if len(all_tracks) >= 120:
            break

    print(f"Discovered {len(all_tracks)} Tamil songs! Registering tracks...")

    download_count = 0
    for idx, track in enumerate(all_tracks, 1):
        # Check if already in DB
        existing = db.query(models.Song).filter(models.Song.title == track["title"]).first()
        if existing:
            continue

        safe_title = re.sub(r'[^a-zA-Z0-9]', '_', track['title'])[:40]
        unique_name = f"{uuid.uuid4()}_{safe_title}.mp3"
        target_path = MUSIC_DIR / unique_name

        try:
            print(f"[{idx}/{len(all_tracks)}] Downloading Tamil Song: {track['title']} ({track['artist']})...")
            req = urllib.request.Request(track["url"], headers=HEADERS)
            with urllib.request.urlopen(req, timeout=45) as response, open(target_path, 'wb') as out_file:
                out_file.write(response.read())
            
            song = models.Song(
                title=track["title"],
                artist=track["artist"],
                file_path=unique_name
            )
            db.add(song)
            db.commit()
            download_count += 1
            print(f"✓ Success: {track['title']}")
        except Exception as e:
            print(f"✗ Skipping track {track['title']}: {e}")

    db.close()
    print(f"Done! Successfully populated {download_count} new Tamil songs into SpotFree library!")

if __name__ == "__main__":
    main()
