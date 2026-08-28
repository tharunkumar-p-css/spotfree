import sqlite3
import subprocess
import sys
import re
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# =====================================================================
# BATCH 4 — Fresh songs from movies NOT covered in batches 1-3
# Focus on: Naanum Rowdy Dhaan deep cuts, Kolamaavu Kokila, 
# David, Vanakkam Chennai, Maan Karate deep, Kochadaiiyaan,
# Enai Noki Paayum Thota, Tughlaq Durbar, Maanaadu deep cuts,
# Telugu films (Agnyaathavaasi, Jersey, Devara, Gang Leader)
# =====================================================================
SONGS_BATCH4 = [
    # ===== Vanakkam Chennai 2013 =====
    ("Vanakkam Chennai title song Anirudh 2013", "Vanakkam Chennai Title Song", "Anirudh Ravichander (Vanakkam Chennai)"),
    ("Iragai Pole Vanakkam Chennai Anirudh 2013", "Iragai Pole", "Anirudh Ravichander (Vanakkam Chennai)"),
    ("Mazhai Vara Pogudhe Vanakkam Chennai Anirudh", "Mazhai Vara Pogudhe", "Anirudh Ravichander (Vanakkam Chennai)"),
    ("Aagayam Enbadhu Vanakkam Chennai Anirudh 2013", "Aagayam Enbadhu", "Anirudh Ravichander (Vanakkam Chennai)"),
    ("Chennai En Chennai Vanakkam Chennai Anirudh", "Chennai En Chennai", "Anirudh Ravichander (Vanakkam Chennai)"),

    # ===== David 2013 =====
    ("Yun Hi Re David Anirudh 2013 Vikram", "Yun Hi Re", "Anirudh Ravichander, Shweta Pandit (David)"),

    # ===== Kolamaavu Kokila 2018 =====
    ("Thittam Poda Theriyala Kolamaavu Kokila Anirudh 2018", "Thittam Poda Theriyala", "Anirudh Ravichander (Kolamaavu Kokila)"),
    ("Kannaana Kanney Kolamaavu Kokila Anirudh", "Kannaana Kanney (KK)", "Anirudh Ravichander (Kolamaavu Kokila)"),

    # ===== Enai Noki Paayum Thota 2019 =====
    ("Uyire Uyire Enai Noki Paayum Thota Anirudh 2019", "Uyire Uyire", "Anirudh Ravichander (Enai Noki Paayum Thota)"),
    ("Naan Peyar Enai Noki Paayum Thota Anirudh 2019", "Naan Peyar", "Anirudh Ravichander (Enai Noki Paayum Thota)"),
    ("Kannaana Kanney ENPT Dhanush Anirudh 2019", "Kannaana Kanney (ENPT)", "Dhanush, Anirudh Ravichander (Enai Noki Paayum Thota)"),

    # ===== Tughlaq Durbar 2021 =====
    ("Nee Un Vaazhkai Tughlaq Durbar Anirudh 2021", "Nee Un Vaazhkai", "Anirudh Ravichander (Tughlaq Durbar)"),
    ("Enna Mudiyum Tughlaq Durbar Anirudh 2021", "Enna Mudiyum", "Anirudh Ravichander (Tughlaq Durbar)"),
    ("Thana Serntha Koottam Tughlaq Durbar Anirudh", "Thana Serntha Koottam (TD)", "Anirudh Ravichander (Tughlaq Durbar)"),

    # ===== Maanaadu 2021 =====
    ("Yethi Yethi Maanaadu Anirudh Simbu 2021 original", "Yethi Yethi", "Anirudh Ravichander (Maanaadu)"),
    ("Oru Murai Kootam Maanaadu Anirudh 2021 song", "Oru Murai Kootam", "Anirudh Ravichander (Maanaadu)"),

    # ===== Kaathuvaakula Rendu Kaadhal 2022 =====
    ("Two Two Two Kaathuvaakula Rendu Kaadhal Anirudh 2022", "Two Two Two", "Anirudh Ravichander (Kaathuvaakula Rendu Kaadhal)"),

    # ===== Don 2022 =====
    ("Bae Don Anirudh Sivakarthikeyan 2022 original song", "Bae", "Anirudh Ravichander (Don)"),
    ("Run Come Don Anirudh Sivakarthikeyan 2022 official", "Run Come", "Anirudh Ravichander (Don)"),
    ("Marana Mass Don Anirudh Sivakarthikeyan 2022 Tamil", "Marana Mass (Don)", "Anirudh Ravichander (Don)"),

    # ===== Kaithi 2019 =====
    ("Dhool Dhool Kaithi Anirudh Karthi 2019", "Dhool Dhool", "Anirudh Ravichander (Kaithi)"),

    # ===== Agnyaathavaasi 2018 Telugu =====
    ("Inkem Inkem Inkem Kaavaale Agnyaathavaasi Anirudh Telugu 2018", "Inkem Inkem Inkem Kaavaale", "Anirudh Ravichander (Agnyaathavaasi)"),
    ("Mouname Paarvai Agnyaathavaasi Anirudh Telugu 2018", "Mouname Paarvai", "Anirudh Ravichander (Agnyaathavaasi)"),
    ("Oka Laila Kosam Agnyaathavaasi Anirudh 2018", "Oka Laila Kosam", "Anirudh Ravichander (Agnyaathavaasi)"),
    ("Swagatham Krishna Agnyaathavaasi Anirudh Telugu", "Swagatham Krishna", "Anirudh Ravichander (Agnyaathavaasi)"),

    # ===== Jersey 2019 Telugu =====
    ("Maate Vinadhuga Jersey Anirudh Telugu 2019", "Maate Vinadhuga", "Anirudh Ravichander (Jersey)"),
    ("Nee Navve Jersey Anirudh Telugu 2019 song", "Nee Navve", "Anirudh Ravichander (Jersey)"),
    ("Ganga Jersey Anirudh Nani Telugu 2019", "Ganga (Jersey)", "Anirudh Ravichander (Jersey)"),
    ("Spirit of Jersey Anirudh Kaala Bhairava Telugu", "Spirit of Jersey", "Anirudh Ravichander, Kaala Bhairava (Jersey)"),

    # ===== Gang Leader 2019 Telugu =====
    ("Ra Ra Gang Leader Anirudh Telugu 2019", "Ra Ra (Gang Leader)", "Anirudh Ravichander (Gang Leader)"),
    ("Pranam Kosam Gang Leader Anirudh Telugu 2019", "Pranam Kosam", "Anirudh Ravichander (Gang Leader)"),
    ("Laila O Laila Gang Leader Anirudh Telugu 2019", "Laila O Laila", "Anirudh Ravichander (Gang Leader)"),

    # ===== Devara 2024 Telugu =====
    ("Chuttamalle Devara Anirudh NTR Janhvi 2024 official", "Chuttamalle", "Anirudh Ravichander (Devara)"),
    ("Fear Song Devara Anirudh NTR 2024 official Telugu", "Fear Song", "Anirudh Ravichander (Devara)"),
    ("Dheere Dheere Devara Anirudh NTR 2024 Telugu", "Dheere Dheere", "Anirudh Ravichander (Devara)"),

    # ===== VIP 2 2017 =====
    ("Angel Of Raghuvaran VIP 2 Anirudh Dhanush 2017", "Angel Of Raghuvaran", "Anirudh Ravichander (VIP 2)"),
    ("Dooram Nillu VIP 2 Anirudh Dhanush 2017", "Dooram Nillu", "Anirudh Ravichander (VIP 2)"),
    ("Life of Raghuvaran VIP 2 Anirudh 2017 song", "Life of Raghuvaran", "Anirudh Ravichander (VIP 2)"),

    # ===== Naanum Rowdy Dhaan 2015 deep cuts =====
    ("Varavaa Varavaa Naanum Rowdy Dhaan Anirudh Vignesh Shivan", "Varavaa Varavaa", "Anirudh Ravichander, Vignesh Shivan (Naanum Rowdy Dhaan)"),

    # ===== Rum 2017 deep cuts =====
    ("Azhagae Rum Anirudh 2017 Tamil song", "Azhagae", "Anirudh Ravichander (Rum)"),

    # ===== Kaathuvaakula Rendu Kaadhal 2022 =====
    ("Hey Sinamika Kaathuvaakula Anirudh Vijay Sethupathi 2022", "Hey Sinamika", "Anirudh Ravichander (Kaathuvaakula Rendu Kaadhal)"),

    # ===== Doctor 2021 deep cuts =====
    ("Soul of Doctor Anirudh Niranjana 2021 vocal", "Soul of Doctor", "Anirudh Ravichander, Niranjana (Doctor)"),

    # ===== Soorarai Pottru deep =====
    ("Veyyon Silli Soorarai Pottru Anirudh Suriya 2020 official", "Veyyon Silli", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Theendum Innauyir Soorarai Pottru Anirudh 2020 official", "Theendum Innauyir", "Anirudh Ravichander (Soorarai Pottru)"),

    # ===== Comali 2019 deep cuts =====
    ("Kannamoochi Yenada Comali Anirudh Jayam Ravi 2019 official", "Kannamoochi Yenada", "Anirudh Ravichander (Comali)"),
    ("Kaadhal Munnetra Kazhagam Comali Anirudh 2019 official", "Kaadhal Munnetra Kazhagam", "Anirudh Ravichander (Comali)"),

    # ===== Vivegam 2017 deep =====
    ("Thalai Viduthalai Vivegam Anirudh Ajith 2017", "Thalai Viduthalai", "Anirudh Ravichander (Vivegam)"),

    # ===== Maari 2 2018 =====
    ("Rowdy Baby Maari 2 Dhanush Dhee Anirudh 2018 original", "Rowdy Baby (Maari 2)", "Dhanush, Dhee, Anirudh Ravichander (Maari 2)"),

    # ===== Jawan 2023 extras =====
    ("Zinda Banda Jawan Anirudh SRK 2023 original", "Zinda Banda", "Anirudh Ravichander (Jawan)"),
    ("Not Ramaiya Vastavaiya Jawan Anirudh 2023 SRK original", "Not Ramaiya Vastavaiya", "Anirudh Ravichander (Jawan)"),
    ("Chaleya Jawan Anirudh Shah Rukh Khan 2023 original", "Chaleya", "Anirudh Ravichander (Jawan)"),

    # ===== Indian 2 2024 =====
    ("Paaraa Indian 2 Anirudh Kamal Shakthisree 2024 official", "Paaraa", "Anirudh Ravichander, Shakthisree Gopalan (Indian 2)"),
    ("Kannaana Kanney Indian 2 Anirudh Kamal 2024", "Kannaana Kanney (Indian 2)", "Anirudh Ravichander (Indian 2)"),

    # ===== Good Bad Ugly 2025 =====
    ("Good Bad Ugly title track Anirudh Ajith 2025 original", "Good Bad Ugly Title Track", "Anirudh Ravichander (Good Bad Ugly)"),
    ("Villain Villain Good Bad Ugly Anirudh Ajith 2025 original", "Villain Villain", "Anirudh Ravichander (Good Bad Ugly)"),

    # ===== Coolie 2025 =====
    ("Coolie title song Anirudh Rajinikanth 2025 original", "Coolie Title Song", "Anirudh Ravichander (Coolie)"),
    ("Aadhyam Coolie Anirudh Rajinikanth 2025 song", "Aadhyam", "Anirudh Ravichander (Coolie)"),
    ("Thangamey Coolie Anirudh Rajinikanth 2025", "Thangamey (Coolie)", "Anirudh Ravichander (Coolie)"),
    ("Marana Mass Coolie Anirudh Rajinikanth 2025", "Marana Mass (Coolie)", "Anirudh Ravichander (Coolie)"),

    # ===== Mahaan 2022 =====
    ("Maguva Maguva Mahaan Anirudh Vikram 2022 song", "Maguva Maguva", "Anirudh Ravichander (Mahaan)"),
    ("Vijayendra Varma Mahaan Anirudh Vikram 2022", "Vijayendra Varma", "Anirudh Ravichander (Mahaan)"),

    # ===== Kochadaiiyaan 2014 =====
    ("Engeyo Partha Sirippil Kochadaiiyaan Anirudh Rajinikanth 2014", "Engeyo Partha Sirippil", "Anirudh Ravichander (Kochadaiiyaan)"),
    ("Po Nee Po Kochadaiiyaan Anirudh Rajinikanth 2014", "Po Nee Po (Kochadaiiyaan)", "Anirudh Ravichander (Kochadaiiyaan)"),
    ("Thaananam Thaananam Kochadaiiyaan Anirudh 2014", "Thaananam Thaananam", "Anirudh Ravichander (Kochadaiiyaan)"),

    # ===== Vedalam 2015 deep cuts =====
    ("Veera Vinayaka Vedalam Anirudh Ajith Vishal Dadlani official", "Veera Vinayaka", "Anirudh Ravichander, Vishal Dadlani (Vedalam)"),
    ("Aaluma Doluma Vedalam Anirudh Ajith 2015 official", "Aaluma Doluma", "Anirudh Ravichander (Vedalam)"),
    ("Naan Thedum Sevanthi Poo Vedalam Anirudh 2015", "Naan Thedum Sevanthi Poo", "Anirudh Ravichander (Vedalam)"),

    # ===== Kaala 2018 =====
    ("Maya Nadhi Kaala Anirudh Rajinikanth 2018 official", "Maya Nadhi (Kaala)", "Anirudh Ravichander (Kaala)"),

    # ===== Bigil 2019 deep =====
    ("Bigil title song Anirudh Vijay 2019 official Tamil", "Bigil Title Song", "Anirudh Ravichander (Bigil)"),

    # ===== Petta 2019 deep =====
    ("Antha Neram Idha Neram Petta Anirudh 2019 Rajinikanth", "Antha Neram Idha Neram", "Anirudh Ravichander (Petta)"),

    # ===== Leo 2023 deep =====
    ("Naa Ready Leo Anirudh Vijay 2023", "Naa Ready", "Anirudh Ravichander (Leo)"),

    # ===== Maari 2015 deep cuts =====
    ("Bagulu Odayum Dagulu Maari Anirudh Dhanush 2015 official", "Bagulu Odayum Dagulu Maari", "Dhanush, Anirudh Ravichander (Maari)"),
    ("The Maari Swag Anirudh 2015 official Dhanush", "The Maari Swag", "Anirudh Ravichander (Maari)"),
    ("Oru Vidha Aasai Maari Anirudh Vineeth 2015 official", "Oru Vidha Aasai", "Vineeth Sreenivasan, Anirudh Ravichander (Maari)"),

    # ===== Vikram 2022 deep =====
    ("Nootrenbadhu Madurai Vikram Anirudh 2022 Tamil official", "Nootrenbadhu Madurai", "Anirudh Ravichander (Vikram)"),

    # ===== New Tamil Songs 2024/25 =====
    ("Aalaporan Tamizhan Mersal Anirudh 2017 official Tamil song", "Aalaporan Tamizhan", "Anirudh Ravichander (Mersal)"),
    ("Unna Vita Mersal Anirudh Vijay 2017 official Tamil", "Unna Vita", "Anirudh Ravichander (Mersal)"),
    ("Sirikkadhey Bigil Anirudh Vijay Sunidhi 2019 official", "Sirikkadhey", "Anirudh Ravichander, Sunidhi Chauhan (Bigil)"),
    ("Rayappan Bigil Anirudh Vijay 2019 official", "Rayappan", "Anirudh Ravichander (Bigil)"),
    ("Anbe Sivam Jailer Anirudh Rajinikanth 2023 official", "Anbe Sivam", "Anirudh Ravichander (Jailer)"),
    ("Jailer Title Track Anirudh Rajinikanth 2023 official", "Jailer Title Track", "Anirudh Ravichander (Jailer)"),
    ("Ada Thada Thunivu Anirudh Ajith 2023 original official", "Ada Thada", "Anirudh Ravichander (Thunivu)"),
    ("Kannaana Kanney Thunivu Anirudh Ajith 2023 original", "Kannaana Kanney (Thunivu)", "Anirudh Ravichander (Thunivu)"),
    ("Rakkamma Kaiya Thattu Varisu Anirudh 2023 official original", "Rakkamma Kaiya Thattu", "Anirudh Ravichander (Varisu)"),
    ("Poorvakaalathu Varisu Anirudh Vijay 2023 original official", "Poorvakaalathu", "Anirudh Ravichander (Varisu)"),
    ("Lady Superstar Varisu Anirudh 2023 official original", "Lady Superstar", "Anirudh Ravichander (Varisu)"),
    ("Kaattu Payale Soorarai Pottru Anirudh 2020 original", "Kaattu Payale", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Unarvu Soorarai Pottru Anirudh 2020 Suriya original", "Unarvu", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Ye Yenda Soorarai Pottru Anirudh 2020 original song", "Ye Yenda", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Naan Pogiren Annaatthe Anirudh 2021 original Rajinikanth", "Naan Pogiren", "Anirudh Ravichander (Annaatthe)"),
    ("Inga Enna Solludhu Annaatthe Anirudh 2021 original", "Inga Enna Solludhu", "Anirudh Ravichander (Annaatthe)"),
    ("Nangan Poginen Annaatthe Anirudh Rajinikanth 2021", "Mannangatti Since 1992", "Anirudh Ravichander (Annaatthe)"),
    ("Cool Bro Doctor Anirudh 2021 Sivakarthikeyan original", "Cool Bro", "Anirudh Ravichander (Doctor)"),
    ("Nenjame Nenjame Doctor Anirudh 2021 original Tamil", "Nenjame Nenjame", "Anirudh Ravichander (Doctor)"),
    ("Chellamma Doctor Anirudh Sivakarthikeyan 2021 original", "Chellamma", "Anirudh Ravichander (Doctor)"),
    ("Oru Murai Kootam Maanaadu Anirudh 2021 original Tamil", "Oru Murai Kootam", "Anirudh Ravichander (Maanaadu)"),
    ("Thumbi Thullal Cobra Anirudh Vikram 2022 original", "Thumbi Thullal", "Anirudh Ravichander (Cobra)"),
    ("Nee Naan Kadhal Cobra Anirudh 2022 original Tamil", "Nee Naan Kadhal", "Anirudh Ravichander (Cobra)"),
    ("Manasukkul Konjam Nillu Cobra Anirudh 2022 original", "Manasukkul Konjam Nillu", "Anirudh Ravichander (Cobra)"),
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

    existing = set(row[0].lower().strip() for row in cursor.execute("SELECT title FROM songs").fetchall())
    print(f"Songs in DB: {len(existing)}")
    print(f"Batch 4 songs to process: {len(SONGS_BATCH4)}")
    print("=" * 65)

    downloaded = 0
    skipped = 0
    failed = 0

    for i, (query, title, artist) in enumerate(SONGS_BATCH4, 1):
        if title.lower().strip() in existing:
            print(f"[{i}/{len(SONGS_BATCH4)}] SKIP: '{title}'")
            skipped += 1
            continue

        file_stem = f"ani_b4_{downloaded+1:04d}_{sanitize_filename(title)}"
        dest_path = STORAGE_DIR / file_stem
        print(f"[{i}/{len(SONGS_BATCH4)}] Downloading: '{title}'...", flush=True)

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

    total_ani = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%'").fetchone()[0]
    total_all = cursor.execute("SELECT count(*) FROM songs").fetchone()[0]
    conn.close()

    print(f"\n{'='*65}")
    print(f"  ✅ BATCH 4: {downloaded} downloaded | {skipped} skipped | {failed} failed")
    print(f"  ⚡ ANIRUDH: {total_ani} songs | 🎧 TOTAL: {total_all} songs")
    print(f"{'='*65}")


if __name__ == "__main__":
    main()
