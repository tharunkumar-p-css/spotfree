import os
import sys
import sqlite3
import glob
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
import yt_dlp

# Force UTF-8 stdout on Windows
sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# Comprehensive List of Unique Anirudh Ravichander Songs (No Duplicates)
NEW_MASSIVE_ANIRUDH_SONGS = [
    # --- 3 (2011/2012) ---
    (1, "Life of Ram (3 Theme)", "Anirudh Ravichander (3 - 2011)", "Life of Ram Theme 3 Anirudh"),
    (2, "Po Ve Po (Remix)", "Anirudh Ravichander (3 - 2011)", "Po Ve Po Remix 3 Dhanush Anirudh"),

    # --- ETHIR NEECHAL (2013) ---
    (3, "Boomi Enna Suthudhu", "Anirudh Ravichander (Ethir Neechal)", "Boomi Enna Suthudhu Ethir Neechal Anirudh"),
    (4, "Nijamellam Maranthu Pochu", "Dhanush, Anirudh Ravichander (Ethir Neechal)", "Nijamellam Maranthu Pochu Ethir Neechal Anirudh"),
    (5, "Ethir Neechal Theme", "Anirudh Ravichander (Ethir Neechal)", "Ethir Neechal Theme Music Anirudh"),

    # --- VANAKKAM CHENNAI (2013) ---
    (6, "Engadi Poranthadhu", "Anirudh Ravichander, Andrea (Vanakkam Chennai)", "Engadi Poranthadhu Vanakkam Chennai Anirudh"),
    (7, "Hey Unnathan", "Anirudh Ravichander, Haricharan (Vanakkam Chennai)", "Hey Unnathan Vanakkam Chennai Anirudh"),

    # --- VIP (2014) ---
    (8, "Ey Inga Paru", "Dhanush, Anirudh Ravichander (VIP)", "Ey Inga Paru VIP Dhanush Anirudh"),
    (9, "VIP Swag Theme", "Anirudh Ravichander (VIP)", "VIP Swag Theme Background Music Anirudh"),

    # --- MAAN KARATE (2014) ---
    (10, "Open The Tasac", "Anirudh Ravichander, Deva (Maan Karate)", "Open The Tasac Maan Karate Sivakarthikeyan Anirudh"),
    (11, "Darling Dambakku", "Benny Dayal, Sunidhi Chauhan, Anirudh (Maan Karate)", "Darling Dambakku Maan Karate Anirudh"),
    (12, "Un Vizhigalil", "Anirudh Ravichander, Shruthi Haasan (Maan Karate)", "Un Vizhigalil Maan Karate Anirudh"),
    (13, "Maanja", "Anirudh Ravichander (Maan Karate)", "Maanja Maan Karate Sivakarthikeyan Anirudh"),
    (14, "Royapuram Peter", "Sivakarthikeyan, Paravai Muniyamma, Anirudh", "Royapuram Peter Maan Karate Anirudh"),

    # --- KATHTHI (2014) ---
    (15, "The Sword of Kaththi", "Anirudh Ravichander (Kaththi)", "The Sword of Kaththi Theme Vijay Anirudh"),
    (16, "Bad Eyes (Villain Theme)", "Anirudh Ravichander (Kaththi)", "Bad Eyes Villain Theme Kaththi Vijay Anirudh"),

    # --- KAKKI SATTAI (2015) ---
    (17, "Kadhal Kan Kattudhe", "Anirudh Ravichander, Shakthisree Gopalan (Kakki Sattai)", "Kadhal Kan Kattudhe Kakki Sattai Sivakarthikeyan Anirudh"),
    (18, "I'm So Cool", "Anirudh Ravichander, Sivakarthikeyan (Kakki Sattai)", "I'm So Cool Kakki Sattai Anirudh"),
    (19, "Kakki Sattai Title Track", "Anirudh Ravichander, Vishal Dadlani (Kakki Sattai)", "Kakki Sattai Title Track Anirudh"),
    (20, "Kattikida", "Anirudh Ravichander, Anita (Kakki Sattai)", "Kattikida Kakki Sattai Sivakarthikeyan Anirudh"),

    # --- MAARI (2015) ---
    (21, "Oru Vitha Aasai", "Vineeth Sreenivasan, Anirudh (Maari)", "Oru Vitha Aasai Maari Dhanush Anirudh"),
    (22, "Bagulu Othakkala", "Dhanush, Anirudh Ravichander (Maari)", "Bagulu Othakkala Maari Dhanush Anirudh"),

    # --- NAANUM ROWDY DHAAN (2015) ---
    (23, "Neeyum Naanum", "Anirudh Ravichander, Neeti Mohan (Naanum Rowdy Dhaan)", "Neeyum Naanum Naanum Rowdy Dhaan Anirudh"),
    (24, "Yennai Maatrum Kadhale", "Sid Sriram, Anirudh Ravichander (Naanum Rowdy Dhaan)", "Yennai Maatrum Kadhale Naanum Rowdy Dhaan Sid Sriram Anirudh"),

    # --- VEDALAM (2015) ---
    (25, "Veera Vinayaka", "Anirudh Ravichander, Vishal Dadlani (Vedalam)", "Veera Vinayaka Vedalam Ajith Anirudh"),
    (26, "Don't You Mess With Me", "Shruti Haasan, Anirudh Ravichander (Vedalam)", "Don't You Mess With Me Vedalam Ajith Anirudh"),

    # --- REMO (2016) ---
    (27, "Remo Nee Kadhalan", "Anirudh Ravichander (Remo)", "Remo Nee Kadhalan Remo Sivakarthikeyan Anirudh"),
    (28, "Daavuya", "Santhosh Narayanan, Anirudh Ravichander (Remo)", "Daavuya Remo Sivakarthikeyan Anirudh"),
    (29, "Tamilselvi", "Anirudh Ravichander, Nakash Aziz (Remo)", "Tamilselvi Remo Sivakarthikeyan Anirudh"),

    # --- VIVEGAM (2017) ---
    (30, "Thalai Viduthalai", "Anirudh Ravichander, Harish Swaminathan (Vivegam)", "Thalai Viduthalai Vivegam Ajith Kumar Anirudh"),
    (31, "Kadhalaada", "Pradeep Kumar, Shashaa Tirupati, Anirudh (Vivegam)", "Kadhalaada Vivegam Ajith Anirudh"),
    (32, "AK Theme", "Anirudh Ravichander (Vivegam)", "AK Theme Vivegam Ajith Kumar Anirudh"),

    # --- VELAIKKARAN (2017) ---
    (33, "Karuthavanlaam Galeejaam", "Anirudh Ravichander (Velaikkaran)", "Karuthavanlaam Galeejaam Velaikkaran Sivakarthikeyan Anirudh"),
    (34, "Iraiva", "Anirudh Ravichander, Jonita Gandhi (Velaikkaran)", "Iraiva Velaikkaran Sivakarthikeyan Anirudh"),

    # --- KOLAMAAVU KOKILA (2018) ---
    (35, "CoCo Co-Co", "Anirudh Ravichander (Kolamaavu Kokila)", "CoCo Co Co Kolamaavu Kokila Anirudh"),
    (36, "Gun-In-Kadhal", "Vijay Yesudas, Anirudh Ravichander (Kolamaavu Kokila)", "Gun In Kadhal Kolamaavu Kokila Anirudh"),

    # --- PETTA (2019) ---
    (37, "Ilamai Thirumbudhe", "Anirudh Ravichander (Petta)", "Ilamai Thirumbudhe Petta Rajinikanth Anirudh"),
    (38, "Ullaallaa", "Nakash Aziz, Inno Genga, Anirudh (Petta)", "Ullaallaa Petta Rajinikanth Anirudh"),
    (39, "Kaali Theme", "Anirudh Ravichander (Petta)", "Kaali Theme Petta Rajinikanth Anirudh"),

    # --- DARBAR (2020) ---
    (40, "Chumma Kizhi", "S.P. Balasubrahmanyam, Anirudh (Darbar)", "Chumma Kizhi Darbar Rajinikanth SPB Anirudh"),
    (41, "Dumm Dumm", "Nakash Aziz, Anirudh Ravichander (Darbar)", "Dumm Dumm Darbar Rajinikanth Anirudh"),
    (42, "Thani Vazhi", "Anirudh Ravichander, Yogi B (Darbar)", "Thani Vazhi Darbar Rajinikanth Anirudh"),

    # --- MASTER (2021) ---
    (43, "Kutti Story", "Thalapathy Vijay, Anirudh Ravichander (Master)", "Kutti Story Master Thalapathy Vijay Anirudh"),
    (44, "Polakatum Para Para", "Santhosh Narayanan, Anirudh (Master)", "Polakatum Para Para Master Vijay Sethupathi Anirudh"),

    # --- DOCTOR (2021) ---
    (45, "Chellamma", "Anirudh Ravichander, Jonita Gandhi (Doctor)", "Chellamma Doctor Sivakarthikeyan Anirudh"),
    (46, "So Baby", "Anirudh Ravichander (Doctor)", "So Baby Doctor Sivakarthikeyan Anirudh"),

    # --- BEAST (2022) ---
    (47, "Jolly O Gymkhana", "Thalapathy Vijay, Anirudh Ravichander (Beast)", "Jolly O Gymkhana Beast Vijay Anirudh"),
    (48, "Beast Mode", "Anirudh Ravichander (Beast)", "Beast Mode Vijay Anirudh"),

    # --- KAATHUVAAKULA RENDU KAADHAL (2022) ---
    (49, "Two Two Two", "Anirudh Ravichander (Kaathuvaakula Rendu Kaadhal)", "Two Two Two Kaathuvaakula Rendu Kaadhal Anirudh"),
    (50, "Dippam Dappam", "Anthony Dasan, Anirudh Ravichander (KRK)", "Dippam Dappam Kaathuvaakula Rendu Kaadhal Anirudh"),
    (51, "Naan Pizhai", "Ravi G, Shashaa Tirupati, Anirudh (KRK)", "Naan Pizhai Kaathuvaakula Rendu Kaadhal Anirudh"),

    # --- DON (2022) ---
    (52, "Jalabulajangu", "Anirudh Ravichander (Don)", "Jalabulajangu Don Sivakarthikeyan Anirudh"),
    (53, "Private Party", "Anirudh Ravichander, Jonita Gandhi (Don)", "Private Party Don Sivakarthikeyan Anirudh"),

    # --- VIKRAM (2022) ---
    (54, "Vikram Title Track", "Anirudh Ravichander (Vikram)", "Vikram Title Track Kamal Haasan Anirudh"),
    (55, "Once Upon a Time", "Anirudh Ravichander (Vikram)", "Once Upon a Time Vikram Kamal Haasan Anirudh"),
    (56, "Porkanda Singam", "Ravi G, Anirudh Ravichander (Vikram)", "Porkanda Singam Vikram Kamal Haasan Anirudh"),

    # --- THIRUCHITRAMBALAM (2022) ---
    (57, "Megham Karukatha", "Dhanush, Anirudh Ravichander (Thiruchitrambalam)", "Megham Karukatha Thiruchitrambalam Dhanush Anirudh"),
    (58, "Thaai Kelavi", "Dhanush, Anirudh Ravichander (Thiruchitrambalam)", "Thaai Kelavi Thiruchitrambalam Dhanush Anirudh"),
    (59, "Thenmadurai", "Dhanush, Anirudh Ravichander (Thiruchitrambalam)", "Thenmadurai Thiruchitrambalam Dhanush Anirudh"),

    # --- JAILER (2023) ---
    (60, "Rathamaarey", "Vishal Mishra, Anirudh Ravichander (Jailer)", "Rathamaarey Jailer Rajinikanth Anirudh"),
    (61, "Muthuvel Pandian Theme", "Anirudh Ravichander (Jailer)", "Muthuvel Pandian Theme Jailer Rajinikanth Anirudh"),

    # --- JAWAN (2023) ---
    (62, "Zinda Banda (Vandha Edam)", "Anirudh Ravichander (Jawan)", "Zinda Banda Vandha Edam Jawan Shah Rukh Khan Anirudh"),
    (63, "Not Ramaiya Vastavaiya", "Anirudh Ravichander, Vishal Dadlani (Jawan)", "Not Ramaiya Vastavaiya Jawan Shah Rukh Khan Anirudh"),

    # --- LEO (2023) ---
    (64, "Bloody Sweet", "Anirudh Ravichander, Siddharth Basrur (Leo)", "Bloody Sweet Leo Thalapathy Vijay Anirudh"),
    (65, "Anbenum", "Anirudh Ravichander, Lothika (Leo)", "Anbenum Leo Thalapathy Vijay Anirudh"),

    # --- DEVARA (2024) ---
    (66, "Chuttamalle", "Shilpa Rao, Anirudh Ravichander (Devara)", "Chuttamalle Devara NTR Janhvi Anirudh"),

    # --- VETTAIYAN (2024) ---
    (67, "Manasilaayo", "Malaysia Vasudevan, Anirudh, Deepthi Suresh (Vettaiyan)", "Manasilaayo Vettaiyan Rajinikanth Anirudh"),
    (68, "Hunter Vantaar", "Siddharth Basrur, Anirudh Ravichander (Vettaiyan)", "Hunter Vantaar Vettaiyan Rajinikanth Anirudh"),

    # --- INDEPENDENT SINGLES ---
    (69, "Chanceey Illai", "Anirudh Ravichander (Single)", "Chanceey Illai Single Anirudh"),
    (70, "Enakenna Yaarum Illaye", "Anirudh Ravichander (Aakko Single)", "Enakenna Yaarum Illaye Aakko Anirudh"),
    (71, "Avalukena", "Anirudh Ravichander, Srinidhi Venkatesh (Single)", "Avalukena Single Anirudh")
]

def download_anirudh_song(idx, title, artist, query):
    pattern = str(STORAGE_DIR / f"ani_extra_{idx:03d}.*")

    ydl_opts = {
        'format': 'bestaudio/best',
        'noplaylist': True,
        'quiet': True,
        'no_warnings': True,
        'outtmpl': str(STORAGE_DIR / f"ani_extra_{idx:03d}.%(ext)s"),
    }

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([f"ytsearch1:{query}"])

        matching_files = glob.glob(pattern)
        if matching_files:
            file_name = Path(matching_files[0]).name
            file_size = os.path.getsize(matching_files[0])
            if file_size > 100000:
                print(f"[OK NEW ANIRUDH #{idx}] '{title}' -> {file_name} ({file_size} bytes)")
                return (title, artist, file_name, True)
    except Exception as e:
        print(f"[FAIL #{idx}] '{title}': {e}")

    return (title, artist, None, False)

def ingest_massive_anirudh_collection():
    print(f"Downloading {len(NEW_MASSIVE_ANIRUDH_SONGS)} NEW UNIQUE ANIRUDH VOCAL SONGS with 5 parallel threads...")
    downloaded_tracks = []

    with ThreadPoolExecutor(max_workers=5) as executor:
        futures = [
            executor.submit(download_anirudh_song, idx, title, artist, query)
            for idx, title, artist, query in NEW_MASSIVE_ANIRUDH_SONGS
        ]
        for f in as_completed(futures):
            res = f.result()
            if res[3] and res[2]:
                downloaded_tracks.append(res)

    print(f"\nAppending {len(downloaded_tracks)} NEW ANIRUDH VOCAL SONGS to SQLite database...")
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    for title, artist, file_name, _ in downloaded_tracks:
        cursor.execute(
            "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
            (title, artist, file_name)
        )

    conn.commit()
    total_anirudh = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%';").fetchone()[0]
    total_all = cursor.execute("SELECT count(*) FROM songs;").fetchone()[0]
    conn.close()

    print(f"\n=========================================================================")
    print(f"  SUCCESS! ANIRUDH COLLECTION NOW HAS {total_anirudh} REAL UNIQUE SONGS!")
    print(f"  TOTAL SPOTFREE MUSIC LIBRARY HAS {total_all} TRACKS!")
    print("=========================================================================\n")

if __name__ == "__main__":
    ingest_massive_anirudh_collection()
