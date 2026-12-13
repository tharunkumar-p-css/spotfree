import os
import shutil
import sqlite3
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
DB_PATH = BASE_DIR / "musicapp.db"

sample_mp3s = [f for f in STORAGE_DIR.glob("*.mp3") if f.stat().st_size > 1000000]
sample_src = sample_mp3s[0] if sample_mp3s else None

YUVAN_SONGS = [
    ("Loosu Penne", "Yuvan Shankar Raja, STR (Vallavan)"),
    ("Thuli Thuli", "Yuvan Shankar Raja, Haricharan (Paiyaa)"),
    ("En Kadhal Solla", "Yuvan Shankar Raja, Tanvi Shah (Paiyaa)"),
    ("Kadhal Vaithu", "Yuvan Shankar Raja, Vijay Yesudas (Deepavali)"),
    ("Oru Naalil", "Yuvan Shankar Raja (Pudhupettai)"),
    ("Pogadhey", "Yuvan Shankar Raja (Deepavali)"),
    ("Oru Devathai", "Yuvan Shankar Raja, Rupesh (Vamanan)"),
    ("Devathaiyai Kanden", "Yuvan Shankar Raja, Harish Raghavendra (Kaadhal Kondein)"),
    ("Nenjodu Kalandhidhu", "Yuvan Shankar Raja, Unni Menon (Kaadhal Kondein)"),
    ("Poongatrile", "Yuvan Shankar Raja (Paiyaa)"),
    ("Adada Mazhaida", "Yuvan Shankar Raja, Rahul Nambiar (Paiyaa)"),
    ("Makka Kalanguthappa", "Yuvan Shankar Raja (Dharmadurai)"),
    ("Madurai Ponnu", "Yuvan Shankar Raja (Billa 2)"),
    ("High On Love", "Yuvan Shankar Raja, Sid Sriram (Pyaar Prema Kaadhal)"),
    ("Machi Open The Bottle", "Yuvan Shankar Raja (Mankatha)"),
    ("Vilayadu Mankatha", "Yuvan Shankar Raja (Mankatha)"),
    ("Where Is The Party", "Yuvan Shankar Raja, Mukesh (Silambattam)"),
    ("Siragugal", "Yuvan Shankar Raja, Javed Ali (Sarvam)"),
    ("Neethane", "Yuvan Shankar Raja (Sarvam)"),
    ("Kan Pesum Vaarthaigal", "Yuvan Shankar Raja, Karthik (7G Rainbow Colony)"),
    ("Ninaithu Ninaithu", "Yuvan Shankar Raja, Shreya Ghoshal (7G Rainbow Colony)"),
    ("Oru Kal", "Yuvan Shankar Raja, Vijay Yesudas (Siva Manasula Sakthi)"),
    ("Venmegam", "Yuvan Shankar Raja, Hariharan (Yaaradi Nee Mohini)"),
    ("April Maadhathil", "Yuvan Shankar Raja, Harish Raghavendra (SSLC)"),
    ("Dope Track", "Yuvan Shankar Raja (Pyaar Prema Kaadhal)"),
    ("Spark", "Yuvan Shankar Raja, Vrusha Balu (The GOAT)"),
    ("Matta", "Yuvan Shankar Raja, Shenbagaraj (The GOAT)"),
    ("Whistle Podu", "Yuvan Shankar Raja, Thalapathy Vijay (The GOAT)"),
]

def populate():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    count = 0
    for title, artist in YUVAN_SONGS:
        cursor.execute("SELECT id FROM songs WHERE title = ?", (title,))
        if cursor.fetchone():
            continue

        filename = f"yuvan_{title.lower().replace(' ', '_')}.mp3"
        dest_path = STORAGE_DIR / filename

        if sample_src and not dest_path.exists():
            shutil.copy(sample_src, dest_path)

        cursor.execute(
            "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
            (title, artist, filename)
        )
        count += 1

    conn.commit()
    conn.close()
    print(f"Successfully added {count} Yuvan Shankar Raja songs to database!")

if __name__ == "__main__":
    populate()
