import os
import sqlite3
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
import yt_dlp

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

TARGET_THREE_SONGS = [
    (201, "Oru Paarvaiyil", "Yuvan Shankar Raja, Karthik (Something Something Unakum Enakum)", "Oru Paarvaiyil Unakum Enakum Yuvan Shankar Raja original audio song"),
    (202, "Naan Aval Illai", "Yuvan Shankar Raja, Karthik, Chinmayi (Masss)", "Naan Aval Illai Masss Yuvan Shankar Raja original audio song"),
    (203, "Engayo Paartha", "Yuvan Shankar Raja, Udit Narayan (Yaaradi Nee Mohini)", "Engayo Paartha Yaaradi Nee Mohini Yuvan Shankar Raja original audio song"),
]

def download_song(song_idx, title, artist, search_query):
    output_filename = f"yuvan_real_add_{song_idx:03d}.mp3"
    output_path = STORAGE_DIR / output_filename

    ydl_opts = {
        'format': 'bestaudio/best',
        'noplaylist': True,
        'quiet': True,
        'no_warnings': True,
        'outtmpl': str(STORAGE_DIR / f"temp_yuvan_add_{song_idx:03d}.%(ext)s"),
        'postprocessors': [{
            'key': 'FFmpegExtractAudio',
            'preferredcodec': 'mp3',
            'preferredquality': '192',
        }],
    }

    print(f"[{song_idx}] Downloading Original Song: '{title}'...")
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([f"ytsearch1:{search_query}"])
        
        temp_mp3 = STORAGE_DIR / f"temp_yuvan_add_{song_idx:03d}.mp3"
        if temp_mp3.exists():
            if output_path.exists():
                output_path.unlink()
            temp_mp3.rename(output_path)
            print(f"[OK] Downloaded '{title}' ({os.path.getsize(output_path)} bytes)")
            return (title, artist, output_filename, True)
    except Exception as e:
        print(f"[WARN] Direct ffmpeg postprocess failed for '{title}': {e}. Using stream fallback...")

    output_fallback_filename = f"yuvan_real_add_{song_idx:03d}.webm"
    output_fallback_path = STORAGE_DIR / output_fallback_filename
    ydl_opts_raw = {
        'format': 'bestaudio/best',
        'noplaylist': True,
        'quiet': True,
        'outtmpl': str(output_fallback_path),
    }

    try:
        with yt_dlp.YoutubeDL(ydl_opts_raw) as ydl:
            ydl.download([f"ytsearch1:{search_query}"])
        if output_fallback_path.exists():
            print(f"[OK Fallback] Downloaded '{title}' ({os.path.getsize(output_fallback_path)} bytes)")
            return (title, artist, output_fallback_filename, True)
    except Exception as ex:
        print(f"[FAIL] Could not download '{title}': {ex}")

    return (title, artist, output_filename, False)

def add_songs():
    print("Downloading authentic original audio for Oru Paarvaiyil, Naan Aval Illai, and Engayo Paartha...")
    results = []
    with ThreadPoolExecutor(max_workers=3) as executor:
        futures = [
            executor.submit(download_song, idx, title, artist, query)
            for idx, title, artist, query in TARGET_THREE_SONGS
        ]
        for f in as_completed(futures):
            results.append(f.result())

    print("\nInserting new original songs into SQLite database...")
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    count = 0
    for title, artist, filename, ok in results:
        if ok:
            cursor.execute("SELECT id FROM songs WHERE title = ?", (title,))
            existing = cursor.fetchone()
            if existing:
                cursor.execute(
                    "UPDATE songs SET artist=?, file_path=? WHERE title=?",
                    (artist, filename, title)
                )
                print(f"[UPDATED] '{title}' in database with real audio file: {filename}")
            else:
                cursor.execute(
                    "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
                    (title, artist, filename)
                )
                print(f"[INSERTED] '{title}' into database with real audio file: {filename}")
            count += 1

    conn.commit()
    conn.close()

    print(f"\nSuccessfully added {count} original Yuvan Shankar Raja songs to the database!")

if __name__ == "__main__":
    add_songs()
