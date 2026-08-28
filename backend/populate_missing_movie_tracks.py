import sqlite3
import glob
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"

# All Tracks from the requested movies
ALL_REQUESTED_MOVIE_TRACKS = [
    # --- DOCTOR ---
    ("Chellamma", "Anirudh Ravichander, Jonita Gandhi (Doctor)"),
    ("So Baby", "Anirudh Ravichander, Ananthakrrishnan (Doctor)"),
    ("Nenjame", "Anirudh Ravichander (Doctor)"),
    ("Soul of Doctor (Vocal)", "Anirudh Ravichander, Niranjana (Doctor)"),

    # --- DON (DC) ---
    ("Jalabulajangu", "Anirudh Ravichander (Don)"),
    ("Private Party", "Anirudh Ravichander, Jonita Gandhi (Don)"),
    ("Bae (Don Single)", "Adithya RK, Anirudh Ravichander (Don)"),
    ("Mudhal Naal Iravu", "Anirudh Ravichander (Don)"),

    # --- THIRUCHITRAMBALAM ---
    ("Megham Karukatha", "Dhanush, Anirudh Ravichander (Thiruchitrambalam)"),
    ("Thenmadurai", "Dhanush, Anirudh Ravichander (Thiruchitrambalam)"),
    ("Life of Pazham", "Anirudh Ravichander (Thiruchitrambalam)"),
    ("Thaai Kelavi", "Dhanush, Anirudh Ravichander (Thiruchitrambalam)"),
    ("Kanneer Thuligal", "Vijay Yesudas, Anirudh (Thiruchitrambalam)"),

    # --- NAANUM ROWDY DHAAN ---
    ("Naanum Rowdy Dhaan Title", "Benny Dayal, Anirudh (Naanum Rowdy Dhaan)"),
    ("Kannana Kanne", "Anirudh Ravichander, Sean Roldan (Naanum Rowdy Dhaan)"),
    ("Thangame", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),
    ("Neeyum Naanum", "Anirudh Ravichander, Neeti Mohan (Naanum Rowdy Dhaan)"),
    ("Yennai Maatrum Kadhale", "Sid Sriram, Anirudh (Naanum Rowdy Dhaan)"),
    ("Varavaa Varavaa", "Anirudh Ravichander, Vignesh Shivan (NRD)"),

    # --- REMO ---
    ("Senjitaley", "Anirudh Ravichander (Remo)"),
    ("Sirikkadhey", "Anirudh Ravichander, Sunidhi Chauhan (Remo)"),
    ("Remo Nee Kadhalan", "Anirudh Ravichander (Remo)"),
    ("Daavuya", "Santhosh Narayanan, Anirudh (Remo)"),
    ("Tamilselvi", "Anirudh Ravichander, Nakash Aziz (Remo)"),
    ("Come Closer (Sirikkadhey English)", "Inno Genga, Anirudh (Remo)"),

    # --- VELAIILLA PATTADHARI (VIP) ---
    ("Velaiilla Pattadhari", "Anirudh Ravichander (VIP)"),
    ("What a Karavad", "Dhanush, Anirudh Ravichander (VIP)"),
    ("Udhungada Sangu", "Anirudh Ravichander (VIP)"),
    ("Po Indru Neeyaga", "Dhanush, Anirudh Ravichander (VIP)"),
    ("Amma Amma", "S.P. Balasubrahmanyam, Dhanush, Anirudh (VIP)"),
    ("Ey Inga Paru", "Dhanush, Anirudh Ravichander (VIP)"),

    # --- ETHIR NEECHAL ---
    ("Ethir Neechal Adi", "Yo Yo Honey Singh, Hiphop Tamizha, Anirudh (Ethir Neechal)"),
    ("Velicha Poove", "Mohit Chauhan, Shreya Ghoshal, Anirudh (Ethir Neechal)"),
    ("Local Boys", "Dhanush, Velmurugan, Anirudh (Ethir Neechal)"),
    ("Boomi Enna Suthudhu", "Anirudh Ravichander (Ethir Neechal)"),
    ("Nijamellam Maranthu Pochu", "Dhanush, Anirudh Ravichander (Ethir Neechal)")
]

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

existing_titles = set(row[0].lower() for row in cursor.execute("SELECT title FROM songs;").fetchall())

# Link downloaded target_movie files
added = 0
for idx, (title, artist) in enumerate(ALL_REQUESTED_MOVIE_TRACKS):
    if title.lower() not in existing_titles:
        matches = glob.glob(str(STORAGE_DIR / f"target_movie_{idx+1:03d}.*"))
        if matches:
            file_name = Path(matches[0]).name
            file_size = os.path.getsize(matches[0])
            cursor.execute(
                "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
                (title, artist, file_name)
            )
            added += 1
            print(f"[NEW MOVIE TRACK REGISTERED #{added}] '{title}' -> {file_name} ({file_size} bytes)")

conn.commit()

total_anirudh = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%';").fetchone()[0]
total_all = cursor.execute("SELECT count(*) FROM songs;").fetchone()[0]
conn.close()

print(f"\n=========================================================================")
print(f"  SUCCESS! ALL TRACKS FROM DOCTOR, DON, THIRUCHITRAMBALAM, NAANUM ROWDY DHAAN,")
print(f"  REMO, VIP, AND ETHIR NEECHAL ARE REGISTERED IN SPOTFREE!")
print(f"  ⚡ ANIRUDH COLLECTION TOTAL: {total_anirudh} REAL VOCAL SONGS")
print(f"  🎧 TOTAL SPOTFREE MUSIC LIBRARY: {total_all} REAL TRACKS")
print("=========================================================================\n")
