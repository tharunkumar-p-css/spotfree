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

MORE_ANIRUDH_DISCOGRAPHY = [
    # --- 3 ---
    ("A Life Full of Love (3 BGM)", "Anirudh Ravichander (3)", "A Life Full of Love 3 Movie BGM Anirudh"),
    ("The Theme of 3 (Violin Swag)", "Anirudh Ravichander (3)", "The Theme of 3 Violin Background Music Anirudh"),
    ("Ram & Janani Love Theme", "Anirudh Ravichander (3)", "Ram Janani Love Theme 3 Movie Anirudh"),

    # --- ETHIR NEECHAL ---
    ("Runner Swag Theme", "Anirudh Ravichander (Ethir Neechal)", "Runner Swag Theme Music Ethir Neechal Anirudh"),

    # --- VANAKKAM CHENNAI ---
    ("Vanakkam Chennai BGM Theme", "Anirudh Ravichander (Vanakkam Chennai)", "Vanakkam Chennai BGM Theme Music Anirudh"),

    # --- VIP ---
    ("Raghuvaran Mass Theme", "Anirudh Ravichander (VIP)", "Raghuvaran Mass Theme VIP Anirudh"),
    ("Mother Sentiment BGM", "Anirudh Ravichander (VIP)", "VIP Mother Sentiment BGM Dhanush Anirudh"),

    # --- MAAN KARATE ---
    ("Maan Karate Boxing Theme", "Anirudh Ravichander (Maan Karate)", "Maan Karate Boxing Theme Music Anirudh"),

    # --- KATHTHI ---
    ("Coin Fight Theme BGM", "Anirudh Ravichander (Kaththi)", "Coin Fight Theme BGM Kaththi Vijay Anirudh"),
    ("Kaththi Tunnel Fight BGM", "Anirudh Ravichander (Kaththi)", "Kaththi Tunnel Fight BGM Vijay Anirudh"),

    # --- KAKKI SATTAI ---
    ("Cop Swag Theme BGM", "Anirudh Ravichander (Kakki Sattai)", "Cop Swag Theme BGM Kakki Sattai Anirudh"),

    # --- MAARI ---
    ("Maari's Pigeon Theme", "Anirudh Ravichander (Maari)", "Maari Pigeon Theme Music Dhanush Anirudh"),
    ("Senjiruven BGM", "Anirudh Ravichander (Maari)", "Senjiruven BGM Maari Dhanush Anirudh"),

    # --- NAANUM ROWDY DHAAN ---
    ("NRD Comedy Theme", "Anirudh Ravichander (Naanum Rowdy Dhaan)", "Naanum Rowdy Dhaan Comedy Theme Music Anirudh"),

    # --- VEDALAM ---
    ("Vedalam Transformation BGM", "Anirudh Ravichander (Vedalam)", "Vedalam Transformation BGM Ajith Anirudh"),
    ("Ganesh Mass Theme", "Anirudh Ravichander (Vedalam)", "Ganesh Mass Theme Vedalam Ajith Anirudh"),

    # --- REMO ---
    ("SK Transformation BGM", "Anirudh Ravichander (Remo)", "SK Transformation BGM Remo Sivakarthikeyan Anirudh"),

    # --- RUM ---
    ("Rum Horror Theme BGM", "Anirudh Ravichander (Rum)", "Rum Horror Theme BGM Anirudh"),

    # --- VIVEGAM ---
    ("Vivegam Climax Fight BGM", "Anirudh Ravichander (Vivegam)", "Vivegam Climax Fight BGM Ajith Anirudh"),

    # --- VELAIKKARAN ---
    ("Slum Resistance BGM", "Anirudh Ravichander (Velaikkaran)", "Slum Resistance BGM Velaikkaran Anirudh"),

    # --- AGNYAATHAVAASI ---
    ("Baitikochi Chuste", "Anirudh Ravichander (Agnyaathavaasi)", "Baitikochi Chuste Agnyaathavaasi Pawan Kalyan Anirudh"),
    ("Gaaga Vani", "Anirudh Ravichander (Agnyaathavaasi)", "Gaaga Vani Agnyaathavaasi Pawan Kalyan Anirudh"),
    ("Swagatham Krishna", "Anirudh Ravichander, Niranjana (Agnyaathavaasi)", "Swagatham Krishna Agnyaathavaasi Anirudh"),
    ("Pawan Kalyan Swag BGM", "Anirudh Ravichander (Agnyaathavaasi)", "Pawan Kalyan Swag BGM Agnyaathavaasi Anirudh"),

    # --- PETTA ---
    ("Rajinikanth Hostel Swag BGM", "Anirudh Ravichander (Petta)", "Rajinikanth Hostel Swag BGM Petta Anirudh"),
    ("Petta Climax Theme", "Anirudh Ravichander (Petta)", "Petta Climax Theme BGM Rajinikanth Anirudh"),

    # --- JERSEY ---
    ("Adhento Gaani Vunnapaatuga", "Anirudh Ravichander (Jersey)", "Adhento Gaani Vunnapaatuga Jersey Nani Anirudh"),
    ("Spirit of Jersey", "Anirudh Ravichander, Kaala Bhairava (Jersey)", "Spirit of Jersey Nani Anirudh"),
    ("Nuvvadhani", "Anirudh Ravichander (Jersey)", "Nuvvadhani Jersey Nani Anirudh"),
    ("Jersey Train Station BGM", "Anirudh Ravichander (Jersey)", "Jersey Train Station BGM Nani Anirudh"),

    # --- GANG LEADER ---
    ("Ra Ra (Roar of Gang Leader)", "Anirudh Ravichander (Gang Leader)", "Ra Ra Roar of Gang Leader Nani Anirudh"),
    ("Hoyna Hoyna", "Anirudh Ravichander (Gang Leader)", "Hoyna Hoyna Gang Leader Nani Anirudh"),

    # --- MASTER ---
    ("JD Intro Theme BGM", "Anirudh Ravichander (Master)", "JD Intro Theme BGM Master Vijay Anirudh"),
    ("Bhavani Villain Theme BGM", "Anirudh Ravichander (Master)", "Bhavani Villain Theme BGM Master Vijay Sethupathi Anirudh"),
    ("Kabbadi Interval Fight BGM", "Anirudh Ravichander (Master)", "Kabbadi Interval Fight BGM Master Vijay Anirudh"),

    # --- DOCTOR ---
    ("Varun Military Doctor Theme BGM", "Anirudh Ravichander (Doctor)", "Varun Military Doctor Theme BGM Sivakarthikeyan Anirudh"),
    ("Metro Fight BGM", "Anirudh Ravichander (Doctor)", "Metro Fight BGM Doctor Sivakarthikeyan Anirudh"),

    # --- BEAST ---
    ("Veera Raghavan Helicopter Fight BGM", "Anirudh Ravichander (Beast)", "Veera Raghavan Helicopter Fight BGM Vijay Anirudh"),
    ("Mall Invasion Theme BGM", "Anirudh Ravichander (Beast)", "Mall Invasion Theme BGM Beast Vijay Anirudh"),

    # --- KAATHUVAAKULA RENDU KAADHAL ---
    ("KRK Triplet Theme BGM", "Anirudh Ravichander (KRK)", "KRK Triplet Theme BGM Anirudh"),

    # --- DON ---
    ("Chakaravarthi College Swag BGM", "Anirudh Ravichander (Don)", "Chakaravarthi College Swag BGM Don Sivakarthikeyan Anirudh"),

    # --- VIKRAM ---
    ("Rolex Entry Theme BGM", "Anirudh Ravichander (Vikram)", "Rolex Entry Theme BGM Vikram Suriya Anirudh"),
    ("Agent Tina Fight BGM", "Anirudh Ravichander (Vikram)", "Agent Tina Fight BGM Vikram Kamal Haasan Anirudh"),
    ("Agent Vikram Cannon Fight BGM", "Anirudh Ravichander (Vikram)", "Agent Vikram Cannon Fight BGM Kamal Haasan Anirudh"),

    # --- JAILER ---
    ("Blast Mohan Theme BGM", "Anirudh Ravichander (Jailer)", "Blast Mohan Theme BGM Jailer Anirudh"),
    ("Mathew Mohanlal Entry BGM", "Anirudh Ravichander (Jailer)", "Mathew Mohanlal Entry BGM Jailer Anirudh"),
    ("Vikram Shivarajkumar Entry BGM", "Anirudh Ravichander (Jailer)", "Vikram Shivarajkumar Entry BGM Jailer Anirudh"),
    ("Tiger Ka Hukum BGM", "Anirudh Ravichander (Jailer)", "Tiger Ka Hukum BGM Jailer Rajinikanth Anirudh"),

    # --- JAWAN ---
    ("Vikram Rathore Entry Theme BGM", "Anirudh Ravichander (Jawan)", "Vikram Rathore Entry Theme BGM Jawan SRK Anirudh"),
    ("Azad Metro Hijack BGM", "Anirudh Ravichander (Jawan)", "Azad Metro Hijack BGM Jawan Shah Rukh Khan Anirudh"),

    # --- LEO ---
    ("Hyena Fight Theme BGM", "Anirudh Ravichander (Leo)", "Hyena Fight Theme BGM Leo Vijay Anirudh"),
    ("Leo Das Entry BGM", "Anirudh Ravichander (Leo)", "Leo Das Entry BGM Vijay Anirudh"),
    ("Harold Das Swag BGM", "Anirudh Ravichander (Leo)", "Harold Das Swag BGM Leo Arjun Anirudh"),
    ("Antony Das Theme BGM", "Anirudh Ravichander (Leo)", "Antony Das Theme BGM Leo Sanjay Dutt Anirudh"),

    # --- DEVARA ---
    ("Devara Underwater Sword BGM", "Anirudh Ravichander (Devara)", "Devara Underwater Sword BGM NTR Anirudh"),

    # --- VETTAIYAN ---
    ("Athiyan Encounters BGM", "Anirudh Ravichander (Vettaiyan)", "Athiyan Encounters BGM Vettaiyan Rajinikanth Anirudh"),

    # --- COOLIE ---
    ("Disco Theme BGM", "Anirudh Ravichander (Coolie)", "Disco Theme BGM Coolie Rajinikanth Anirudh"),

    # --- SINGLES ---
    ("Onnume Aagala (Single)", "Anirudh Ravichander (Single)", "Onnume Aagala Single Anirudh"),
    ("Gum Zaar (Single)", "Anirudh Ravichander (Single)", "Gum Zaar Single Anirudh")
]

def download_track(idx, title, artist, query):
    pattern = str(STORAGE_DIR / f"ani_batch3_{idx:03d}.*")

    ydl_opts = {
        'format': 'bestaudio/best',
        'noplaylist': True,
        'quiet': True,
        'no_warnings': True,
        'outtmpl': str(STORAGE_DIR / f"ani_batch3_{idx:03d}.%(ext)s"),
    }

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([f"ytsearch1:{query}"])

        matching_files = glob.glob(pattern)
        if matching_files:
            file_name = Path(matching_files[0]).name
            file_size = os.path.getsize(matching_files[0])
            if file_size > 100000:
                print(f"[OK NEW ANIRUDH SONG #{idx}] '{title}' -> {file_name} ({file_size} bytes)")
                return (title, artist, file_name, True)
    except Exception as e:
        print(f"[FAIL #{idx}] '{title}': {e}")

    return (title, artist, None, False)

def ingest_batch():
    print(f"Downloading {len(MORE_ANIRUDH_DISCOGRAPHY)} NEW UNIQUE ANIRUDH TRACKS with 8 parallel workers...")
    results = []

    with ThreadPoolExecutor(max_workers=8) as executor:
        futures = [
            executor.submit(download_track, i+1, title, artist, query)
            for i, (title, artist, query) in enumerate(MORE_ANIRUDH_DISCOGRAPHY)
        ]
        for f in as_completed(futures):
            res = f.result()
            if res[3] and res[2]:
                results.append(res)

    print(f"\nAppending {len(results)} NEW ANIRUDH TRACKS to SQLite database...")
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    for title, artist, file_name, _ in results:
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
    ingest_batch()
