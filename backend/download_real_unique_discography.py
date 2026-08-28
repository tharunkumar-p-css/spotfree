import os
import sys
import sqlite3
import glob
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
import yt_dlp

# Force UTF-8 stdout
sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# 100% Real Vocal Song Queries
REAL_TAMIL_VOCAL_SONGS = [
    # --- ANIRUDH HITS ---
    (1, "Why This Kolaveri Di", "Dhanush, Anirudh Ravichander (3 - 2011)", "Why This Kolaveri Di Official Audio Song 3 Dhanush Anirudh"),
    (2, "Po Ve Po", "Mohit Chauhan, Anirudh Ravichander (3 - 2011)", "Po Ve Po Official Audio Song 3 Dhanush Anirudh"),
    (3, "Nee Partha Vizhigal", "Vijay Prakash, Shweta Mohan, Anirudh", "Nee Partha Vizhigal Official Audio Song 3 Dhanush Anirudh"),
    (4, "Kannazhaga", "Dhanush, Shruti Haasan, Anirudh", "Kannazhaga Official Audio Song 3 Dhanush Anirudh"),
    (5, "Idhazhin Oram", "Anirudh Ravichander, Ajeesh (3)", "Idhazhin Oram Official Audio Song 3 Dhanush Anirudh"),
    (6, "Velaiilla Pattadhari", "Anirudh Ravichander (VIP - 2014)", "Velaiilla Pattadhari Title Song Dhanush Anirudh"),
    (7, "What a Karavad", "Dhanush, Anirudh Ravichander (VIP - 2014)", "What a Karavad VIP Dhanush Anirudh"),
    (8, "Selfie Pulla", "Thalapathy Vijay, Sunidhi Chauhan, Anirudh", "Selfie Pulla Kaththi Vijay Anirudh"),
    (9, "Aathi", "Vishal Dadlani, Anirudh Ravichander (Kaththi)", "Aathi Kaththi Vijay Anirudh"),
    (10, "Maari Thara Local", "Dhanush, Anirudh Ravichander (Maari)", "Maari Thara Local Dhanush Anirudh"),
    (11, "Donu Donu Donu", "Anirudh Ravichander, Alisha Thomas", "Donu Donu Donu Maari Dhanush Anirudh"),
    (12, "Kannana Kanne", "Anirudh Ravichander, Sean Roldan", "Kannana Kanne Naanum Rowdy Dhaan Anirudh"),
    (13, "Thangame", "Anirudh Ravichander (Naanum Rowdy Dhaan)", "Thangame Naanum Rowdy Dhaan Anirudh"),
    (14, "Aaluma Doluma", "Anirudh Ravichander, Badshah (Vedalam)", "Aaluma Doluma Vedalam Ajith Anirudh"),
    (15, "Senjitaley", "Anirudh Ravichander (Remo - 2016)", "Senjitaley Remo Sivakarthikeyan Anirudh"),
    (16, "Surviva", "Anirudh Ravichander, Yogi B (Vivegam)", "Surviva Vivegam Ajith Kumar Anirudh"),
    (17, "Kalyaana Vayasu", "Anirudh Ravichander (Kolamaavu Kokila)", "Kalyaana Vayasu Kolamaavu Kokila Anirudh"),
    (18, "Marana Mass", "S.P. Balasubrahmanyam, Anirudh (Petta)", "Marana Mass Petta Rajinikanth Anirudh"),
    (19, "Vaathi Coming", "Anirudh Ravichander, Gana Balachandar", "Vaathi Coming Master Vijay Anirudh"),
    (20, "Arabic Kuthu (Halamithi Habibo)", "Anirudh, Jonita Gandhi (Beast)", "Arabic Kuthu Halamithi Habibo Beast Vijay Anirudh"),
    (21, "Pathala Pathala", "Kamal Haasan, Anirudh Ravichander (Vikram)", "Pathala Pathala Vikram Kamal Haasan Anirudh"),
    (22, "Hukum (Thalaivar Alappara)", "Anirudh Ravichander, Super Subu (Jailer)", "Hukum Thalaivar Alappara Jailer Rajinikanth Anirudh"),
    (23, "Kaavaalaa", "Shilpa Rao, Anirudh Ravichander (Jailer)", "Kaavaalaa Jailer Rajinikanth Tamannaah Anirudh"),
    (24, "Naa Ready", "Thalapathy Vijay, Anirudh Ravichander (Leo)", "Naa Ready Leo Thalapathy Vijay Anirudh"),
    (25, "Badass", "Anirudh Ravichander (Leo - 2023)", "Badass Leo Vijay Anirudh"),
    (26, "Chaleya", "Arijit Singh, Shilpa Rao, Anirudh (Jawan)", "Chaleya Jawan Shah Rukh Khan Anirudh"),
    (27, "Fear Song", "Anirudh Ravichander (Devara - 2024)", "Fear Song Devara NTR Anirudh"),
    (28, "Chikitu", "Anirudh Ravichander (Coolie - 2025)", "Chikitu Coolie Rajinikanth Anirudh"),

    # --- ILAIYARAAJA CLASSICS ---
    (29, "Thendral Vanthu Theandum Pothu", "Ilaiyaraaja, S. Janaki (Avatharam)", "Thendral Vanthu Theandum Pothu Avatharam Ilaiyaraaja Janaki"),
    (30, "Raja Raja Chozhan Naan", "Ilaiyaraaja, K.J. Yesudas (Agni Natchathiram)", "Raja Raja Chozhan Naan Agni Natchathiram Yesudas Ilaiyaraaja"),
    (31, "Kanne Kalaimaane", "Ilaiyaraaja, K.J. Yesudas (Moondram Pirai)", "Kanne Kalaimaane Moondram Pirai Kamal Haasan Yesudas Ilaiyaraaja"),
    (32, "Sundari Kannal Oru Sethi", "Ilaiyaraaja, SPB, S. Janaki (Thalapathi)", "Sundari Kannal Oru Sethi Thalapathi Rajinikanth SPB Janaki Ilaiyaraaja"),
    (33, "Valaiyosai Kala Kala", "Ilaiyaraaja, SPB, Lata Mangeshkar (Sathya)", "Valaiyosai Kala Kala Sathya Kamal Haasan SPB Lata Ilaiyaraaja"),
    (34, "Janani Janani", "Ilaiyaraaja (Thaai Mookaambikai)", "Janani Janani Thaai Mookaambikai Ilaiyaraaja original song"),
    (35, "Mandram Vantha Thendralukku", "Ilaiyaraaja, S.P. Balasubrahmanyam (Mouna Raagam)", "Mandram Vantha Thendralukku Mouna Raagam Mohan SPB Ilaiyaraaja"),
    (36, "Poove Sempoove", "Ilaiyaraaja, K.J. Yesudas (Solla Thudikuthu Manasu)", "Poove Sempoove Solla Thudikuthu Manasu Yesudas Ilaiyaraaja"),
    (37, "Sundari Neeyum Sundaran Njanum", "Ilaiyaraaja, Kamal Haasan, S. Janaki", "Sundari Neeyum Sundaran Njanum Michael Madana Kama Rajan Kamal Janaki Ilaiyaraaja"),
    (38, "Noru Naal Povu", "Ilaiyaraaja, S.P. Balasubrahmanyam (Virumaandi)", "Unna Vida Virumaandi Kamal Haasan Shreya Ghoshal Ilaiyaraaja"),
    (39, "Shenbagame Shenbagame", "Ilaiyaraaja, Asha Bhosle (Enga Ooru Pattukaran)", "Shenbagame Shenbagame Enga Ooru Pattukaran Asha Bhosle Ilaiyaraaja"),
    (40, "Madai Thiranthu", "Ilaiyaraaja, S.P. Balasubrahmanyam (Nizhalgal)", "Madai Thiranthu Nizhalgal SPB Ilaiyaraaja"),
    (41, "Ilaya Nila Pozhigirathu", "Ilaiyaraaja, S.P. Balasubrahmanyam (Payanangal Mudivathillai)", "Ilaya Nila Pozhigirathu Payanangal Mudivathillai SPB Ilaiyaraaja"),
    (42, "En Iniya Pon Nilave", "Ilaiyaraaja, K.J. Yesudas (Moodu Pani)", "En Iniya Pon Nilave Moodu Pani Yesudas Ilaiyaraaja"),
    (43, "Kalyana Maalai", "Ilaiyaraaja, S.P. Balasubrahmanyam (Pudhu Pudhu Arthangal)", "Kalyana Maalai Pudhu Pudhu Arthangal SPB Ilaiyaraaja"),
    (44, "Sangeetha Megam", "Ilaiyaraaja, S.P. Balasubrahmanyam (Sindhu Bhairavi)", "Sangeetha Megam Sindhu Bhairavi SPB Ilaiyaraaja"),
    (45, "Rakkamma Kaiya Thattu", "Ilaiyaraaja, SPB, Swarnalatha (Thalapathi)", "Rakkamma Kaiya Thattu Thalapathi Rajinikanth SPB Ilaiyaraaja"),
    (46, "Poonkaatru Thirumbuma", "Ilaiyaraaja, SPB, S. Janaki (Muthal Mariyathai)", "Poonkaatru Thirumbuma Muthal Mariyathai Sivaji SPB Janaki Ilaiyaraaja"),
    (47, "Andhi Mazhai Pozhigirathu", "Ilaiyaraaja, SPB, S. Janaki (Raaja Paarvai)", "Andhi Mazhai Pozhigirathu Raaja Paarvai Kamal SPB Janaki Ilaiyaraaja"),
    (48, "Kanmani Anbodu Kadhalan", "Ilaiyaraaja, Kamal Haasan, S. Janaki (Gunaa)", "Kanmani Anbodu Kadhalan Gunaa Kamal Haasan Janaki Ilaiyaraaja"),
    (49, "Amma Endru Azhaikatha", "Ilaiyaraaja, K.J. Yesudas (Mannan)", "Amma Endru Azhaikatha Mannan Rajinikanth Yesudas Ilaiyaraaja"),
    (50, "Kattukuyilu Manasukkulle", "Ilaiyaraaja, SPB, K.J. Yesudas (Thalapathi)", "Kattukuyilu Manasukkulle Thalapathi Rajinikanth Mammootty SPB Yesudas Ilaiyaraaja")
]

def download_track(sid, title, artist, search_query):
    pattern = str(STORAGE_DIR / f"song_{sid:03d}.*")

    ydl_opts = {
        'format': 'bestaudio/best',
        'noplaylist': True,
        'quiet': True,
        'no_warnings': True,
        'outtmpl': str(STORAGE_DIR / f"song_{sid:03d}.%(ext)s"),
    }

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([f"ytsearch1:{search_query}"])

        matching_files = glob.glob(pattern)
        if matching_files:
            target_path = matching_files[0]
            file_name = Path(target_path).name
            file_size = os.path.getsize(target_path)
            if file_size > 100000:
                print(f"[OK REAL VOCAL #{sid}] '{title}' -> {file_name} ({file_size} bytes)")
                return (sid, title, artist, file_name, True)
    except Exception as e:
        print(f"[FAIL #{sid}] '{title}': {e}")

    return (sid, title, artist, None, False)

def rebuild_clean_real_library():
    print("Clearing SQLite database and old storage files...")
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("DELETE FROM songs;")
    conn.commit()

    for f in STORAGE_DIR.glob("*.*"):
        try:
            os.remove(f)
        except Exception:
            pass

    print(f"Downloading {len(REAL_TAMIL_VOCAL_SONGS)} REAL VOCAL TAMIL MOVIE SONGS using 5 parallel workers...")
    successful = []

    with ThreadPoolExecutor(max_workers=5) as executor:
        futures = [
            executor.submit(download_track, sid, title, artist, query)
            for sid, title, artist, query in REAL_TAMIL_VOCAL_SONGS
        ]
        for f in as_completed(futures):
            res = f.result()
            if res[4] and res[3]:
                successful.append(res)

    print(f"\nWriting {len(successful)} REAL VOCAL SONGS into SQLite database...")
    for sid, title, artist, file_path, _ in sorted(successful, key=lambda x: x[0]):
        cursor.execute(
            "INSERT INTO songs (id, title, artist, file_path) VALUES (?, ?, ?, ?)",
            (sid, title, artist, file_path)
        )

    conn.commit()
    count = cursor.execute("SELECT count(*) FROM songs;").fetchone()[0]
    conn.close()

    print(f"\n=========================================================================")
    print(f"  INSTALLED {count} REAL VOCAL TAMIL MOVIE SONGS IN SPOTFREE!")
    print("=========================================================================\n")

if __name__ == "__main__":
    rebuild_clean_real_library()
