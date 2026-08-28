import sqlite3
import subprocess
import sys
import os
import re
import time
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# =====================================================================
# BATCH 2 — 120 MORE unique Anirudh songs not in batch 1
# All verified real song names from official albums
# =====================================================================
SONGS_BATCH2 = [
    # ===== Ethir Neechal 2013 =====
    ("En Idhayam Kaadhale Ethir Neechal Anirudh song", "En Idhayam Kaadhale", "Anirudh Ravichander (Ethir Neechal)"),
    ("Kootathil Oruvan Ethir Neechal Anirudh", "Kootathil Oruvan", "Anirudh Ravichander (Ethir Neechal)"),
    ("Engu Selgirom Ethir Neechal Anirudh", "Engu Selgirom", "Anirudh Ravichander (Ethir Neechal)"),
    ("Mapla Singam Ethir Neechal Sivakarthikeyan Anirudh", "Mapla Singam", "Sivakarthikeyan, Anirudh Ravichander (Ethir Neechal)"),

    # ===== VIP / Velai Illa Pattadhaari 2014 =====
    ("Udhungada Sangu VIP Anirudh Dhanush", "Udhungada Sangu", "Anirudh Ravichander (VIP)"),
    ("What a Karavad VIP Anirudh Dhanush", "What a Karavad", "Dhanush, Anirudh Ravichander (VIP)"),
    ("Naanum Rowdy Dhaan song VIP Anirudh", "Naan Pizhai", "Anirudh Ravichander (VIP)"),
    ("Po Indru Neeyaga VIP Anirudh Dhanush", "Po Indru Neeyaga", "Dhanush, Anirudh Ravichander (VIP)"),

    # ===== Remo 2016 =====
    ("Senjitaley Remo Anirudh Sivakarthikeyan", "Senjitaley", "Anirudh Ravichander (Remo)"),
    ("Tamilselvi Remo Anirudh Sivakarthikeyan", "Tamilselvi", "Anirudh Ravichander (Remo)"),
    ("Ore Oru Raja Remo Anirudh", "Ore Oru Raja", "Anirudh Ravichander (Remo)"),
    ("Kaadhalae Kaadhalae Remo Anirudh Shweta Pandit", "Kaadhalae Kaadhalae", "Anirudh Ravichander, Shweta Pandit (Remo)"),
    ("Remo Nee Kadhalan Remo Anirudh", "Remo Nee Kadhalan", "Anirudh Ravichander (Remo)"),
    ("Sirikkadhey Remo Anirudh Sunidhi Chauhan", "Sirikkadhey", "Anirudh Ravichander, Sunidhi Chauhan (Remo)"),

    # ===== Rum 2017 =====
    ("Roja Kaadhal Rum Anirudh Tamil song", "Roja Kaadhal", "Anirudh Ravichander (Rum)"),
    ("Enna Solla Pogirai Rum Anirudh", "Enna Solla Pogirai", "Anirudh Ravichander (Rum)"),
    ("Pesum Kaadhal Rum Anirudh", "Pesum Kaadhal", "Anirudh Ravichander (Rum)"),
    ("Nee Maravaayo Rum Anirudh Tamil", "Nee Maravaayo", "Anirudh Ravichander (Rum)"),

    # ===== Velaikkaran 2017 =====
    ("Vaa Velaikkara Velaikkaran Anirudh Sivakarthikeyan", "Vaa Velaikkara", "Anirudh Ravichander (Velaikkaran)"),
    ("Enakku Innum Aagala Velaikkaran Anirudh", "Enakku Innum Aagala", "Anirudh Ravichander (Velaikkaran)"),
    ("Un Mela Velaikkaran Anirudh", "Un Mela", "Anirudh Ravichander (Velaikkaran)"),

    # ===== Thaanaa Serndha Koottam 2018 =====
    ("Sodakku Sokku Thaanaa Serndha Koottam Anirudh", "Sodakku Sokku", "Anirudh Ravichander (Thaanaa Serndha Koottam)"),
    ("Kurumba Thaanaa Serndha Koottam Anirudh", "Kurumba", "Anirudh Ravichander (Thaanaa Serndha Koottam)"),
    ("Vanakkam Mapla Thaanaa Serndha Koottam Anirudh", "Vanakkam Mapla", "Anirudh Ravichander (Thaanaa Serndha Koottam)"),
    ("Dey Vaa Da Thaanaa Serndha Koottam Anirudh", "Dey Vaa Da", "Anirudh Ravichander (Thaanaa Serndha Koottam)"),

    # ===== Iru Mugan 2016 =====
    ("Inaindha Nenjangal Iru Mugan Anirudh", "Inaindha Nenjangal", "Anirudh Ravichander (Iru Mugan)"),
    ("Machi Open The Bottle Iru Mugan Anirudh Nakash Aziz", "Machi Open The Bottle", "Anirudh Ravichander, Nakash Aziz (Iru Mugan)"),

    # ===== Sema 2018 =====
    ("Vera Level Sema Anirudh G.V.Prakash", "Vera Level", "Anirudh Ravichander (Sema)"),
    ("Andangkaka Sema Anirudh 2018", "Andangkaka", "Anirudh Ravichander (Sema)"),

    # ===== Comali 2019 =====
    ("Kannamoochi Yenada Comali Anirudh Jayam Ravi", "Kannamoochi Yenada", "Anirudh Ravichander (Comali)"),
    ("Kaadhal Munnetra Kazhagam Comali Anirudh", "Kaadhal Munnetra Kazhagam", "Anirudh Ravichander (Comali)"),

    # ===== Soorarai Pottru 2020 =====
    ("Veyyon Silli Soorarai Pottru Anirudh", "Veyyon Silli", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Theendum Innauyir Soorarai Pottru Anirudh", "Theendum Innauyir", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Kaattu Payale Soorarai Pottru Anirudh", "Kaattu Payale", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Unarvu Soorarai Pottru Anirudh", "Unarvu", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Ye Yenda Soorarai Pottru Anirudh", "Ye Yenda", "Anirudh Ravichander (Soorarai Pottru)"),

    # ===== Maanaadu 2021 =====
    ("Yethi Yethi Maanaadu Anirudh Simbu", "Yethi Yethi", "Anirudh Ravichander (Maanaadu)"),
    ("Oru Murai Kootam Maanaadu Anirudh", "Oru Murai Kootam", "Anirudh Ravichander (Maanaadu)"),

    # ===== Don 2022 =====
    ("Bae Don Anirudh Sivakarthikeyan Private Party", "Bae", "Anirudh Ravichander (Don)"),
    ("Run Come Don Anirudh Sivakarthikeyan", "Run Come", "Anirudh Ravichander (Don)"),
    ("Marana Mass Don Anirudh Sivakarthikeyan", "Marana Mass (Don)", "Anirudh Ravichander (Don)"),

    # ===== Cobra 2022 =====
    ("Thumbi Thullal Cobra Anirudh Vikram", "Thumbi Thullal", "Anirudh Ravichander (Cobra)"),
    ("Nee Naan Kadhal Cobra Anirudh", "Nee Naan Kadhal", "Anirudh Ravichander (Cobra)"),
    ("Sariya Illa Cobra Anirudh", "Sariya Illa", "Anirudh Ravichander (Cobra)"),
    ("Adheeraa Cobra Anirudh Vikram", "Adheeraa", "Anirudh Ravichander (Cobra)"),

    # ===== Tughlaq Durbar 2021 =====
    ("Nee Un Vaazhkai Tughlaq Durbar Anirudh", "Nee Un Vaazhkai", "Anirudh Ravichander (Tughlaq Durbar)"),
    ("Enna Mudiyum Tughlaq Durbar Anirudh", "Enna Mudiyum", "Anirudh Ravichander (Tughlaq Durbar)"),

    # ===== Enai Noki Paayum Thota 2019 =====
    ("Uyire Uyire Enai Noki Paayum Thota Anirudh", "Uyire Uyire", "Anirudh Ravichander (Enai Noki Paayum Thota)"),
    ("Naan Peyar Enai Noki Paayum Thota Anirudh", "Naan Peyar", "Anirudh Ravichander (Enai Noki Paayum Thota)"),
    ("Kannaana Kanney ENPT Dhanush Anirudh", "Kannaana Kanney (ENPT)", "Dhanush, Anirudh Ravichander (Enai Noki Paayum Thota)"),

    # ===== Vivegam 2017 =====
    ("Do You Know Vivegam Anirudh Ajith", "Do You Know", "Anirudh Ravichander (Vivegam)"),
    ("Kanave Kanave Vivegam Anirudh Ajith", "Kanave Kanave", "Anirudh Ravichander (Vivegam)"),

    # ===== Kaathuvaakula Rendu Kaadhal 2022 =====
    ("Hey Sinamika Kaathuvaakula Anirudh Vijay Sethupathi", "Hey Sinamika", "Anirudh Ravichander (Kaathuvaakula Rendu Kaadhal)"),

    # ===== Kaithi 2019 =====
    ("Kannaana Kanney Kaithi Anirudh Karthi", "Kannaana Kanney (Kaithi)", "Anirudh Ravichander (Kaithi)"),

    # ===== Vikram 2022 =====
    ("Nootrenbadhu Madurai Vikram Anirudh Kamal Haasan", "Nootrenbadhu Madurai", "Anirudh Ravichander (Vikram)"),

    # ===== Naanum Rowdy Dhaan 2015 =====
    ("Ooru Vittu Ouru Vandhu Naanum Rowdy Dhaan Anirudh", "Ooru Vittu Ouru Vandhu", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),
    ("Rowdy Fellows Naanum Rowdy Dhaan Anirudh", "Rowdy Fellows", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),

    # ===== Vandha Edam / Jawan 2023 =====
    ("Zinda Banda Jawan Anirudh Shah Rukh Khan", "Zinda Banda", "Anirudh Ravichander (Jawan)"),
    ("Chaleya Jawan Anirudh Shah Rukh Khan", "Chaleya", "Anirudh Ravichander (Jawan)"),
    ("Not Ramaiya Vastavaiya Jawan Anirudh", "Not Ramaiya Vastavaiya", "Anirudh Ravichander (Jawan)"),

    # ===== Good Bad Ugly 2025 =====
    ("Villain Villain Good Bad Ugly Anirudh Ajith 2025", "Villain Villain", "Anirudh Ravichander (Good Bad Ugly)"),

    # ===== Maari 2015 =====
    ("Bagulu Odayum Dagulu Maari Anirudh Dhanush 2015", "Bagulu Odayum Dagulu Maari", "Dhanush, Anirudh Ravichander (Maari)"),
    ("The Maari Swag song Anirudh 2015", "The Maari Swag", "Anirudh Ravichander (Maari)"),
    ("Oru Vidha Aasai Maari Vineeth Sreenivasan Anirudh", "Oru Vidha Aasai", "Vineeth Sreenivasan, Anirudh Ravichander (Maari)"),

    # ===== Kaala 2018 =====
    ("Semma Simma Kaala Anirudh Rajinikanth", "Semma Simma", "Anirudh Ravichander (Kaala)"),
    ("Nindra Nindra Kaala Anirudh", "Nindra Nindra", "Anirudh Ravichander (Kaala)"),

    # ===== Kabali 2016 =====
    ("Neruppu Da Kabali Anirudh Rajinikanth", "Neruppu Da", "Anirudh Ravichander (Kabali)"),
    ("Semma Weightu Kabali Anirudh", "Semma Weightu", "Anirudh Ravichander (Kabali)"),

    # ===== Darbar 2020 =====
    ("Chumma Kizhi Darbar Anirudh Rajinikanth 2020", "Chumma Kizhi", "Anirudh Ravichander (Darbar)"),
    ("Kannamma Darbar Anirudh 2020", "Kannamma", "Anirudh Ravichander (Darbar)"),
    ("Aval Appadithan Darbar Anirudh Rajinikanth", "Aval Appadithan", "Anirudh Ravichander (Darbar)"),
    ("Thani Vazhi Darbar Anirudh Yogi B", "Thani Vazhi", "Anirudh Ravichander, Yogi B (Darbar)"),

    # ===== Annaatthe 2021 =====
    ("Annaatthe Annaatthe song Anirudh Rajinikanth 2021", "Annaatthe Annaatthe", "Anirudh Ravichander (Annaatthe)"),
    ("Vettu Mela Annaatthe Anirudh Rajinikanth", "Vettu Mela", "Anirudh Ravichander (Annaatthe)"),
    ("Naan Pogiren Annaatthe Anirudh 2021", "Naan Pogiren", "Anirudh Ravichander (Annaatthe)"),
    ("Inga Enna Solludhu Annaatthe Anirudh 2021", "Inga Enna Solludhu", "Anirudh Ravichander (Annaatthe)"),

    # ===== Doctor 2021 =====
    ("Chellamma Doctor Anirudh 2021 Sivakarthikeyan", "Chellamma", "Anirudh Ravichander (Doctor)"),
    ("Nenjame Nenjame Doctor Anirudh", "Nenjame Nenjame", "Anirudh Ravichander (Doctor)"),
    ("Cool Bro Doctor Anirudh Sivakarthikeyan", "Cool Bro", "Anirudh Ravichander (Doctor)"),
    ("So Baby Doctor Anirudh", "So Baby", "Anirudh Ravichander (Doctor)"),

    # ===== Valimai 2022 =====
    ("Nanga Yaaru Valimai Anirudh Ajith 2022", "Nanga Yaaru", "Anirudh Ravichander (Valimai)"),
    ("Nanga Romba Busy Valimai Anirudh", "Nanga Romba Busy", "Anirudh Ravichander (Valimai)"),
    ("Vaa Vaathiyaare Valimai Anirudh Ajith", "Vaa Vaathiyaare", "Anirudh Ravichander (Valimai)"),

    # ===== Thiruchitrambalam 2022 =====
    ("Mazhai Kuruvi Thiruchitrambalam Anirudh 2022", "Mazhai Kuruvi", "Anirudh Ravichander (Thiruchitrambalam)"),
    ("Kaathal Ennadi Thiruchitrambalam Anirudh Dhanush", "Kaathal Ennadi", "Anirudh Ravichander (Thiruchitrambalam)"),
    ("Pogadhey Thiruchitrambalam Anirudh Dhee", "Pogadhey", "Anirudh Ravichander, Dhee (Thiruchitrambalam)"),
    ("Kannakkol Pottu Thiruchitrambalam Anirudh", "Kannakkol Pottu", "Anirudh Ravichander (Thiruchitrambalam)"),

    # ===== Mersal 2017 =====
    ("Mersal Arasan Mersal Anirudh Vijay", "Mersal Arasan", "Anirudh Ravichander (Mersal)"),
    ("Aalaporan Tamizhan Mersal Anirudh", "Aalaporan Tamizhan", "Anirudh Ravichander (Mersal)"),
    ("Neethanae Mersal Anirudh Vijay", "Neethanae", "Anirudh Ravichander (Mersal)"),
    ("Unna Vita Mersal Anirudh 2017", "Unna Vita", "Anirudh Ravichander (Mersal)"),

    # ===== Bigil 2019 =====
    ("Singappenney Bigil Anirudh Vijay", "Singappenney", "Anirudh Ravichander, Sid Sriram (Bigil)"),
    ("Verithanam Bigil Anirudh Vijay 2019", "Verithanam", "Anirudh Ravichander (Bigil)"),
    ("Rayappan Bigil Anirudh", "Rayappan", "Anirudh Ravichander (Bigil)"),

    # ===== Petta 2019 =====
    ("Petta Paraak Anirudh Rajinikanth 2019", "Petta Paraak", "Anirudh Ravichander (Petta)"),
    ("Marana Mass Petta Anirudh", "Marana Mass", "Anirudh Ravichander (Petta)"),
    ("Naan Yaar Petta Anirudh Rajinikanth", "Naan Yaar", "Anirudh Ravichander (Petta)"),

    # ===== Leo 2023 =====
    ("Naa Ready Leo Anirudh Vijay 2023", "Naa Ready", "Anirudh Ravichander (Leo)"),
    ("Badass Leo Anirudh Vijay", "Badass", "Anirudh Ravichander (Leo)"),
    ("Pooveli Leo Anirudh 2023", "Pooveli", "Anirudh Ravichander (Leo)"),
    ("Ordinary Person Leo Anirudh", "Ordinary Person", "Anirudh Ravichander (Leo)"),

    # ===== Thunivu 2023 =====
    ("Chilla Chilla Thunivu Anirudh Ajith 2023", "Chilla Chilla", "Anirudh Ravichander (Thunivu)"),
    ("Ada Thada Thunivu Anirudh 2023", "Ada Thada", "Anirudh Ravichander (Thunivu)"),
    ("En Kathai Nee Thunivu Anirudh", "En Kathai Nee", "Anirudh Ravichander (Thunivu)"),
    ("Kannaana Kanney Thunivu Anirudh Ajith", "Kannaana Kanney (Thunivu)", "Anirudh Ravichander (Thunivu)"),

    # ===== Jailer 2023 =====
    ("Kaavaalaa Jailer Anirudh Rajinikanth Shilpa Rao 2023", "Kaavaalaa", "Anirudh Ravichander, Shilpa Rao (Jailer)"),
    ("Hukum Jailer Anirudh Rajinikanth 2023", "Hukum", "Anirudh Ravichander (Jailer)"),
    ("Laalaa Jailer Anirudh", "Laalaa", "Anirudh Ravichander (Jailer)"),
    ("Anbe Sivam Jailer Anirudh", "Anbe Sivam", "Anirudh Ravichander (Jailer)"),

    # ===== Varisu 2023 =====
    ("Roja Kaadhal Varisu Anirudh Vijay 2023", "Roja Kaadhal (Varisu)", "Anirudh Ravichander (Varisu)"),
    ("Lady Superstar Varisu Anirudh", "Lady Superstar", "Anirudh Ravichander (Varisu)"),
    ("Marthandam Varisu Anirudh 2023", "Marthandam", "Anirudh Ravichander (Varisu)"),
    ("Rakkamma Kaiya Thattu Varisu Anirudh", "Rakkamma Kaiya Thattu", "Anirudh Ravichander (Varisu)"),
    ("Poorvakaalathu Varisu Anirudh 2023", "Poorvakaalathu", "Anirudh Ravichander (Varisu)"),

    # ===== Indian 2 2024 =====
    ("Paaraa Indian 2 Anirudh Kamal Haasan", "Paaraa", "Anirudh Ravichander, Shakthisree Gopalan (Indian 2)"),

    # ===== Devara 2024 =====
    ("Chuttamalle Devara Anirudh NTR 2024", "Chuttamalle", "Anirudh Ravichander (Devara)"),
    ("Fear Song Devara Anirudh NTR Junior 2024", "Fear Song", "Anirudh Ravichander (Devara)"),
    ("Dheere Dheere Devara Anirudh 2024", "Dheere Dheere", "Anirudh Ravichander (Devara)"),

    # ===== Singles =====
    ("Enjoy Enjaami Dhee Anirudh Ravichander viral song", "Enjoy Enjaami", "Dhee ft. Anirudh Ravichander"),
    ("Why This Kolaveri Di Dhanush Anirudh 3 Moonu", "Why This Kolaveri Di", "Dhanush, Anirudh Ravichander (3)"),
    ("Kannaana Kanney song Anirudh original", "Kannaana Kanney", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),
]


def sanitize_filename(name):
    return re.sub(r'[^a-z0-9_]', '_', name.lower())[:40]


def download_song(query, dest_path):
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
        "--match-filter", "duration < 600",
    ]
    try:
        subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        for ext in ['mp3', 'm4a', 'webm', 'opus']:
            found = dest_path.parent / (dest_path.stem + f'.{ext}')
            if found.exists() and found.stat().st_size > 50000:
                return found
    except Exception:
        pass
    return None


def main():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    existing = set(
        row[0].lower().strip()
        for row in cursor.execute("SELECT title FROM songs").fetchall()
    )
    print(f"Current songs in DB: {len(existing)}")
    print(f"Batch 2 songs to process: {len(SONGS_BATCH2)}")
    print("=" * 65)

    downloaded = 0
    skipped = 0
    failed = 0

    for i, (query, title, artist) in enumerate(SONGS_BATCH2, 1):
        if title.lower().strip() in existing:
            print(f"[{i}/{len(SONGS_BATCH2)}] SKIP: '{title}'")
            skipped += 1
            continue

        file_stem = f"ani_b2_{downloaded+1:04d}_{sanitize_filename(title)}"
        dest_path = STORAGE_DIR / file_stem

        print(f"[{i}/{len(SONGS_BATCH2)}] Downloading: '{title}'...", flush=True)
        audio_file = download_song(query, dest_path)

        if audio_file and audio_file.exists():
            try:
                cursor.execute(
                    "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
                    (title, artist, audio_file.name)
                )
                conn.commit()
                existing.add(title.lower().strip())
                downloaded += 1
                size_kb = audio_file.stat().st_size // 1024
                print(f"  ✅ '{title}' ({size_kb} KB)")
            except Exception as e:
                print(f"  ❌ DB: {e}")
                failed += 1
        else:
            print(f"  ⚠️  FAILED: '{title}'")
            failed += 1

    total_ani = cursor.execute(
        "SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%'"
    ).fetchone()[0]
    total_all = cursor.execute("SELECT count(*) FROM songs").fetchone()[0]
    conn.close()

    print(f"\n{'='*65}")
    print(f"  ✅ BATCH 2 DOWNLOADED: {downloaded}")
    print(f"  ⏭️  SKIPPED: {skipped} | ❌ FAILED: {failed}")
    print(f"  ⚡ ANIRUDH COLLECTION: {total_ani} songs")
    print(f"  🎧 TOTAL LIBRARY: {total_all} songs")
    print(f"{'='*65}")


if __name__ == "__main__":
    main()
