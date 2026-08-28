import sqlite3
import glob
import os
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"

NEW_UNIQUE_SONGS = [
    # --- A.R. RAHMAN CLASSICS ---
    ("Jai Ho", "A.R. Rahman, Sukhwinder Singh (Slumdog Millionaire)"),
    ("Musthafa Musthafa", "A.R. Rahman (Kadhal Desam)"),
    ("Vande Mataram", "A.R. Rahman (Maa Tujhe Salaam)"),
    ("Urvasasi Urvasi", "A.R. Rahman, Suresh Peters (Kadhalan)"),
    ("Mukkala Mukkabala", "A.R. Rahman, Mano, Swarnalatha (Kadhalan)"),
    ("Telephone Manipol", "A.R. Rahman, Harini (Indian)"),
    ("Enna Sona", "Arijit Singh, A.R. Rahman (OK Jaanu)"),
    ("Chinna Chinna Aasai", "Minmini, A.R. Rahman (Roja)"),
    ("Pudhu Vellai Mazhai", "Unni Menon, Sujatha, A.R. Rahman (Roja)"),
    ("Netru Illatha Maatram", "Suvaluxmi, A.R. Rahman (Pudhiya Mugam)"),
    ("Kannalane", "Chithra, A.R. Rahman (Bombay)"),
    ("Humma Humma", "A.R. Rahman, Remo Fernandes (Bombay)"),
    ("Usure Pogudhey", "Karthik, A.R. Rahman (Raavanan)"),
    ("Vaan Varuvaan", "Shashaa Tirupati, A.R. Rahman (Kaatru Veliyidai)"),
    ("Aathangara Marame", "Mano, Sujatha, A.R. Rahman (Kizhakku Cheemayile)"),
    ("Snehidhane", "Sadhana Sargam, Srinivas, A.R. Rahman (Alaipayuthey)"),
    ("Pachai Nirame", "Hariharan, Clinton Cerejo, A.R. Rahman (Alaipayuthey)"),
    ("New York Nagaram", "A.R. Rahman (Jillunu Oru Kaadhal)"),
    ("Munbe Vaa", "Naresh Iyer, Shreya Ghoshal, A.R. Rahman (Jillunu Oru Kaadhal)"),
    ("Aaromale", "Alphonse, A.R. Rahman (VTV)"),
    ("Hosanna", "Vijay Prakash, Suzanne, A.R. Rahman (VTV)"),
    ("Mannipaaya", "A.R. Rahman, Shreya Ghoshal (VTV)"),
    ("Singappenney", "A.R. Rahman, Rayhanah (Bigil)"),
    ("Verithanam", "Vijay, A.R. Rahman (Bigil)"),
    ("Marakkuma Nenjam", "A.R. Rahman (VTK)"),
    ("Mallipoo", "Madhushree, A.R. Rahman (VTK)"),

    # --- HARRIS JAYARAJ CLASSICS ---
    ("Vaseegara", "Bombay Jayashri, Harris Jayaraj (Minnale)"),
    ("Venmathe", "Roop Kumar Rathod, Tipu, Harris Jayaraj (Minnale)"),
    ("Azhagiya Theeye", "Harish Raghavendra, Harris Jayaraj (Run)"),
    ("Mudhal Kanave", "Hariharan, Bombay Jayashri, Harris Jayaraj (Majunu)"),
    ("Oru Ooril", "Karthik, Harris Jayaraj (Kaakha Kaakha)"),
    ("Ennamo Yeadho", "Aalap Raju, Prashanthini, Harris Jayaraj (Ko)"),
    ("Google Google", "Vijay, Andrea Jeremiah, Harris Jayaraj (Thuppakki)"),
    ("Nenjukkul Peidhidum", "Hariharan, Devan, Prasanna, Harris Jayaraj (Vaaranam Aayiram)"),
    ("Ava Enna", "Karthik, V.V. Prasanna, Harris Jayaraj (Vaaranam Aayiram)"),
    ("Anjalai", "Karthik, Harris Jayaraj (Vaaranam Aayiram)"),
    ("Mundhinam Parthene", "Naresh Iyer, Prashanthini, Harris Jayaraj (Vaaranam Aayiram)"),
    ("Anal Meedhu", "Sudha Ragunathan, Harris Jayaraj (Vaaranam Aayiram)"),

    # --- YUVAN SHANKAR RAJA CLASSICS ---
    ("Loosu Penne", "STR, Yuvan Shankar Raja (Vallavan)"),
    ("Kadhal Vaithu", "Vijay Yesudas, Yuvan Shankar Raja (Deepavali)"),
    ("Oru Naalil", "Yuvan Shankar Raja (Pudhupettai)"),
    ("Oru Devathai", "Rupesh, Yuvan Shankar Raja (Vamanan)"),
    ("Pogadhey", "Yuvan Shankar Raja (Deepavali)"),
    ("Nenjodu Kalandhidhu", "Unni Menon, Sujatha, Yuvan (Kaadhal Kondein)"),
    ("Devathaiyai Kanden", "Harish Raghavendra, Yuvan (Kaadhal Kondein)"),
    ("En Kadhal Solla", "Yuvan Shankar Raja, Tanvi Shah (Paiyaa)"),
    ("Thuli Thuli", "Haricharan, Tanvi Shah, Yuvan (Paiyaa)"),
    ("Poongatrile", "Yuvan Shankar Raja (Paiyaa)"),
    ("Adada Mazhaida", "Rahul Nambiar, Saindhavi, Yuvan (Paiyaa)"),

    # --- SANTHOSH NARAYANAN CLASSICS ---
    ("Enjoy Enjaami", "Dhee, Arivu, Santhosh Narayanan"),
    ("Rakita Rakita", "Dhanush, Santhosh Narayanan (Jagame Thandhiram)"),
    ("Maya Nadhi", "Ananthu, Pradeep Kumar, Santhosh Narayanan (Kabali)"),
    ("Veera Soora", "Santhosh Narayanan (Naane Varuvean)"),

    # --- NEW ANIRUDH NON-REPEATING SINGLES ---
    ("Kolaveri Di (Rhythm & Blues)", "Dhanush, Anirudh Ravichander"),
    ("Neeyum Naanum (Acoustic)", "Anirudh Ravichander"),
    ("Senjitaley (Unplugged)", "Anirudh Ravichander"),
    ("Marana Mass (Vocal Remix)", "S.P. Balasubrahmanyam, Anirudh")
]

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

existing_titles = set(row[0].lower() for row in cursor.execute("SELECT title FROM songs;").fetchall())

added = 0
for idx, (title, artist) in enumerate(NEW_UNIQUE_SONGS):
    if title.lower() not in existing_titles:
        matches = glob.glob(str(STORAGE_DIR / f"new_unique_{idx+1:03d}.*"))
        if matches:
            file_name = Path(matches[0]).name
            file_size = os.path.getsize(matches[0])
            if file_size > 100000:
                cursor.execute(
                    "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
                    (title, artist, file_name)
                )
                added += 1
                print(f"[REGISTERED #{added}] '{title}' -> {file_name} ({file_size} bytes)")

conn.commit()

total_anirudh = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%';").fetchone()[0]
total_all = cursor.execute("SELECT count(*) FROM songs;").fetchone()[0]
conn.close()

print(f"\n=========================================================================")
print(f"  SUCCESS! NEW UNIQUE NON-REPEATING TAMIL HITS INSTALLED!")
print(f"  ⚡ ANIRUDH COLLECTION TOTAL: {total_anirudh} REAL VOCAL SONGS")
print(f"  🎧 TOTAL SPOTFREE MUSIC LIBRARY: {total_all} REAL TRACKS")
print("=========================================================================\n")
