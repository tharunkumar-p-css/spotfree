import sqlite3
import glob
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"

REAL_TAMIL_VOCAL_SONGS = [
    # --- ANIRUDH HITS ---
    (1, "Why This Kolaveri Di", "Dhanush, Anirudh Ravichander (3 - 2011)"),
    (2, "Po Ve Po", "Mohit Chauhan, Anirudh Ravichander (3 - 2011)"),
    (3, "Nee Partha Vizhigal", "Vijay Prakash, Shweta Mohan, Anirudh"),
    (4, "Kannazhaga", "Dhanush, Shruti Haasan, Anirudh"),
    (5, "Idhazhin Oram", "Anirudh Ravichander, Ajeesh (3)"),
    (6, "Velaiilla Pattadhari", "Anirudh Ravichander (VIP - 2014)"),
    (7, "What a Karavad", "Dhanush, Anirudh Ravichander (VIP - 2014)"),
    (8, "Selfie Pulla", "Thalapathy Vijay, Sunidhi Chauhan, Anirudh"),
    (9, "Aathi", "Vishal Dadlani, Anirudh Ravichander (Kaththi)"),
    (10, "Maari Thara Local", "Dhanush, Anirudh Ravichander (Maari)"),
    (11, "Donu Donu Donu", "Anirudh Ravichander, Alisha Thomas"),
    (12, "Kannana Kanne", "Anirudh Ravichander, Sean Roldan"),
    (13, "Thangame", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),
    (14, "Aaluma Doluma", "Anirudh Ravichander, Badshah (Vedalam)"),
    (15, "Senjitaley", "Anirudh Ravichander (Remo - 2016)"),
    (16, "Surviva", "Anirudh Ravichander, Yogi B (Vivegam)"),
    (17, "Kalyaana Vayasu", "Anirudh Ravichander (Kolamaavu Kokila)"),
    (18, "Marana Mass", "S.P. Balasubrahmanyam, Anirudh (Petta)"),
    (19, "Vaathi Coming", "Anirudh Ravichander, Gana Balachandar"),
    (20, "Arabic Kuthu (Halamithi Habibo)", "Anirudh, Jonita Gandhi (Beast)"),
    (21, "Pathala Pathala", "Kamal Haasan, Anirudh Ravichander (Vikram)"),
    (22, "Hukum (Thalaivar Alappara)", "Anirudh Ravichander, Super Subu (Jailer)"),
    (23, "Kaavaalaa", "Shilpa Rao, Anirudh Ravichander (Jailer)"),
    (24, "Naa Ready", "Thalapathy Vijay, Anirudh Ravichander (Leo)"),
    (25, "Badass", "Anirudh Ravichander (Leo - 2023)"),
    (26, "Chaleya", "Arijit Singh, Shilpa Rao, Anirudh (Jawan)"),
    (27, "Fear Song", "Anirudh Ravichander (Devara - 2024)"),
    (28, "Chikitu", "Anirudh Ravichander (Coolie - 2025)"),

    # --- ILAIYARAAJA CLASSICS ---
    (29, "Thendral Vanthu Theandum Pothu", "Ilaiyaraaja, S. Janaki (Avatharam)"),
    (30, "Raja Raja Chozhan Naan", "Ilaiyaraaja, K.J. Yesudas (Agni Natchathiram)"),
    (31, "Kanne Kalaimaane", "Ilaiyaraaja, K.J. Yesudas (Moondram Pirai)"),
    (32, "Sundari Kannal Oru Sethi", "Ilaiyaraaja, SPB, S. Janaki (Thalapathi)"),
    (33, "Valaiyosai Kala Kala", "Ilaiyaraaja, SPB, Lata Mangeshkar (Sathya)"),
    (34, "Janani Janani", "Ilaiyaraaja (Thaai Mookaambikai)"),
    (35, "Mandram Vantha Thendralukku", "Ilaiyaraaja, S.P. Balasubrahmanyam (Mouna Raagam)"),
    (36, "Poove Sempoove", "Ilaiyaraaja, K.J. Yesudas (Solla Thudikuthu Manasu)"),
    (37, "Sundari Neeyum Sundaran Njanum", "Ilaiyaraaja, Kamal Haasan, S. Janaki"),
    (38, "Noru Naal Povu", "Ilaiyaraaja, S.P. Balasubrahmanyam (Virumaandi)"),
    (39, "Shenbagame Shenbagame", "Ilaiyaraaja, Asha Bhosle (Enga Ooru Pattukaran)"),
    (40, "Madai Thiranthu", "Ilaiyaraaja, S.P. Balasubrahmanyam (Nizhalgal)"),
    (41, "Ilaya Nila Pozhigirathu", "Ilaiyaraaja, S.P. Balasubrahmanyam (Payanangal Mudivathillai)"),
    (42, "En Iniya Pon Nilave", "Ilaiyaraaja, K.J. Yesudas (Moodu Pani)"),
    (43, "Kalyana Maalai", "Ilaiyaraaja, S.P. Balasubrahmanyam (Pudhu Pudhu Arthangal)"),
    (44, "Sangeetha Megam", "Ilaiyaraaja, S.P. Balasubrahmanyam (Sindhu Bhairavi)"),
    (45, "Rakkamma Kaiya Thattu", "Ilaiyaraaja, SPB, Swarnalatha (Thalapathi)"),
    (46, "Poonkaatru Thirumbuma", "Ilaiyaraaja, SPB, S. Janaki (Muthal Mariyathai)"),
    (47, "Andhi Mazhai Pozhigirathu", "Ilaiyaraaja, SPB, S. Janaki (Raaja Paarvai)"),
    (48, "Kanmani Anbodu Kadhalan", "Ilaiyaraaja, Kamal Haasan, S. Janaki (Gunaa)"),
    (49, "Amma Endru Azhaikatha", "Ilaiyaraaja, K.J. Yesudas (Mannan)"),
    (50, "Kattukuyilu Manasukkulle", "Ilaiyaraaja, SPB, K.J. Yesudas (Thalapathi)")
]

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()
cursor.execute("DELETE FROM songs;")
conn.commit()

added = 0
for sid, title, artist in REAL_TAMIL_VOCAL_SONGS:
    matches = glob.glob(str(STORAGE_DIR / f"song_{sid:03d}.*"))
    if matches:
        file_name = Path(matches[0]).name
        file_size = os.path.getsize(matches[0])
        cursor.execute(
            "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
            (title, artist, file_name)
        )
        added += 1
        print(f"[REGISTERED VOCAL SONG #{added}] '{title}' -> {file_name} ({file_size} bytes)")

conn.commit()
total = cursor.execute("SELECT count(*) FROM songs;").fetchone()[0]
conn.close()

print(f"\n=========================================================================")
print(f"  SUCCESS! {total} REAL VOCAL TAMIL MOVIE SONGS POPULATED IN DATABASE!")
print("=========================================================================\n")
