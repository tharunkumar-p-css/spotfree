import os
import sqlite3
from pathlib import Path
import yt_dlp

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

TARGET_SONGS = [
    {
        "title": "Ena Nenjil",
        "artist": "Yuvan Shankar Raja, Karthik, Sadhana Sargam (Baana Kaathadi)",
        "query": "En Nenjil Baana Kaathadi Yuvan Shankar Raja Sadhana Sargam official audio",
        "file_prefix": "yuvan_real_ena_nenjil"
    },
    {
        "title": "Kaadhal Endral",
        "artist": "Yuvan Shankar Raja, Neha Bhasin (Goa)",
        "query": "Kaadhal Endral Goa Yuvan Shankar Raja Neha Bhasin official audio",
        "file_prefix": "yuvan_real_kaadhal_endral"
    }
]

def download_and_add_songs():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    for item in TARGET_SONGS:
        title = item["title"]
        artist = item["artist"]
        query = item["query"]
        prefix = item["file_prefix"]

        output_filename = f"{prefix}.mp3"
        output_path = STORAGE_DIR / output_filename
        
        print(f"\n==========================================")
        print(f"Processing Song: '{title}'...")

        # Check for duplicate entries before downloading
        cursor.execute(
            "SELECT id FROM songs WHERE LOWER(title) = ? OR LOWER(title) = 'en nenjil' OR LOWER(title) = 'kadhal endral'", 
            (title.lower(),)
        )
        existing_matches = cursor.fetchall()
        
        ydl_opts = {
            'format': 'bestaudio/best',
            'noplaylist': True,
            'quiet': False,
            'no_warnings': True,
            'outtmpl': str(STORAGE_DIR / f"temp_{prefix}.%(ext)s"),
            'postprocessors': [{
                'key': 'FFmpegExtractAudio',
                'preferredcodec': 'mp3',
                'preferredquality': '192',
            }],
        }

        downloaded_file = output_filename
        success = False

        try:
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                ydl.download([f"ytsearch1:{query}"])
            
            temp_mp3 = STORAGE_DIR / f"temp_{prefix}.mp3"
            if temp_mp3.exists():
                if output_path.exists():
                    output_path.unlink()
                temp_mp3.rename(output_path)
                print(f"[OK] Downloaded clean track for '{title}' ({os.path.getsize(output_path)} bytes)")
                success = True
        except Exception as e:
            print(f"[WARN] Direct ffmpeg postprocess failed: {e}. Trying fallback download...")
            output_fallback_filename = f"{prefix}.webm"
            output_fallback_path = STORAGE_DIR / output_fallback_filename
            ydl_opts_raw = {
                'format': 'bestaudio/best',
                'noplaylist': True,
                'quiet': False,
                'outtmpl': str(output_fallback_path),
            }
            try:
                with yt_dlp.YoutubeDL(ydl_opts_raw) as ydl:
                    ydl.download([f"ytsearch1:{query}"])
                if output_fallback_path.exists():
                    print(f"[OK Fallback] Downloaded '{title}' ({os.path.getsize(output_fallback_path)} bytes)")
                    downloaded_file = output_fallback_filename
                    success = True
            except Exception as ex:
                print(f"[FAIL] Could not download '{title}': {ex}")

        if success:
            if existing_matches:
                print(f"Updating existing entry for '{title}' (ID: {existing_matches[0][0]})...")
                first_id = existing_matches[0][0]
                cursor.execute(
                    "UPDATE songs SET title = ?, artist = ?, file_path = ? WHERE id = ?",
                    (title, artist, downloaded_file, first_id)
                )
                for extra in existing_matches[1:]:
                    cursor.execute("DELETE FROM songs WHERE id = ?", (extra[0],))
            else:
                cursor.execute(
                    "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
                    (title, artist, downloaded_file)
                )
                print(f"[INSERTED] Added '{title}' to Yuvan Shankar Raja collection.")

    conn.commit()
    conn.close()
    print("\nAll requested songs added successfully!")

if __name__ == "__main__":
    download_and_add_songs()
