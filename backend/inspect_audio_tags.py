import os
import struct
import re
from pathlib import Path
from database import SessionLocal, engine
import models

BASE_DIR = Path(__file__).resolve().parent
MUSIC_DIR = BASE_DIR / ".." / "storage" / "music"

def get_id3_tags(file_path):
    title = None
    artist = None
    album = None
    try:
        with open(file_path, 'rb') as f:
            header = f.read(10)
            if header.startswith(b'ID3'):
                version = header[3]
                size_bytes = header[6:10]
                size = (size_bytes[0] << 21) | (size_bytes[1] << 14) | (size_bytes[2] << 7) | size_bytes[3]
                tag_data = f.read(size)

                # Parse ID3v2 frames
                idx = 0
                while idx < len(tag_data) - 10:
                    frame_header = tag_data[idx:idx+10]
                    frame_id = frame_header[:4].decode('latin1', errors='ignore')
                    if not frame_id.strip() or frame_id[0] == '\x00':
                        break

                    frame_size = struct.unpack('>I', frame_header[4:8])[0]
                    if frame_size <= 0 or frame_size > len(tag_data) - idx - 10:
                        break

                    frame_content = tag_data[idx+10:idx+10+frame_size]

                    if frame_id in ['TIT2', 'TT2']:  # Song Title
                        encoding = frame_content[0] if len(frame_content) > 0 else 0
                        raw_text = frame_content[1:]
                        if encoding in [1, 2]:
                            txt = raw_text.decode('utf-16', errors='ignore')
                        else:
                            txt = raw_text.decode('latin1', errors='ignore')
                        title = txt.strip('\x00\r\n\t ')

                    elif frame_id in ['TPE1', 'TP1']:  # Artist
                        encoding = frame_content[0] if len(frame_content) > 0 else 0
                        raw_text = frame_content[1:]
                        if encoding in [1, 2]:
                            txt = raw_text.decode('utf-16', errors='ignore')
                        else:
                            txt = raw_text.decode('latin1', errors='ignore')
                        artist = txt.strip('\x00\r\n\t ')

                    idx += 10 + frame_size

            # Check ID3v1 if no ID3v2 title found
            if not title:
                f.seek(-128, 2)
                id3v1 = f.read(128)
                if id3v1.startswith(b'TAG'):
                    v1_title = id3v1[3:33].decode('latin1', errors='ignore').strip('\x00\r\n\t ')
                    v1_artist = id3v1[33:63].decode('latin1', errors='ignore').strip('\x00\r\n\t ')
                    if v1_title:
                        title = v1_title
                    if v1_artist:
                        artist = v1_artist
    except Exception:
        pass
    return title, artist

def clean_filename_to_title(filename):
    # Remove UUID prefix e.g. "0f02d092-b589-4005-a64c-1d250a41e1be_Anirudh_Aathi__.mp3"
    name = re.sub(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}_', '', filename)
    name = re.sub(r'\.mp3$', '', name, flags=re.IGNORECASE)
    name = re.sub(r'\.m4a$', '', name, flags=re.IGNORECASE)
    
    # Strip site tags
    name = re.sub(r'MassTamilan\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'MassTamilan\s+[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'MassTamilan', '', name, flags=re.IGNORECASE)
    name = re.sub(r'5StarMusiQ\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'5StarMusiQ', '', name, flags=re.IGNORECASE)
    name = re.sub(r'Isaimini\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'Isaimini', '', name, flags=re.IGNORECASE)
    name = re.sub(r'Tamilmini\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'Starmusiq\.[a-z0-9]+', '', name, flags=re.IGNORECASE)
    name = re.sub(r'Starmusiq', '', name, flags=re.IGNORECASE)
    name = re.sub(r'MusiCStore', '', name, flags=re.IGNORECASE)
    name = re.sub(r'Video Song', '', name, flags=re.IGNORECASE)
    name = re.sub(r'Official Video Song', '', name, flags=re.IGNORECASE)
    name = re.sub(r'Official', '', name, flags=re.IGNORECASE)
    name = re.sub(r'Full Video', '', name, flags=re.IGNORECASE)
    name = re.sub(r'4K HD', '', name, flags=re.IGNORECASE)
    name = re.sub(r'4K', '', name, flags=re.IGNORECASE)
    name = re.sub(r'HD 720p', '', name, flags=re.IGNORECASE)
    name = re.sub(r'720p', '', name, flags=re.IGNORECASE)
    name = re.sub(r'128k', '', name, flags=re.IGNORECASE)
    name = re.sub(r'256k', '', name, flags=re.IGNORECASE)
    name = re.sub(r'360p', '', name, flags=re.IGNORECASE)
    name = re.sub(r'\(.*?\)', '', name)
    name = re.sub(r'\[.*?\]', '', name)

    name = name.replace('_', ' ').replace('-', ' - ')
    name = re.sub(r'\s+', ' ', name).strip()
    name = re.sub(r'^[-|\s]+|[-|\s]+$', '', name)

    return name

def sync_exact_audio_metadata():
    db = SessionLocal()
    songs = db.query(models.Song).all()
    print(f"Reading exact audio ID3 tags for all {len(songs)} tracks...")

    exact_updated = 0
    for song in songs:
        file_path = MUSIC_DIR / song.file_path
        if file_path.exists():
            id3_title, id3_artist = get_id3_tags(file_path)
            clean_fn_title = clean_filename_to_title(song.file_path)

            final_title = song.title
            final_artist = song.artist

            # If ID3 tag contains valid song title, use exact ID3 title!
            if id3_title and len(id3_title.strip()) > 2 and not id3_title.isdigit():
                clean_id3 = clean_filename_to_title(id3_title)
                if len(clean_id3) > 2:
                    final_title = clean_id3

            # Otherwise, use exact cleaned filename title!
            elif clean_fn_title and len(clean_fn_title) > 2:
                final_title = clean_fn_title

            # Use ID3 artist if valid
            if id3_artist and len(id3_artist.strip()) > 2:
                clean_art = re.sub(r'MassTamilan.*', '', id3_artist, flags=re.IGNORECASE).strip()
                if len(clean_art) > 2:
                    final_artist = clean_art

            # Ensure proper artist credit
            if "Anirudh" in song.file_path or "Anirudh" in final_title:
                if "Anirudh" not in final_artist:
                    final_artist = f"Anirudh Ravichander, {final_artist}"

            song.title = final_title
            song.artist = final_artist
            exact_updated += 1

    db.commit()
    db.close()
    print(f"[SUCCESS] Updated {exact_updated} songs with their EXACT file-level audio metadata!")

if __name__ == "__main__":
    sync_exact_audio_metadata()
