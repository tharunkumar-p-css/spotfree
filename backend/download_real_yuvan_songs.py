import os
import sys
import sqlite3
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
import yt_dlp

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

YUVAN_REAL_SONGS = [
    (1, "Loosu Penne", "Yuvan Shankar Raja, STR (Vallavan)", "Loosu Penne Vallavan Yuvan Shankar Raja original audio song"),
    (2, "Thuli Thuli", "Yuvan Shankar Raja, Haricharan (Paiyaa)", "Thuli Thuli Paiyaa Yuvan Shankar Raja original audio song"),
    (3, "En Kadhal Solla", "Yuvan Shankar Raja, Tanvi Shah (Paiyaa)", "En Kadhal Solla Paiyaa Yuvan Shankar Raja original audio song"),
    (4, "Kadhal Vaithu", "Yuvan Shankar Raja, Vijay Yesudas (Deepavali)", "Kadhal Vaithu Deepavali Yuvan Shankar Raja original audio song"),
    (5, "Oru Naalil", "Yuvan Shankar Raja (Pudhupettai)", "Oru Naalil Pudhupettai Yuvan Shankar Raja original audio song"),
    (6, "Pogadhey", "Yuvan Shankar Raja (Deepavali)", "Pogadhey Deepavali Yuvan Shankar Raja original audio song"),
    (7, "Oru Devathai", "Yuvan Shankar Raja, Rupesh (Vamanan)", "Oru Devathai Vamanan Yuvan Shankar Raja original audio song"),
    (8, "Devathaiyai Kanden", "Yuvan Shankar Raja, Harish Raghavendra (Kaadhal Kondein)", "Devathaiyai Kanden Kaadhal Kondein Yuvan Shankar Raja original audio song"),
    (9, "Nenjodu Kalandhidhu", "Yuvan Shankar Raja, Unni Menon (Kaadhal Kondein)", "Nenjodu Kalandhidhu Kaadhal Kondein Yuvan Shankar Raja original audio song"),
    (10, "Poongatrile", "Yuvan Shankar Raja (Paiyaa)", "Poongatrile Paiyaa Yuvan Shankar Raja original audio song"),
    (11, "Adada Mazhaida", "Yuvan Shankar Raja, Rahul Nambiar (Paiyaa)", "Adada Mazhaida Paiyaa Yuvan Shankar Raja original audio song"),
    (12, "Makka Kalanguthappa", "Yuvan Shankar Raja (Dharmadurai)", "Makka Kalanguthappa Dharmadurai Yuvan Shankar Raja original audio song"),
    (13, "Madurai Ponnu", "Yuvan Shankar Raja (Billa 2)", "Madurai Ponnu Billa 2 Yuvan Shankar Raja original audio song"),
    (14, "High On Love", "Yuvan Shankar Raja, Sid Sriram (Pyaar Prema Kaadhal)", "High On Love Pyaar Prema Kaadhal Yuvan Shankar Raja original audio song"),
    (15, "Machi Open The Bottle", "Yuvan Shankar Raja (Mankatha)", "Machi Open The Bottle Mankatha Yuvan Shankar Raja original audio song"),
    (16, "Vilayadu Mankatha", "Yuvan Shankar Raja (Mankatha)", "Vilayadu Mankatha Mankatha Yuvan Shankar Raja original audio song"),
    (17, "Where Is The Party", "Yuvan Shankar Raja, Mukesh (Silambattam)", "Where Is The Party Silambattam Yuvan Shankar Raja original audio song"),
    (18, "Siragugal", "Yuvan Shankar Raja, Javed Ali (Sarvam)", "Siragugal Sarvam Yuvan Shankar Raja original audio song"),
    (19, "Neethane", "Yuvan Shankar Raja (Sarvam)", "Neethane Sarvam Yuvan Shankar Raja original audio song"),
    (20, "Kan Pesum Vaarthaigal", "Yuvan Shankar Raja, Karthik (7G Rainbow Colony)", "Kan Pesum Vaarthaigal 7G Rainbow Colony Yuvan Shankar Raja original audio song"),
    (21, "Ninaithu Ninaithu", "Yuvan Shankar Raja, Shreya Ghoshal (7G Rainbow Colony)", "Ninaithu Ninaithu 7G Rainbow Colony Yuvan Shankar Raja original audio song"),
    (22, "Oru Kal", "Yuvan Shankar Raja, Vijay Yesudas (Siva Manasula Sakthi)", "Oru Kal Siva Manasula Sakthi Yuvan Shankar Raja original audio song"),
    (23, "Venmegam", "Yuvan Shankar Raja, Hariharan (Yaaradi Nee Mohini)", "Venmegam Yaaradi Nee Mohini Yuvan Shankar Raja original audio song"),
    (24, "April Maadhathil", "Yuvan Shankar Raja, Harish Raghavendra (SSLC)", "April Maadhathil SSLC Yuvan Shankar Raja original audio song"),
    (25, "Dope Track", "Yuvan Shankar Raja (Pyaar Prema Kaadhal)", "Dope Track Pyaar Prema Kaadhal Yuvan Shankar Raja original audio song"),
    (26, "Spark", "Yuvan Shankar Raja, Vrusha Balu (The GOAT)", "Spark The GOAT Yuvan Shankar Raja original audio song"),
    (27, "Matta", "Yuvan Shankar Raja, Shenbagaraj (The GOAT)", "Matta The GOAT Yuvan Shankar Raja original audio song"),
    (28, "Whistle Podu", "Yuvan Shankar Raja, Thalapathy Vijay (The GOAT)", "Whistle Podu The GOAT Yuvan Shankar Raja original audio song"),
]

def download_song(song_idx, title, artist, search_query):
    output_filename = f"yuvan_real_{song_idx:03d}.mp3"
    output_path = STORAGE_DIR / output_filename

    ydl_opts = {
        'format': 'bestaudio/best',
        'noplaylist': True,
        'quiet': True,
        'no_warnings': True,
        'outtmpl': str(STORAGE_DIR / f"temp_yuvan_{song_idx:03d}.%(ext)s"),
        'postprocessors': [{
            'key': 'FFmpegExtractAudio',
            'preferredcodec': 'mp3',
            'preferredquality': '192',
        }],
    }

    print(f"[{song_idx:02d}] Downloading Real Yuvan Song: '{title}'...")
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([f"ytsearch1:{search_query}"])
        
        temp_mp3 = STORAGE_DIR / f"temp_yuvan_{song_idx:03d}.mp3"
        if temp_mp3.exists():
            if output_path.exists():
                output_path.unlink()
            temp_mp3.rename(output_path)
            print(f"[OK] Downloaded '{title}' ({os.path.getsize(output_path)} bytes)")
            return (title, artist, output_filename, True)
    except Exception as e:
        print(f"[WARN] Direct ffmpeg postprocess failed for '{title}': {e}. Using stream fallback...")

    # Fallback if ffmpeg is missing
    output_fallback_filename = f"yuvan_real_{song_idx:03d}.webm"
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

def process_all():
    print("Downloading real Yuvan Shankar Raja original audio tracks via multi-threaded downloader...")
    results = []
    with ThreadPoolExecutor(max_workers=5) as executor:
        futures = [
            executor.submit(download_song, idx, title, artist, query)
            for idx, title, artist, query in YUVAN_REAL_SONGS
        ]
        for f in as_completed(futures):
            results.append(f.result())

    print("\nUpdating SQLite database with real Yuvan Shankar Raja audio files...")
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    # First delete old dummy/duplicate yuvan songs from database
    cursor.execute("DELETE FROM songs WHERE file_path LIKE 'yuvan_%.mp3' OR file_path LIKE 'yuvan_%.webm'")
    conn.commit()

    success_count = 0
    for title, artist, filename, ok in results:
        if ok:
            cursor.execute(
                "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
                (title, artist, filename)
            )
            success_count += 1

    conn.commit()
    conn.close()

    print(f"\n=========================================================================")
    print(f"  SUCCESSFULLY INGESTED {success_count} REAL ORIGINAL YUVAN SHANKAR RAJA SONGS!")
    print("=========================================================================\n")

if __name__ == "__main__":
    process_all()
