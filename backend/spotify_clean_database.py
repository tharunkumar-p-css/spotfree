import os
import re
from pathlib import Path
from database import SessionLocal, engine
import models

models.Base.metadata.create_all(bind=engine)

BASE_DIR = Path(__file__).resolve().parent
MUSIC_DIR = BASE_DIR / ".." / "storage" / "music"

def spotify_clean_database():
    db = SessionLocal()
    songs = db.query(models.Song).all()
    print(f"Analyzing all {len(songs)} tracks in database for Spotify-grade quality & deduplication...")

    seen_signatures = {}
    deleted_duplicates = 0
    updated_records = 0

    for song in songs:
        # Check if file exists physically
        file_path = MUSIC_DIR / song.file_path
        if not file_path.exists():
            db.delete(song)
            deleted_duplicates += 1
            continue

        clean_t = song.title.strip()
        clean_a = song.artist.strip() if song.artist else ""

        # Remove domain tags / website suffixes
        clean_t = re.sub(r'MassTamilan\.[a-z0-9]+', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'MassTamilan\s+[a-z0-9]+', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'MassTamilan', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'5StarMusiQ\.[a-z0-9]+', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'5StarMusiQ', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'Isaimini\.[a-z0-9]+', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'Isaimini', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'Starmusiq\.[a-z0-9]+', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'Starmusiq', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'\b(com|fm|dev|io|net|org|co)\b', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'MusiCStore', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'Official Video Song', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'Video Song', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'Official', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'Full Video', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'4K HD', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'4K', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'HD 720p', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'720p', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'360p', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'128k', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'256k', '', clean_t, flags=re.IGNORECASE)
        clean_t = re.sub(r'\(.*?\)', '', clean_t)
        clean_t = re.sub(r'\[.*?\]', '', clean_t)

        clean_t = clean_t.replace('_', ' ').replace('-', ' - ')
        clean_t = re.sub(r'\s+', ' ', clean_t).strip()
        clean_t = re.sub(r'^[-|\s]+|[-|\s]+$', '', clean_t)

        # Standardize artist
        if "anirudh" in song.file_path.lower() or "anirudh" in clean_t.lower() or "anirudh" in clean_a.lower():
            if "Dhanush" in clean_a or "Dhanush" in song.file_path:
                clean_a = "Dhanush, Anirudh Ravichander"
            elif "Jonita" in clean_a or "Jonita" in song.file_path:
                clean_a = "Anirudh Ravichander, Jonita Gandhi"
            elif "Shilpa Rao" in clean_a:
                clean_a = "Shilpa Rao, Anirudh Ravichander"
            else:
                clean_a = "Anirudh Ravichander"

        elif "ilaiyaraaja" in song.file_path.lower() or "ilaiyaraaja" in clean_t.lower() or "ilaiyaraaja" in clean_a.lower():
            if "SPB" in clean_a or "Balasubrahmanyam" in clean_a:
                clean_a = "Ilaiyaraaja, S.P. Balasubrahmanyam"
            elif "Chithra" in clean_a:
                clean_a = "Ilaiyaraaja, K.S. Chithra"
            elif "Janaki" in clean_a:
                clean_a = "Ilaiyaraaja, S. Janaki"
            else:
                clean_a = "Ilaiyaraaja"

        if not clean_t:
            clean_t = "Tamil Music Track"

        # Unique key for deduplication
        sig = f"{clean_t.lower()}___{clean_a.lower()}"
        if sig in seen_signatures:
            db.delete(song)
            deleted_duplicates += 1
        else:
            seen_signatures[sig] = song.id
            if song.title != clean_t or song.artist != clean_a:
                song.title = clean_t
                song.artist = clean_a
                updated_records += 1

    db.commit()

    total_remaining = db.query(models.Song).count()
    anirudh_count = db.query(models.Song).filter(models.Song.artist.like("%Anirudh%")).count()
    ilaiyaraaja_count = db.query(models.Song).filter(models.Song.artist.like("%Ilaiyaraaja%")).count()
    db.close()

    print(f"\n==================================================================")
    print(f"  SPOTIFY-GRADE DATABASE CLEANUP COMPLETED")
    print(f"==================================================================")
    print(f" Total Remaining Clean Tracks : {total_remaining}")
    print(f" Anirudh Ravichander Hits     : {anirudh_count}")
    print(f" Ilaiyaraaja Classic Hits     : {ilaiyaraaja_count}")
    print(f" Deleted Duplicates/Bad Files : {deleted_duplicates}")
    print(f" Standardized Metadata Count  : {updated_records}")
    print(f"==================================================================\n")

if __name__ == "__main__":
    spotify_clean_database()
