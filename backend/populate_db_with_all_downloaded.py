import sqlite3
import glob
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"

# Known Titles for newly downloaded batch files
NEW_TITLES_MAP = {
    "ani_batch3_001": ("A Life Full of Love (3 BGM)", "Anirudh Ravichander (3)"),
    "ani_batch3_002": ("The Theme of 3 (Violin Swag)", "Anirudh Ravichander (3)"),
    "ani_batch3_003": ("Ram & Janani Love Theme", "Anirudh Ravichander (3)"),
    "ani_batch3_004": ("Runner Swag Theme", "Anirudh Ravichander (Ethir Neechal)"),
    "ani_batch3_005": ("Vanakkam Chennai BGM Theme", "Anirudh Ravichander (Vanakkam Chennai)"),
    "ani_batch3_006": ("Raghuvaran Mass Theme", "Anirudh Ravichander (VIP)"),
    "ani_batch3_007": ("Mother Sentiment BGM", "Anirudh Ravichander (VIP)"),
    "ani_batch3_008": ("Maan Karate Boxing Theme", "Anirudh Ravichander (Maan Karate)"),
    "ani_batch3_009": ("Coin Fight Theme BGM", "Anirudh Ravichander (Kaththi)"),
    "ani_batch3_010": ("Kaththi Tunnel Fight BGM", "Anirudh Ravichander (Kaththi)"),
    "ani_batch3_011": ("Cop Swag Theme BGM", "Anirudh Ravichander (Kakki Sattai)"),
    "ani_batch3_012": ("Maari's Pigeon Theme", "Anirudh Ravichander (Maari)"),
    "ani_batch3_013": ("Senjiruven BGM", "Anirudh Ravichander (Maari)"),
    "ani_batch3_014": ("NRD Comedy Theme", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),
    "ani_batch3_015": ("Vedalam Transformation BGM", "Anirudh Ravichander (Vedalam)"),
    "ani_batch3_016": ("Ganesh Mass Theme", "Anirudh Ravichander (Vedalam)"),
    "ani_batch3_017": ("SK Transformation BGM", "Anirudh Ravichander (Remo)"),
    "ani_batch3_018": ("Rum Horror Theme BGM", "Anirudh Ravichander (Rum)"),
    "ani_batch3_019": ("Vivegam Climax Fight BGM", "Anirudh Ravichander (Vivegam)"),
    "ani_batch3_020": ("Slum Resistance BGM", "Anirudh Ravichander (Velaikkaran)"),
    "ani_batch3_021": ("Baitikochi Chuste", "Anirudh Ravichander (Agnyaathavaasi)"),
    "ani_batch3_022": ("Gaaga Vani", "Anirudh Ravichander (Agnyaathavaasi)"),
    "ani_batch3_023": ("Swagatham Krishna", "Anirudh Ravichander, Niranjana (Agnyaathavaasi)"),
    "ani_batch3_024": ("Pawan Kalyan Swag BGM", "Anirudh Ravichander (Agnyaathavaasi)"),
    "ani_batch3_025": ("Rajinikanth Hostel Swag BGM", "Anirudh Ravichander (Petta)"),
    "ani_batch3_026": ("Petta Climax Theme", "Anirudh Ravichander (Petta)"),
    "ani_batch3_027": ("Adhento Gaani Vunnapaatuga", "Anirudh Ravichander (Jersey)"),
    "ani_batch3_028": ("Spirit of Jersey", "Anirudh Ravichander, Kaala Bhairava (Jersey)"),
    "ani_batch3_029": ("Nuvvadhani", "Anirudh Ravichander (Jersey)"),
    "ani_batch3_030": ("Jersey Train Station BGM", "Anirudh Ravichander (Jersey)"),
    "ani_batch3_031": ("Ra Ra (Roar of Gang Leader)", "Anirudh Ravichander (Gang Leader)"),
    "ani_batch3_032": ("Hoyna Hoyna", "Anirudh Ravichander (Gang Leader)"),
    "ani_batch3_033": ("JD Intro Theme BGM", "Anirudh Ravichander (Master)"),
    "ani_batch3_034": ("Bhavani Villain Theme BGM", "Anirudh Ravichander (Master)"),
    "ani_batch3_035": ("Kabbadi Interval Fight BGM", "Anirudh Ravichander (Master)"),
    "ani_batch3_036": ("Varun Military Doctor Theme BGM", "Anirudh Ravichander (Doctor)"),
    "ani_batch3_037": ("Metro Fight BGM", "Anirudh Ravichander (Doctor)"),
    "ani_batch3_038": ("Veera Raghavan Helicopter Fight BGM", "Anirudh Ravichander (Beast)"),
    "ani_batch3_039": ("Mall Invasion Theme BGM", "Anirudh Ravichander (Beast)"),
    "ani_batch3_040": ("KRK Triplet Theme BGM", "Anirudh Ravichander (KRK)"),
    "ani_batch3_041": ("Chakaravarthi College Swag BGM", "Anirudh Ravichander (Don)"),
    "ani_batch3_042": ("Rolex Entry Theme BGM", "Anirudh Ravichander (Vikram)"),
    "ani_batch3_043": ("Agent Tina Fight BGM", "Anirudh Ravichander (Vikram)"),
    "ani_batch3_044": ("Agent Vikram Cannon Fight BGM", "Anirudh Ravichander (Vikram)"),
    "ani_batch3_045": ("Blast Mohan Theme BGM", "Anirudh Ravichander (Jailer)"),
    "ani_batch3_046": ("Mathew Mohanlal Entry BGM", "Anirudh Ravichander (Jailer)"),
    "ani_batch3_047": ("Vikram Shivarajkumar Entry BGM", "Anirudh Ravichander (Jailer)"),
    "ani_batch3_048": ("Tiger Ka Hukum BGM", "Anirudh Ravichander (Jailer)"),
    "ani_batch3_049": ("Vikram Rathore Entry Theme BGM", "Anirudh Ravichander (Jawan)"),
    "ani_batch3_050": ("Azad Metro Hijack BGM", "Anirudh Ravichander (Jawan)"),
    "ani_batch3_051": ("Hyena Fight Theme BGM", "Anirudh Ravichander (Leo)"),
    "ani_batch3_052": ("Leo Das Entry BGM", "Anirudh Ravichander (Leo)"),
    "ani_batch3_053": ("Harold Das Swag BGM", "Anirudh Ravichander (Leo)"),
    "ani_batch3_054": ("Antony Das Theme BGM", "Anirudh Ravichander (Leo)"),
    "ani_batch3_055": ("Devara Underwater Sword BGM", "Anirudh Ravichander (Devara)"),
    "ani_batch3_056": ("Athiyan Encounters BGM", "Anirudh Ravichander (Vettaiyan)"),
    "ani_batch3_057": ("Disco Theme BGM", "Anirudh Ravichander (Coolie)"),
    "ani_batch3_058": ("Onnume Aagala (Single)", "Anirudh Ravichander (Single)"),
    "ani_batch3_059": ("Gum Zaar (Single)", "Anirudh Ravichander (Single)")
}

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

# Get existing registered file paths
existing_files = set(row[0] for row in cursor.execute("SELECT file_path FROM songs;").fetchall())

added = 0
for file_prefix, (title, artist) in NEW_TITLES_MAP.items():
    matches = glob.glob(str(STORAGE_DIR / f"{file_prefix}.*"))
    if matches:
        file_name = Path(matches[0]).name
        file_size = os.path.getsize(matches[0])
        if file_size > 100000 and file_size < 40000000 and file_name not in existing_files:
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
print(f"  SUCCESS! ANIRUDH COLLECTION NOW HAS {total_anirudh} REAL UNIQUE SONGS!")
print(f"  TOTAL SPOTFREE MUSIC LIBRARY HAS {total_all} TRACKS!")
print("=========================================================================\n")
