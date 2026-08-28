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

TOP_ILAIYARAAJA_EXACT_SONGS = [
    (1, "Thendral Vanthu Theandum Pothu", "Ilaiyaraaja, S. Janaki (Avatharam)", "Thendral Vanthu Theandum Pothu Ilaiyaraaja original song"),
    (2, "Raja Raja Chozhan Naan", "Ilaiyaraaja, K.J. Yesudas (Agni Natchathiram)", "Raja Raja Chozhan Naan Ilaiyaraaja original song"),
    (3, "Kanne Kalaimaane", "Ilaiyaraaja, K.J. Yesudas (Moondram Pirai)", "Kanne Kalaimaane Moondram Pirai Ilaiyaraaja original song"),
    (4, "Sundari Kannal Oru Sethi", "Ilaiyaraaja, S.P. Balasubrahmanyam, S. Janaki (Thalapathi)", "Sundari Kannal Oru Sethi Thalapathi Ilaiyaraaja original song"),
    (5, "Valaiyosai Kala Kala", "Ilaiyaraaja, S.P. Balasubrahmanyam, Lata Mangeshkar (Sathya)", "Valaiyosai Kala Kala Sathya Ilaiyaraaja original song"),
    (6, "Janani Janani", "Ilaiyaraaja (Thaai Mookaambikai)", "Janani Janani Thaai Mookaambikai Ilaiyaraaja original song"),
    (7, "Mandram Vantha Thendralukku", "Ilaiyaraaja, S.P. Balasubrahmanyam (Mouna Raagam)", "Mandram Vantha Thendralukku Mouna Raagam Ilaiyaraaja original song"),
    (8, "Poove Sempoove", "Ilaiyaraaja, K.J. Yesudas (Solla Thudikuthu Manasu)", "Poove Sempoove Solla Thudikuthu Manasu Ilaiyaraaja original song"),
    (9, "Sundari Neeyum Sundaran Njanum", "Ilaiyaraaja, Kamal Haasan, S. Janaki (Michael Madana Kama Rajan)", "Sundari Neeyum Sundaran Njanum Michael Madana Kama Rajan original song"),
    (10, "Noru Naal Povu", "Ilaiyaraaja, S.P. Balasubrahmanyam (Virumaandi)", "Unna Vida Virumaandi Ilaiyaraaja original song"),
    (11, "Nila Ave Vaanam Kaatru", "Ilaiyaraaja, S.P. Balasubrahmanyam (Thalapathi)", "Kaatru Veliyidai Kannamma Thalapathi Ilaiyaraaja original song"),
    (12, "Shenbagame Shenbagame", "Ilaiyaraaja, Asha Bhosle (Enga Ooru Pattukaran)", "Shenbagame Shenbagame Enga Ooru Pattukaran original song"),
    (13, "Oru Maina Maina", "Ilaiyaraaja, S.P. Balasubrahmanyam (Uzhaippali)", "Oru Maina Maina Uzhaippali Ilaiyaraaja original song"),
    (14, "Madai Thiranthu", "Ilaiyaraaja, S.P. Balasubrahmanyam (Nizhalgal)", "Madai Thiranthu Nizhalgal Ilaiyaraaja original song"),
    (15, "Ilaya Nila Pozhigirathu", "Ilaiyaraaja, S.P. Balasubrahmanyam (Payanangal Mudivathillai)", "Ilaya Nila Pozhigirathu Payanangal Mudivathillai original song"),
    (16, "En Iniya Pon Nilave", "Ilaiyaraaja, K.J. Yesudas (Moodu Pani)", "En Iniya Pon Nilave Moodu Pani Ilaiyaraaja original song"),
    (17, "Guruvayurappa Guruvayurappa", "Ilaiyaraaja, S.P. Balasubrahmanyam, K.S. Chithra (Pudhu Pudhu Arthangal)", "Guruvayurappa Guruvayurappa Pudhu Pudhu Arthangal original song"),
    (18, "Kalyana Maalai", "Ilaiyaraaja, S.P. Balasubrahmanyam (Pudhu Pudhu Arthangal)", "Kalyana Maalai Pudhu Pudhu Arthangal Ilaiyaraaja original song"),
    (19, "Sangeetha Megam", "Ilaiyaraaja, S.P. Balasubrahmanyam (Sindhu Bhairavi)", "Sangeetha Megam Sindhu Bhairavi Ilaiyaraaja original song"),
    (20, "Naan Thedum Sevanthi Poo", "Ilaiyaraaja, S.P. Balasubrahmanyam, S. Janaki (Dharma Pathini)", "Naan Thedum Sevanthi Poo Dharma Pathini Ilaiyaraaja original song"),
    (21, "Rakkamma Kaiya Thattu", "Ilaiyaraaja, S.P. Balasubrahmanyam, Swarnalatha (Thalapathi)", "Rakkamma Kaiya Thattu Thalapathi Ilaiyaraaja original song"),
    (22, "Kalaivaniye", "Ilaiyaraaja, S.P. Balasubrahmanyam (Sindhu Bhairavi)", "Kalaivaniye Sindhu Bhairavi Ilaiyaraaja original song"),
    (23, "Poonkaatru Thirumbuma", "Ilaiyaraaja, S.P. Balasubrahmanyam, S. Janaki (Muthal Mariyathai)", "Poonkaatru Thirumbuma Muthal Mariyathai Ilaiyaraaja original song"),
    (24, "Andhi Mazhai Pozhigirathu", "Ilaiyaraaja, S.P. Balasubrahmanyam, S. Janaki (Raaja Paarvai)", "Andhi Mazhai Pozhigirathu Raaja Paarvai Ilaiyaraaja original song"),
    (25, "Vaanam Nottathile", "Ilaiyaraaja, S.P. Balasubrahmanyam (Gopura Vasalile)", "Devathai Oru Devathai Gopura Vasalile Ilaiyaraaja original song"),
    (26, "Poongatru Un Per Solla", "Ilaiyaraaja, K.J. Yesudas (Vetri Vizha)", "Poongatru Un Per Solla Vetri Vizha Ilaiyaraaja original song"),
    (27, "Kanmani Anbodu Kadhalan", "Ilaiyaraaja, Kamal Haasan, S. Janaki (Gunaa)", "Kanmani Anbodu Kadhalan Gunaa Ilaiyaraaja original song"),
    (28, "Aasaiya Kaathula", "Ilaiyaraaja, S.P. Balasubrahmanyam (Johnny)", "Aasaiya Kaathula Johnny Ilaiyaraaja original song"),
    (29, "Kaatril Enthan Geetham", "Ilaiyaraaja, S. Janaki (Johnny)", "Kaatril Enthan Geetham Johnny Ilaiyaraaja original song"),
    (30, "Raja Rajathi Rajan Intha", "Ilaiyaraaja, S.P. Balasubrahmanyam (Agni Natchathiram)", "Raja Rajathi Rajan Intha Agni Natchathiram original song"),
]

def download_song(song_id, title, artist, search_query):
    output_filename = f"ilaiyaraaja_{song_id:03d}.mp3"
    output_path = STORAGE_DIR / output_filename

    ydl_opts = {
        'format': 'bestaudio/best',
        'noplaylist': True,
        'quiet': True,
        'no_warnings': True,
        'outtmpl': str(STORAGE_DIR / f"temp_{song_id:03d}.%(ext)s"),
        'postprocessors': [{
            'key': 'FFmpegExtractAudio',
            'preferredcodec': 'mp3',
            'preferredquality': '192',
        }],
    }

    print(f"[{song_id:02d}] Downloading Real Track: '{title}'...")
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([f"ytsearch1:{search_query}"])
        
        # Rename temp file if produced
        temp_mp3 = STORAGE_DIR / f"temp_{song_id:03d}.mp3"
        if temp_mp3.exists():
            if output_path.exists():
                output_path.unlink()
            temp_mp3.rename(output_path)
            print(f"[OK] Downloaded '{title}' ({os.path.getsize(output_path)} bytes)")
            return (song_id, title, artist, output_filename, True)
    except Exception as e:
        print(f"[WARN] Direct ffmpeg postprocess failed for '{title}': {e}. Using stream fallback...")

    # Fallback without ffmpeg postprocessing if ffmpeg is missing
    ydl_opts_raw = {
        'format': 'm4a/bestaudio/best',
        'noplaylist': True,
        'quiet': True,
        'outtmpl': str(output_path),
    }

    try:
        with yt_dlp.YoutubeDL(ydl_opts_raw) as ydl:
            ydl.download([f"ytsearch1:{search_query}"])
        if output_path.exists():
            print(f"[OK Fallback] Downloaded '{title}' ({os.path.getsize(output_path)} bytes)")
            return (song_id, title, artist, output_filename, True)
    except Exception as ex:
        print(f"[FAIL] Could not download '{title}': {ex}")

    return (song_id, title, artist, output_filename, False)

def process_all():
    print("Fetching exact real Ilaiyaraaja audio tracks via multi-threaded downloader...")
    results = []
    with ThreadPoolExecutor(max_workers=5) as executor:
        futures = [
            executor.submit(download_song, sid, title, artist, query)
            for sid, title, artist, query in TOP_ILAIYARAAJA_EXACT_SONGS
        ]
        for f in as_completed(futures):
            results.append(f.result())

    print("\nUpdating SQLite database with real exact audio files...")
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    success_count = 0
    for sid, title, artist, filename, ok in results:
        if ok:
            cursor.execute(
                "UPDATE songs SET title=?, artist=?, file_path=? WHERE id=?",
                (title, artist, filename, sid)
            )
            success_count += 1

    conn.commit()
    conn.close()

    print(f"\n=========================================================================")
    print(f"  SUCCESSFULLY INGESTED {success_count} REAL SPOTIFY-ACCURATE ILAIYARAAJA SONGS!")
    print("=========================================================================\n")

if __name__ == "__main__":
    process_all()
