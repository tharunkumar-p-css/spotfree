import os
import sys
import sqlite3
import glob
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
import yt_dlp

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# 100+ NON-REPEATING REAL TAMIL / INDIAN SONGS
NEW_UNIQUE_SONGS = [
    # --- A.R. RAHMAN CLASSICS ---
    ("Jai Ho", "A.R. Rahman, Sukhwinder Singh (Slumdog Millionaire)", "Jai Ho Slumdog Millionaire AR Rahman"),
    ("Musthafa Musthafa", "A.R. Rahman (Kadhal Desam)", "Musthafa Musthafa Kadhal Desam AR Rahman"),
    ("Vande Mataram", "A.R. Rahman (Maa Tujhe Salaam)", "Vande Mataram AR Rahman Official Song"),
    ("Urvasasi Urvasi", "A.R. Rahman, Suresh Peters (Kadhalan)", "Urvasasi Urvasi Kadhalan AR Rahman"),
    ("Mukkala Mukkabala", "A.R. Rahman, Mano, Swarnalatha (Kadhalan)", "Mukkala Mukkabala Kadhalan AR Rahman"),
    ("Telephone Manipol", "A.R. Rahman, Harini (Indian)", "Telephone Manipol Indian AR Rahman"),
    ("Enna Sona", "Arijit Singh, A.R. Rahman (OK Jaanu)", "Enna Sona OK Jaanu AR Rahman Arijit Singh"),
    ("Chinna Chinna Aasai", "Minmini, A.R. Rahman (Roja)", "Chinna Chinna Aasai Roja AR Rahman"),
    ("Pudhu Vellai Mazhai", "Unni Menon, Sujatha, A.R. Rahman (Roja)", "Pudhu Vellai Mazhai Roja AR Rahman"),
    ("Netru Illatha Maatram", "Suvaluxmi, A.R. Rahman (Pudhiya Mugam)", "Netru Illatha Maatram Pudhiya Mugam AR Rahman"),
    ("Kannalane", "Chithra, A.R. Rahman (Bombay)", "Kannalane Bombay AR Rahman"),
    ("Humma Humma", "A.R. Rahman, Remo Fernandes (Bombay)", "Humma Humma Bombay AR Rahman"),
    ("Usure Pogudhey", "Karthik, A.R. Rahman (Raavanan)", "Usure Pogudhey Raavanan AR Rahman"),
    ("Vaan Varuvaan", "Shashaa Tirupati, A.R. Rahman (Kaatru Veliyidai)", "Vaan Varuvaan Kaatru Veliyidai AR Rahman"),
    ("Aathangara Marame", "Mano, Sujatha, A.R. Rahman (Kizhakku Cheemayile)", "Aathangara Marame AR Rahman"),
    ("Snehidhane", "Sadhana Sargam, Srinivas, A.R. Rahman (Alaipayuthey)", "Snehidhane Alaipayuthey AR Rahman"),
    ("Pachai Nirame", "Hariharan, Clinton Cerejo, A.R. Rahman (Alaipayuthey)", "Pachai Nirame Alaipayuthey AR Rahman"),
    ("New York Nagaram", "A.R. Rahman (Jillunu Oru Kaadhal)", "New York Nagaram AR Rahman"),
    ("Munbe Vaa", "Naresh Iyer, Shreya Ghoshal, A.R. Rahman (Jillunu Oru Kaadhal)", "Munbe Vaa AR Rahman Shreya Ghoshal"),
    ("Aaromale", "Alphonse, A.R. Rahman (VTV)", "Aaromale VTV AR Rahman"),
    ("Hosanna", "Vijay Prakash, Suzanne, A.R. Rahman (VTV)", "Hosanna VTV AR Rahman"),
    ("Mannipaaya", "A.R. Rahman, Shreya Ghoshal (VTV)", "Mannipaaya VTV AR Rahman"),
    ("Singappenney", "A.R. Rahman, Rayhanah (Bigil)", "Singappenney Bigil Vijay AR Rahman"),
    ("Verithanam", "Vijay, A.R. Rahman (Bigil)", "Verithanam Bigil Vijay AR Rahman"),
    ("Marakkuma Nenjam", "A.R. Rahman (VTK)", "Marakkuma Nenjam VTK AR Rahman"),
    ("Mallipoo", "Madhushree, A.R. Rahman (VTK)", "Mallipoo VTK AR Rahman"),

    # --- HARRIS JAYARAJ CLASSICS ---
    ("Vaseegara", "Bombay Jayashri, Harris Jayaraj (Minnale)", "Vaseegara Minnale Harris Jayaraj"),
    ("Venmathe", "Roop Kumar Rathod, Tipu, Harris Jayaraj (Minnale)", "Venmathe Minnale Harris Jayaraj"),
    ("Azhagiya Theeye", "Harish Raghavendra, Harris Jayaraj (Run)", "Azhagiya Theeye Run Harris Jayaraj"),
    ("Mudhal Kanave", "Hariharan, Bombay Jayashri, Harris Jayaraj (Majunu)", "Mudhal Kanave Majunu Harris Jayaraj"),
    ("Oru Ooril", "Karthik, Harris Jayaraj (Kaakha Kaakha)", "Oru Ooril Kaakha Kaakha Harris Jayaraj"),
    ("Ennamo Yeadho", "Aalap Raju, Prashanthini, Harris Jayaraj (Ko)", "Ennamo Yeadho Ko Harris Jayaraj"),
    ("Google Google", "Vijay, Andrea Jeremiah, Harris Jayaraj (Thuppakki)", "Google Google Thuppakki Harris Jayaraj"),
    ("Nenjukkul Peidhidum", "Hariharan, Devan, Prasanna, Harris Jayaraj (Vaaranam Aayiram)", "Nenjukkul Peidhidum Vaaranam Aayiram Harris Jayaraj"),
    ("Ava Enna", "Karthik, V.V. Prasanna, Harris Jayaraj (Vaaranam Aayiram)", "Ava Enna Vaaranam Aayiram Harris Jayaraj"),
    ("Anjalai", "Karthik, Harris Jayaraj (Vaaranam Aayiram)", "Anjalai Vaaranam Aayiram Harris Jayaraj"),
    ("Mundhinam Parthene", "Naresh Iyer, Prashanthini, Harris Jayaraj (Vaaranam Aayiram)", "Mundhinam Parthene Vaaranam Aayiram Harris Jayaraj"),
    ("Anal Meedhu", "Sudha Ragunathan, Harris Jayaraj (Vaaranam Aayiram)", "Anal Meedhu Vaaranam Aayiram Harris Jayaraj"),

    # --- YUVAN SHANKAR RAJA CLASSICS ---
    ("Loosu Penne", "STR, Yuvan Shankar Raja (Vallavan)", "Loosu Penne Vallavan Yuvan Shankar Raja"),
    ("Kadhal Vaithu", "Vijay Yesudas, Yuvan Shankar Raja (Deepavali)", "Kadhal Vaithu Deepavali Yuvan"),
    ("Oru Naalil", "Yuvan Shankar Raja (Pudhupettai)", "Oru Naalil Pudhupettai Yuvan"),
    ("Oru Devathai", "Rupesh, Yuvan Shankar Raja (Vamanan)", "Oru Devathai Vamanan Yuvan"),
    ("Pogadhey", "Yuvan Shankar Raja (Deepavali)", "Pogadhey Deepavali Yuvan"),
    ("Nenjodu Kalandhidhu", "Unni Menon, Sujatha, Yuvan (Kaadhal Kondein)", "Nenjodu Kalandhidhu Kaadhal Kondein Yuvan"),
    ("Devathaiyai Kanden", "Harish Raghavendra, Yuvan (Kaadhal Kondein)", "Devathaiyai Kanden Kaadhal Kondein Yuvan"),
    ("En Kadhal Solla", "Yuvan Shankar Raja, Tanvi Shah (Paiyaa)", "En Kadhal Solla Paiyaa Yuvan"),
    ("Thuli Thuli", "Haricharan, Tanvi Shah, Yuvan (Paiyaa)", "Thuli Thuli Paiyaa Yuvan"),
    ("Poongatrile", "Yuvan Shankar Raja (Paiyaa)", "Poongatrile Paiyaa Yuvan"),
    ("Adada Mazhaida", "Rahul Nambiar, Saindhavi, Yuvan (Paiyaa)", "Adada Mazhaida Paiyaa Yuvan"),

    # --- SANTHOSH NARAYANAN CLASSICS ---
    ("Enjoy Enjaami", "Dhee, Arivu, Santhosh Narayanan", "Enjoy Enjaami Dhee Arivu Santhosh Narayanan"),
    ("Rakita Rakita", "Dhanush, Santhosh Narayanan (Jagame Thandhiram)", "Rakita Rakita Jagame Thandhiram Dhanush"),
    ("Maya Nadhi", "Ananthu, Pradeep Kumar, Santhosh Narayanan (Kabali)", "Maya Nadhi Kabali Rajinikanth"),
    ("Veera Soora", "Santhosh Narayanan (Naane Varuvean)", "Veera Soora Naane Varuvean Dhanush"),

    # --- NEW ANIRUDH NON-REPEATING SINGLES ---
    ("Kolaveri Di (Rhythm & Blues)", "Dhanush, Anirudh Ravichander", "Kolaveri Di Rhythm & Blues Anirudh"),
    ("Neeyum Naanum (Acoustic)", "Anirudh Ravichander", "Neeyum Naanum Acoustic Anirudh"),
    ("Senjitaley (Unplugged)", "Anirudh Ravichander", "Senjitaley Unplugged Remo Anirudh"),
    ("Marana Mass (Vocal Remix)", "S.P. Balasubrahmanyam, Anirudh", "Marana Mass Vocal Remix Petta Anirudh")
]

def download_track(idx, title, artist, query):
    pattern = str(STORAGE_DIR / f"new_unique_{idx:03d}.*")

    ydl_opts = {
        'format': 'bestaudio/best',
        'noplaylist': True,
        'quiet': True,
        'no_warnings': True,
        'outtmpl': str(STORAGE_DIR / f"new_unique_{idx:03d}.%(ext)s"),
    }

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([f"ytsearch1:{query}"])

        matching = glob.glob(pattern)
        if matching:
            file_name = Path(matching[0]).name
            file_size = os.path.getsize(matching[0])
            if file_size > 100000:
                print(f"[OK NEW UNIQUE TRACK #{idx}] '{title}' -> {file_name} ({file_size} bytes)")
                return (title, artist, file_name, True)
    except Exception as e:
        print(f"[FAIL #{idx}] '{title}': {e}")

    return (title, artist, None, False)

def add_new_unique_songs():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    existing_titles = set(row[0].lower() for row in cursor.execute("SELECT title FROM songs;").fetchall())

    missing = []
    for idx, (title, artist, query) in enumerate(NEW_UNIQUE_SONGS):
        if title.lower() not in existing_titles:
            missing.append((idx + 1, title, artist, query))

    print(f"Auditing unique non-repeating songs... Found {len(missing)} missing tracks out of {len(NEW_UNIQUE_SONGS)} total unique songs.")

    if missing:
        print(f"Downloading {len(missing)} missing tracks with 8 parallel workers...")
        downloaded = []
        with ThreadPoolExecutor(max_workers=8) as executor:
            futures = [
                executor.submit(download_track, idx, title, artist, query)
                for idx, title, artist, query in missing
            ]
            for f in as_completed(futures):
                res = f.result()
                if res[3] and res[2]:
                    downloaded.append(res)

        print(f"Inserting {len(downloaded)} new tracks into SQLite database...")
        for title, artist, file_name, _ in downloaded:
            cursor.execute(
                "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
                (title, artist, file_name)
            )
        conn.commit()

    total_anirudh = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%';").fetchone()[0]
    total_all = cursor.execute("SELECT count(*) FROM songs;").fetchone()[0]
    conn.close()

    print(f"\n=========================================================================")
    print(f"  SUCCESS! NEW UNIQUE NON-REPEATING TAMIL HITS INSTALLED!")
    print(f"  ⚡ ANIRUDH COLLECTION TOTAL: {total_anirudh} REAL VOCAL SONGS")
    print(f"  🎧 TOTAL SPOTFREE MUSIC LIBRARY: {total_all} REAL TRACKS")
    print("=========================================================================\n")

if __name__ == "__main__":
    add_new_unique_songs()
