import sqlite3
import subprocess
import sys
import os
import re
import uuid
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# =====================================================================
# REAL ANIRUDH SONGS TO DOWNLOAD - curated list NOT in current 138
# Each entry: (search_query, song_title, artist_credit)
# =====================================================================
SONGS_TO_DOWNLOAD = [
    # ===== 3 (Moonu) 2012 =====
    ("Nenjukulle 3 Moonu Anirudh", "Nenjukulle", "Shreya Ghoshal, Anirudh Ravichander (3 - Moonu)"),
    ("Hosanna 3 Moonu Anirudh Tamil", "Hosanna", "Haricharan, Anirudh Ravichander (3 - Moonu)"),
    ("Poda Podi 3 Moonu Dhanush Anirudh", "Poda Podi", "Dhanush, Anirudh Ravichander (3 - Moonu)"),
    ("Elay Keechan 3 Moonu Anirudh", "Elay Keechan", "Anirudh Ravichander (3 - Moonu)"),
    ("Po Nee Po 3 Moonu Anirudh", "Po Nee Po", "Anirudh Ravichander (3 - Moonu)"),

    # ===== Naanum Rowdy Dhaan 2015 =====
    ("Inaindha Kaigal Naanum Rowdy Dhaan Anirudh", "Inaindha Kaigal", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),
    ("Kannaana Kanney Naanum Rowdy Dhaan Anirudh", "Kannaana Kanney", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),
    ("Darling Mapla Naanum Rowdy Dhaan Anirudh", "Darling Mapla", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),
    ("En Kadhal Solla Naanum Rowdy Dhaan Anirudh", "En Kadhal Solla", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),
    ("Kaadhalum Kadandhu Pogum Sid Sriram Anirudh", "Kaadhalum Kadandhu Pogum", "Sid Sriram, Anirudh Ravichander (Naanum Rowdy Dhaan)"),
    ("Rowdy Baby Naanum Rowdy Dhaan Dhanush Anirudh", "Rowdy Baby", "Dhanush, Anirudh Ravichander (Naanum Rowdy Dhaan)"),

    # ===== Maan Karate 2014 =====
    ("Kaaney Kaaney Maan Karate Anirudh", "Kaaney Kaaney", "Anirudh Ravichander (Maan Karate)"),
    ("Enga Ooru Paatukaaran Maan Karate Anirudh", "Enga Ooru Paatukaaran", "Anirudh Ravichander (Maan Karate)"),
    ("Yeppadi Paaduven Maan Karate Anirudh", "Yeppadi Paaduven", "Anirudh Ravichander (Maan Karate)"),
    ("Pona Usuru Maan Karate Anirudh", "Pona Usuru", "Anirudh Ravichander (Maan Karate)"),
    ("Thooriga Maan Karate Anirudh", "Thooriga", "Anirudh Ravichander (Maan Karate)"),

    # ===== Kakki Sattai 2015 (already have 5, add missing) =====
    ("I'm So Cool Kakki Sattai Anirudh", "I'm So Cool", "Anirudh Ravichander, Sivakarthikeyan (Kakki Sattai)"),

    # ===== Ethir Neechal 2013 =====
    ("En Idhayam Kaadhale Ethir Neechal Anirudh", "En Idhayam Kaadhale", "Anirudh Ravichander (Ethir Neechal)"),
    ("Kootathil Oruvan Ethir Neechal Anirudh", "Kootathil Oruvan", "Anirudh Ravichander (Ethir Neechal)"),
    ("Ethir Neechal Adi song Anirudh Sivakarthikeyan", "Mapla Singam", "Sivakarthikeyan, Anirudh Ravichander (Ethir Neechal)"),

    # ===== Kaathuvaakula Rendu Kaadhal 2022 =====
    ("Hey Sinamika Kaathuvaakula Rendu Kaadhal Anirudh", "Hey Sinamika", "Anirudh Ravichander (Kaathuvaakula Rendu Kaadhal)"),
    ("Kannaana Kanney Kaathuvaakula Rendu Kaadhal Anirudh", "Naana Thaana", "Anirudh Ravichander (Kaathuvaakula Rendu Kaadhal)"),
    ("Rendu Kaadhal Ondre Kaathuvaakula Anirudh", "Rendu Kaadhal Ondre", "Anirudh Ravichander (Kaathuvaakula Rendu Kaadhal)"),

    # ===== Master 2021 =====
    ("Vaathi Coming Master Anirudh Thalapathy Vijay", "Vaathi Coming", "Anirudh Ravichander, Thalapathy Vijay (Master)"),
    ("Kutti Story Master Anirudh", "Kutti Story", "Anirudh Ravichander (Master)"),
    ("Master Title Track Anirudh Thalapathy Vijay", "Master Title Track", "Anirudh Ravichander (Master)"),
    ("Polladha Ulagam Master Anirudh", "Polladha Ulagam", "Anirudh Ravichander (Master)"),
    ("Adiye Master Anirudh", "Adiye", "Anirudh Ravichander (Master)"),
    ("Enjoy Enjaami Dhee Anirudh Ravichander", "Enjoy Enjaami", "Dhee ft. Anirudh Ravichander"),

    # ===== Vivegam 2017 =====
    ("Surviva Vivegam Anirudh", "Surviva", "Anirudh Ravichander, Yogi B (Vivegam)"),
    ("Do You Know Vivegam Anirudh", "Do You Know", "Anirudh Ravichander (Vivegam)"),

    # ===== Mersal 2017 =====
    ("Mersal Arasan Mersal Anirudh Thalapathy Vijay", "Mersal Arasan", "Anirudh Ravichander (Mersal)"),
    ("Aalaporan Tamizhan Mersal Anirudh", "Aalaporan Tamizhan", "Anirudh Ravichander (Mersal)"),
    ("Neethanae Mersal Anirudh", "Neethanae", "Anirudh Ravichander (Mersal)"),
    ("Unna Vita Mersal Anirudh", "Unna Vita", "Anirudh Ravichander (Mersal)"),

    # ===== Bigil 2019 =====
    ("Bigil song Anirudh Thalapathy Vijay", "Bigil Title Song", "Anirudh Ravichander (Bigil)"),
    ("Singappenney Bigil Anirudh", "Singappenney", "Anirudh Ravichander, Sid Sriram (Bigil)"),
    ("Verithanam Bigil Anirudh Thalapathy Vijay", "Verithanam", "Anirudh Ravichander (Bigil)"),
    ("Sirikkadhey Bigil Anirudh", "Sirikkadhey", "Anirudh Ravichander, Sunidhi Chauhan (Bigil)"),
    ("Rayappan Bigil Anirudh", "Rayappan", "Anirudh Ravichander (Bigil)"),

    # ===== Beast 2022 =====
    ("Halamithi Habibo Beast Anirudh Thalapathy Vijay", "Halamithi Habibo", "Anirudh Ravichander (Beast)"),
    ("Jolly O Gymkhana Beast Anirudh", "Jolly O Gymkhana", "Anirudh Ravichander (Beast)"),
    ("Arabic Kuthu Halamithi Beast Anirudh Jonita Gandhi", "Arabic Kuthu", "Anirudh Ravichander, Jonita Gandhi (Beast)"),

    # ===== Petta 2019 =====
    ("Petta Paraak Petta Anirudh Rajinikanth", "Petta Paraak", "Anirudh Ravichander (Petta)"),
    ("Marana Mass Petta Anirudh Rajinikanth", "Marana Mass", "Anirudh Ravichander (Petta)"),
    ("Naan Yaar Petta Anirudh", "Naan Yaar", "Anirudh Ravichander (Petta)"),
    ("Ullaallaa Petta Anirudh Nakash Aziz", "Ullaallaa", "Nakash Aziz, Anirudh Ravichander (Petta)"),

    # ===== Annaatthe 2021 =====
    ("Annaatthe Annaatthe song Anirudh Rajinikanth", "Annaatthe Annaatthe", "Anirudh Ravichander (Annaatthe)"),
    ("Vettu Mela Annaatthe Anirudh", "Vettu Mela", "Anirudh Ravichander (Annaatthe)"),
    ("Naan Pogiren Annaatthe Anirudh", "Naan Pogiren", "Anirudh Ravichander (Annaatthe)"),
    ("Inga Enna Solludhu Annaatthe Anirudh", "Inga Enna Solludhu", "Anirudh Ravichander (Annaatthe)"),
    ("Mannangatti Since 1992 Annaatthe Anirudh", "Mannangatti Since 1992", "Anirudh Ravichander (Annaatthe)"),

    # ===== Darbar 2020 =====
    ("Chumma Kizhi Darbar Anirudh Rajinikanth", "Chumma Kizhi", "Anirudh Ravichander (Darbar)"),
    ("Kannamma Darbar Anirudh", "Kannamma", "Anirudh Ravichander (Darbar)"),
    ("Aval Appadithan Darbar Anirudh", "Aval Appadithan", "Anirudh Ravichander (Darbar)"),

    # ===== Kabali 2016 =====
    ("Neruppu Da Kabali Anirudh Rajinikanth", "Neruppu Da", "Anirudh Ravichander (Kabali)"),
    ("Semma Weightu Kabali Anirudh", "Semma Weightu", "Anirudh Ravichander (Kabali)"),
    ("Maya Nadhi Kabali Anirudh", "Maya Nadhi", "Anirudh Ravichander (Kabali)"),

    # ===== Kaala 2018 =====
    ("Kaala Kaala song Anirudh Rajinikanth", "Kaala Kaala", "Anirudh Ravichander (Kaala)"),
    ("Thozha Kaala Anirudh", "Thozha", "Anirudh Ravichander (Kaala)"),
    ("Maya Nadhi Kaala Anirudh 2018", "Maya Nadhi (Kaala)", "Anirudh Ravichander (Kaala)"),

    # ===== Vikram 2022 =====
    ("Pathala Pathala Vikram Anirudh Kamal Haasan", "Pathala Pathala", "Anirudh Ravichander (Vikram)"),
    ("Once Upon a Time Vikram Anirudh", "Once Upon a Time", "Anirudh Ravichander (Vikram)"),
    ("Innum Konjam Neram Vikram Anirudh", "Innum Konjam Neram", "Anirudh Ravichander (Vikram)"),

    # ===== Leo 2023 =====
    ("Naa Ready Leo Anirudh Thalapathy Vijay", "Naa Ready", "Anirudh Ravichander (Leo)"),
    ("Pooveli Leo Anirudh", "Pooveli", "Anirudh Ravichander (Leo)"),
    ("Ordinary Person Leo Anirudh", "Ordinary Person", "Anirudh Ravichander (Leo)"),
    ("Badass Leo Anirudh Thalapathy Vijay", "Badass", "Anirudh Ravichander (Leo)"),

    # ===== Jailer 2023 =====
    ("Kaavaalaa Jailer Anirudh Rajinikanth Shilpa Rao", "Kaavaalaa", "Anirudh Ravichander, Shilpa Rao (Jailer)"),
    ("Hukum Jailer Anirudh Rajinikanth", "Hukum", "Anirudh Ravichander (Jailer)"),
    ("Laalaa Jailer Anirudh", "Laalaa", "Anirudh Ravichander (Jailer)"),
    ("Jailer Title Track Anirudh", "Jailer Title Track", "Anirudh Ravichander (Jailer)"),

    # ===== Varisu 2023 =====
    ("Roja Kaadhal Varisu Anirudh Thalapathy Vijay", "Roja Kaadhal (Varisu)", "Anirudh Ravichander (Varisu)"),
    ("Marthandam Varisu Anirudh", "Marthandam", "Anirudh Ravichander (Varisu)"),
    ("Poorvakaalathu Varisu Anirudh", "Poorvakaalathu", "Anirudh Ravichander (Varisu)"),
    ("Lady Superstar Varisu Anirudh", "Lady Superstar", "Anirudh Ravichander (Varisu)"),
    ("Rakkamma Kaiya Thattu Varisu Anirudh", "Rakkamma Kaiya Thattu", "Anirudh Ravichander (Varisu)"),

    # ===== Thunivu 2023 =====
    ("Chilla Chilla Thunivu Anirudh Ajith", "Chilla Chilla", "Anirudh Ravichander (Thunivu)"),
    ("Ada Thada Thunivu Anirudh", "Ada Thada", "Anirudh Ravichander (Thunivu)"),
    ("En Kathai Nee Thunivu Anirudh", "En Kathai Nee", "Anirudh Ravichander (Thunivu)"),

    # ===== Valimai 2022 =====
    ("Nanga Yaaru Valimai Anirudh Ajith", "Nanga Yaaru", "Anirudh Ravichander (Valimai)"),
    ("Nanga Romba Busy Valimai Anirudh", "Nanga Romba Busy", "Anirudh Ravichander (Valimai)"),
    ("Vaa Vaathiyaare Valimai Anirudh", "Vaa Vaathiyaare", "Anirudh Ravichander (Valimai)"),

    # ===== Doctor 2021 =====
    ("Chellamma Doctor Anirudh Sivakarthikeyan", "Chellamma", "Anirudh Ravichander (Doctor)"),
    ("Nenjame Nenjame Doctor Anirudh", "Nenjame Nenjame", "Anirudh Ravichander (Doctor)"),
    ("Cool Bro Doctor Anirudh", "Cool Bro", "Anirudh Ravichander (Doctor)"),

    # ===== Thiruchitrambalam 2022 =====
    ("Mazhai Kuruvi Thiruchitrambalam Anirudh", "Mazhai Kuruvi", "Anirudh Ravichander (Thiruchitrambalam)"),
    ("Kaathal Ennadi Thiruchitrambalam Anirudh", "Kaathal Ennadi", "Anirudh Ravichander (Thiruchitrambalam)"),
    ("Pogadhey Thiruchitrambalam Anirudh", "Pogadhey", "Anirudh Ravichander, Dhee (Thiruchitrambalam)"),
    ("Kannakkol Pottu Thiruchitrambalam Anirudh", "Kannakkol Pottu", "Anirudh Ravichander (Thiruchitrambalam)"),
    ("Thaai Kelavi Thiruchitrambalam Dhanush Anirudh", "Thaai Kelavi", "Dhanush, Anirudh Ravichander (Thiruchitrambalam)"),

    # ===== Indian 2 2024 =====
    ("Paaraa Indian 2 Anirudh Kamal Haasan Shakthisree", "Paaraa", "Anirudh Ravichander, Shakthisree Gopalan (Indian 2)"),

    # ===== Sema 2018 =====
    ("Vera Level Sema Anirudh", "Vera Level", "Anirudh Ravichander (Sema)"),
    ("Andangkaka Sema Anirudh", "Andangkaka", "Anirudh Ravichander (Sema)"),
    ("Kutti Story Sema Anirudh", "Kutti Story (Sema)", "Anirudh Ravichander (Sema)"),

    # ===== Maari 2 2018 =====
    ("Rowdy Baby Maari 2 Dhanush Dhee Anirudh", "Rowdy Baby (Maari 2)", "Dhanush, Dhee, Anirudh Ravichander (Maari 2)"),

    # ===== Maari 2015 =====
    ("Bagulu Odayum Dagulu Maari Anirudh Dhanush", "Bagulu Odayum Dagulu Maari", "Dhanush, Anirudh Ravichander (Maari)"),
    ("The Maari Swag Anirudh song", "The Maari Swag", "Anirudh Ravichander (Maari)"),
    ("Oru Vidha Aasai Maari Anirudh Vineeth Sreenivasan", "Oru Vidha Aasai", "Vineeth Sreenivasan, Anirudh Ravichander (Maari)"),

    # ===== Devara 2024 =====
    ("Chuttamalle Devara Anirudh NTR Janhvi Kapoor", "Chuttamalle", "Anirudh Ravichander (Devara)"),
    ("Fear Song Devara Anirudh NTR", "Fear Song", "Anirudh Ravichander (Devara)"),

    # ===== Good Bad Ugly 2025 =====
    ("Good Bad Ugly Anirudh Ajith song 2025", "Good Bad Ugly Title Track", "Anirudh Ravichander (Good Bad Ugly)"),
    ("Villain Villain Good Bad Ugly Anirudh Ajith", "Villain Villain", "Anirudh Ravichander (Good Bad Ugly)"),
]


def sanitize_filename(name):
    return re.sub(r'[^a-z0-9_]', '_', name.lower())[:40]


def is_existing(cursor, title):
    row = cursor.execute(
        "SELECT id FROM songs WHERE LOWER(title) = LOWER(?)", (title.strip(),)
    ).fetchone()
    return row is not None


def download_song(query, title, artist, dest_path):
    """Download audio using yt-dlp search."""
    cmd = [
        "yt-dlp",
        f"ytsearch1:{query}",
        "--extract-audio",
        "--audio-format", "mp3",
        "--audio-quality", "0",
        "--output", str(dest_path.with_suffix('')) + ".%(ext)s",
        "--no-playlist",
        "--quiet",
        "--no-warnings",
        "--match-filter", "duration < 600",  # max 10 min
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        # Find downloaded file
        for ext in ['mp3', 'm4a', 'webm', 'opus']:
            found = dest_path.parent / (dest_path.stem + f'.{ext}')
            if found.exists() and found.stat().st_size > 50000:  # >50KB = real audio
                return found
        return None
    except Exception as e:
        return None


def main():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    existing_titles = set(
        row[0].lower().strip()
        for row in cursor.execute("SELECT title FROM songs").fetchall()
    )
    print(f"Current songs in DB: {len(existing_titles)}")
    print(f"Songs to download: {len(SONGS_TO_DOWNLOAD)}")
    print("=" * 65)

    downloaded = 0
    skipped = 0
    failed = 0

    for i, (query, title, artist) in enumerate(SONGS_TO_DOWNLOAD, 1):
        if title.lower().strip() in existing_titles:
            print(f"[{i}/{len(SONGS_TO_DOWNLOAD)}] SKIP (exists): '{title}'")
            skipped += 1
            continue

        file_stem = f"anirudh_dl_{downloaded+1:04d}_{sanitize_filename(title)}"
        dest_path = STORAGE_DIR / file_stem

        print(f"[{i}/{len(SONGS_TO_DOWNLOAD)}] Downloading: '{title}'...", flush=True)
        audio_file = download_song(query, title, artist, dest_path)

        if audio_file and audio_file.exists():
            try:
                cursor.execute(
                    "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
                    (title, artist, audio_file.name)
                )
                conn.commit()
                existing_titles.add(title.lower().strip())
                downloaded += 1
                size_kb = audio_file.stat().st_size // 1024
                print(f"  ✅ SUCCESS: '{title}' ({size_kb} KB)")
            except Exception as e:
                print(f"  ❌ DB ERROR: {e}")
                failed += 1
        else:
            print(f"  ⚠️  FAILED to download: '{title}'")
            failed += 1

    total_ani = cursor.execute(
        "SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%'"
    ).fetchone()[0]
    total_all = cursor.execute("SELECT count(*) FROM songs").fetchone()[0]
    conn.close()

    print(f"\n{'='*65}")
    print(f"  ✅ DOWNLOADED: {downloaded} new songs")
    print(f"  ⏭️  SKIPPED:    {skipped} (already existed)")
    print(f"  ❌ FAILED:     {failed}")
    print(f"  ⚡ ANIRUDH COLLECTION: {total_ani} songs")
    print(f"  🎧 TOTAL LIBRARY:      {total_all} songs")
    print(f"{'='*65}")


if __name__ == "__main__":
    main()
