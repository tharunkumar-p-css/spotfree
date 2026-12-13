import os
import sqlite3
from pathlib import Path
import yt_dlp

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

SONG_TITLE = "Arabu Naade"
SONG_ARTIST = "Yuvan Shankar Raja, Haricharan (Thottal Poo Malarum)"
SEARCH_QUERY = "Arabu Naade Thottal Poo Malarum Yuvan Shankar Raja original audio song"
FILE_PREFIX = "yuvan_real_arabu_naade"

def download_arabu_naade():
    output_filename = f"{FILE_PREFIX}.mp3"
    output_path = STORAGE_DIR / output_filename
    
    print(f"Downloading original song: '{SONG_TITLE}'...")

    ydl_opts = {
        'format': 'bestaudio/best',
        'noplaylist': True,
        'quiet': False,
        'no_warnings': True,
        'outtmpl': str(STORAGE_DIR / f"temp_{FILE_PREFIX}.%(ext)s"),
        'postprocessors': [{
            'key': 'FFmpegExtractAudio',
            'preferredcodec': 'mp3',
            'preferredquality': '192',
        }],
    }

    downloaded_filename = output_filename
    success = False

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([f"ytsearch1:{SEARCH_QUERY}"])
        
        temp_mp3 = STORAGE_DIR / f"temp_{FILE_PREFIX}.mp3"
        if temp_mp3.exists():
            if output_path.exists():
                output_path.unlink()
            temp_mp3.rename(output_path)
            print(f"[OK] Downloaded '{SONG_TITLE}' ({os.path.getsize(output_path)} bytes)")
            downloaded_filename = output_filename
            success = True
    except Exception as e:
        print(f"[WARN] Direct ffmpeg postprocess failed: {e}. Trying fallback download...")
        output_fallback_filename = f"{FILE_PREFIX}.webm"
        output_fallback_path = STORAGE_DIR / output_fallback_filename
        ydl_opts_raw = {
            'format': 'bestaudio/best',
            'noplaylist': True,
            'quiet': False,
            'outtmpl': str(output_fallback_path),
        }
        try:
            with yt_dlp.YoutubeDL(ydl_opts_raw) as ydl:
                ydl.download([f"ytsearch1:{SEARCH_QUERY}"])
            if output_fallback_path.exists():
                print(f"[OK Fallback] Downloaded '{SONG_TITLE}' ({os.path.getsize(output_fallback_path)} bytes)")
                downloaded_filename = output_fallback_filename
                success = True
        except Exception as ex:
            print(f"[FAIL] Could not download '{SONG_TITLE}': {ex}")

    if not success:
        print("Failed to download song.")
        return

    # Database insert / update without duplication
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    # Check for existing Arabu Naade entries (case insensitive) to avoid any duplicate versions
    cursor.execute("SELECT id, title, artist, file_path FROM songs WHERE LOWER(title) LIKE '%arabu%naade%' OR LOWER(title) LIKE '%arabikku%'")
    existing = cursor.fetchall()

    if existing:
        print(f"Found existing entry for Arabu Naade (ID: {existing[0][0]}). Updating to ensure clean single version...")
        first_id = existing[0][0]
        cursor.execute(
            "UPDATE songs SET title = ?, artist = ?, file_path = ? WHERE id = ?",
            (SONG_TITLE, SONG_ARTIST, downloaded_filename, first_id)
        )
        # Delete any accidental duplicate entries if more than one match was found
        for extra in existing[1:]:
            cursor.execute("DELETE FROM songs WHERE id = ?", (extra[0],))
            print(f"Removed duplicate entry ID: {extra[0]}")
    else:
        cursor.execute(
            "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
            (SONG_TITLE, SONG_ARTIST, downloaded_filename)
        )
        print(f"[INSERTED] Added '{SONG_TITLE}' to Yuvan Shankar Raja collection.")

    conn.commit()
    conn.close()
    print("Completed successfully!")

if __name__ == "__main__":
    download_arabu_naade()
