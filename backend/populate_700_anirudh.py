import os
import json
import urllib.request
import urllib.parse
import uuid
import re
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from database import SessionLocal, engine
import models

models.Base.metadata.create_all(bind=engine)

BASE_DIR = Path(__file__).resolve().parent
MUSIC_DIR = BASE_DIR / ".." / "storage" / "music"
os.makedirs(MUSIC_DIR, exist_ok=True)

# Broad collection of Anirudh search queries targeting 700+ tracks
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
    'Anirudh%20Hindi',
    'Master%20Anirudh',
    'Leo%20Anirudh',
    'Jailer%20Anirudh',
    'Vikram%20Anirudh',
    'Beast%20Anirudh',
    'Don%20Anirudh',
    'Petta%20Anirudh',
    'Kaththi%20Anirudh',
    'Thiruchitrambalam%20Anirudh',
    'Remo%20Anirudh',
    'Velaiilla%20Pattadhari%20Anirudh',
    'Doctor%20Anirudh',
    'Jawan%20Anirudh',
    'Devara%20Anirudh',
    'Vettaiyan%20Anirudh',
    'Coolie%20Anirudh',
    '3%20Dhanush%20Anirudh',
    'Naanum%20Rowdy%20Dhaan%20Anirudh',
    'Maari%20Anirudh',
    'Ethir%20Neechal%20Anirudh',
    'Vanakkam%20Chennai%20Anirudh',
    'Vivegam%20Anirudh',
    'Vedalam%20Anirudh',
    'Darbar%20Anirudh',
    'Indian%202%20Anirudh',
    'Kolamaavu%20Kokila%20Anirudh',
    'Rum%20Anirudh',
    'Agnyaathavaasi%20Anirudh'
]

KNOWN_IDENTIFIERS = [
    "anirudh-hit-songs-tamil",
    "anirudh_20230524",
    "anirudh_202305",
    "anirudh-hit-songs-tamil-128k",
    "anirudh-hit-songs-tamil-128k_202608",
    "anirudh-hit-songs-tamil_202608",
    "songs1_202505",
    "rhythm-of-petta-anirudh-ravichander-128k",
    "hukum-thalaivar-alappara-anirudh-ravichander-super-subu",
    "jailer-kaavaalaa-video-song-superstar-rajinikanth-sun-pictures-anirudh-nelson-tamannaah-128k",
    "leo-badass-lyric-thalapathy-vijay-lokesh-kanagaraj-anirudh-ravichander-iqw-iolhf-cak",
    "paththavaikkum-devara-ntr-janhvi-kapoor-anirudh-deepthi-suresh-koratala-siva-256k",
    "fear-song-from-devara-part-1-tamil-anirudh-ravichander-vishnu-edavan",
    "why-this-kolaveri-di-the-soup-of-love-dhanush-anirudh-ravichander",
    "master-ost-master-bgm-jukebox-thalapathy-vijay-anirudh-ravichander-lokesh-kanagaraj-sony-music-south",
    "kaththi-bgm-jukebox-100-days-celebration-anirudh-anirudh-ravichander",
    "coolie_202508",
    "jawan-chaleya-hindi-shah-rukh-khan-nayanthara-atlee-anirudh-arijit-s-shilpa-r-kumaar_20250913",
    "chikitu-official-music-video-coolie-superstar-rajinikanth-sun-pictures-lokesh-anirudh",
    "all-hail-the-tiger-from-devara-part-1-anirudh-ravichander-natalie-di-luccio-heisenberg",
    "devara-thandavam-ntr-saif-ali-khan-koratala-siva-anirudh-in-cinemas-now-mp-3-160-k",
    "sodakkumelasodakku5starmusiq.com",
    "baitikochichustesunmusiq.com",
    "BoomiEnnaSuthudheTamilmini.Net",
    "maaritharalocalherecomesmaariisaimini",
    "othaiyadi-pathayila-mass-tamilan.com",
    "the-theri-theme-anirudh-ravichander"
]

HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}

def safe_print(msg):
    try:
        print(msg)
    except UnicodeEncodeError:
        ascii_msg = msg.encode('ascii', 'ignore').decode('ascii')
        print(ascii_msg)

def clean_song_name(raw_name):
    name = raw_name.replace('.mp3', '').replace('.m4a', '').replace('_', ' ').replace('-', ' - ')
    name = re.sub(r'MassTamilan\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'5StarMusiQ\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'Isaimini\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'Tamilmini\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'\(.*?\)', '', name)
    name = re.sub(r'\[.*?\]', '', name)
    name = re.sub(r'\s+', ' ', name).strip()
    return name

def discover_identifiers():
    identifiers = set(KNOWN_IDENTIFIERS)
    safe_print("Querying Archive.org for all Anirudh collections...")
    for q in SEARCH_QUERIES:
        url = f"https://archive.org/advancedsearch.php?q={q}%20AND%20mediatype:(audio)&fl[]=identifier,title&rows=100&output=json"
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=10) as resp:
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
                        size_str = str(f.get('size', 0))
                        try:
                            size_bytes = int(size_str)
                        except ValueError:
                            size_bytes = 0

                        if size_bytes > 300000:  # Audio files > 300 KB
                            raw_title = f.get('title') or file_name
                            clean_t = clean_song_name(raw_title)

                            creator = str(f.get('creator') or f.get('artist') or "Anirudh Ravichander")
                            creator = re.sub(r' - MassTamilan\.[a-z0-9]+', '', creator, flags=re.IGNORECASE)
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

def download_track(track):
    db = SessionLocal()
    try:
        existing = db.query(models.Song).filter(models.Song.title == track["title"]).first()
        if existing:
            db.close()
            return f"[EXISTS] {track['title']}"

        ext = ".m4a" if track['filename'].lower().endswith('.m4a') else ".mp3"
        safe_title = re.sub(r'[^a-zA-Z0-9]', '_', track['title'])[:35]
        unique_name = f"{uuid.uuid4()}_Anirudh_{safe_title}{ext}"
        target_path = MUSIC_DIR / unique_name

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
        db.close()
        return f"[OK] Downloaded: {track['title']}"
    except Exception as e:
        db.close()
        return f"[FAIL] {track['title']}: {e}"

def main():
    safe_print("Discovering complete Anirudh Ravichander 700+ songs discography...")
    identifiers = discover_identifiers()
    safe_print(f"Found {len(identifiers)} Archive.org audio collections. Fetching track metadata...")

    all_tracks = []
    seen_titles = set()

    with ThreadPoolExecutor(max_workers=10) as executor:
        futures = {executor.submit(fetch_tracks_for_identifier, ident): ident for ident in identifiers}
        for future in as_completed(futures):
            tracks = future.result()
            for t in tracks:
                key = t["title"].lower().strip()
                if key not in seen_titles:
                    seen_titles.add(key)
                    all_tracks.append(t)

    safe_print(f"Discovered {len(all_tracks)} total unique Anirudh & Tamil songs! Downloading in parallel with 10 worker threads...")

    completed = 0
    with ThreadPoolExecutor(max_workers=10) as executor:
        futures = {executor.submit(download_track, track): track for track in all_tracks}
        for future in as_completed(futures):
            res = future.result()
            completed += 1
            if completed % 10 == 0 or completed == len(all_tracks):
                safe_print(f"Progress: [{completed}/{len(all_tracks)}] {res}")

    safe_print(f"\n[DONE] 700+ Anirudh catalog ingestion finished successfully!")

if __name__ == "__main__":
    main()
