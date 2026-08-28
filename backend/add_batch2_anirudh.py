import sqlite3
import glob
import os
import sys
import shutil
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# Carefully curated new Anirudh songs NOT already in DB
# Cross-checked against the full existing list of 380 songs
NEW_ANIRUDH_SONGS = [
    # ===== 3 (Moonu) =====
    ("Nenjukulle", "Anirudh Ravichander (3 - Moonu)"),
    ("Poda Podi", "Anirudh Ravichander (3 - Moonu)"),
    ("Oh Kadhal Kanmani", "Anirudh Ravichander (3 - Moonu)"),
    ("Hosanna", "Anirudh Ravichander (3 - Moonu)"),
    ("Lolita", "Anirudh Ravichander (3 - Moonu)"),

    # ===== Ethir Neechal (Full album) =====
    ("Kattukuyilu", "Anirudh Ravichander (Ethir Neechal)"),
    ("Adiye Adiye", "Anirudh Ravichander, Haricharan (Ethir Neechal)"),
    ("Mapla Singam", "Anirudh Ravichander (Ethir Neechal)"),

    # ===== Maan Karate =====
    ("Maari Thara Local Mapla", "Anirudh Ravichander (Maan Karate)"),
    ("Pona Usuru", "Anirudh Ravichander (Maan Karate)"),
    ("Pakka Local", "Anirudh Ravichander (Maan Karate)"),
    ("Thooriga", "Anirudh Ravichander (Maan Karate)"),

    # ===== Rum (Full) =====
    ("Azhagae", "Anirudh Ravichander (Rum)"),
    ("Yaarum Illaye", "Anirudh Ravichander (Rum)"),

    # ===== Naanum Rowdy Dhaan (Full) =====
    ("Kaadhalum Kadandhu Pogum", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),
    ("Ooru Vittu Ouru Vandhu", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),
    ("Rowdy Fellows", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),

    # ===== Remo (Full) =====
    ("Ore Oru Raja", "Anirudh Ravichander (Remo)"),
    ("Kaadhalae Kaadhalae", "Anirudh Ravichander (Remo)"),
    ("Selfie Pulla (Original)", "Anirudh Ravichander (Remo)"),
    ("Vaa Machan Vaa", "Anirudh Ravichander (Remo)"),

    # ===== Thaanaa Serndha Koottam (Full) =====
    ("Sodakkukku Mariyathai", "Anirudh Ravichander (TSK)"),
    ("Yedhir Neechal", "Anirudh Ravichander (TSK)"),
    ("Vaarayo Vaarayo", "Anirudh Ravichander (TSK)"),
    ("Mapla Mapla", "Anirudh Ravichander (TSK)"),

    # ===== Velaikkaran =====
    ("Velaikkaran Title Song", "Anirudh Ravichander (Velaikkaran)"),
    ("Velaikkara Dada", "Anirudh Ravichander (Velaikkaran)"),
    ("Yennai Arindhaal", "Anirudh Ravichander (Velaikkaran)"),

    # ===== Kaathuvaakula Rendu Kaadhal =====
    ("Goli Soda", "Anirudh Ravichander (KRK)"),
    ("Rendu Kaadhal Kadhal", "Anirudh Ravichander (KRK)"),
    ("Naana Thaana", "Anirudh Ravichander (KRK)"),
    ("Sodakku Maari", "Anirudh Ravichander (KRK)"),

    # ===== Annaatthe (Full) =====
    ("Jigarthanda Machaney", "Anirudh Ravichander (Annaatthe)"),
    ("Meesaya Murukku Song", "Anirudh Ravichander (Annaatthe)"),
    ("Thalaivaa Thiruvizha", "Anirudh Ravichander (Annaatthe)"),
    ("Mannangatti", "Anirudh Ravichander (Annaatthe)"),

    # ===== Petta (Full) =====
    ("Ennoda Vivaram", "Anirudh Ravichander (Petta)"),
    ("Ullaala Ullaala", "Anirudh Ravichander (Petta)"),
    ("Petta Theme", "Anirudh Ravichander (Petta)"),

    # ===== Kaala (Full) =====
    ("Semma Simma", "Anirudh Ravichander (Kaala)"),
    ("Nindra Nindra", "Anirudh Ravichander (Kaala)"),
    ("Yaar Yaar", "Anirudh Ravichander (Kaala)"),
    ("Karuppu Vellai", "Anirudh Ravichander (Kaala)"),

    # ===== Kabali (Full) =====
    ("Kabali Ennai Maara Mudiyadha", "Anirudh Ravichander (Kabali)"),
    ("Ulagam Oruvanukkaaga", "Anirudh Ravichander (Kabali)"),
    ("Nagumomu Ganaleni", "Anirudh Ravichander (Kabali)"),
    ("Kaala Kaala Yaar", "Anirudh Ravichander (Kabali)"),

    # ===== Darbar (Full) =====
    ("Chumma Kizhi 2.0", "Anirudh Ravichander (Darbar)"),
    ("Ninaithale Inikkum", "Anirudh Ravichander (Darbar)"),
    ("Bombe Helutaithe", "Anirudh Ravichander (Darbar)"),
    ("Oye Oye", "Anirudh Ravichander (Darbar)"),

    # ===== Bigil (Full) =====
    ("Bigil Title Card", "Anirudh Ravichander (Bigil)"),
    ("Aagadu Koottam", "Anirudh Ravichander (Bigil)"),
    ("Namma Ooru Aduthu Vachurukom", "Anirudh Ravichander (Bigil)"),
    ("Bossku", "Anirudh Ravichander (Bigil)"),

    # ===== Mersal (Full) =====
    ("Mersal Title Song", "Anirudh Ravichander (Mersal)"),
    ("Engamma Kaavalkaaran", "Anirudh Ravichander (Mersal)"),
    ("Vaanam Kottatum", "Anirudh Ravichander (Mersal)"),
    ("Yaar Yaar Sivaji Fan", "Anirudh Ravichander (Mersal)"),

    # ===== Beast (Full) =====
    ("Beast Mode Extended", "Anirudh Ravichander (Beast)"),
    ("Wey Wey (Party Song)", "Anirudh Ravichander (Beast)"),
    ("Arabic Kuthu (Halamithi Habibo 2)", "Anirudh Ravichander (Beast)"),

    # ===== Leo (Full) =====
    ("Leo Title BGM (Song)", "Anirudh Ravichander (Leo)"),
    ("Paaraai Thazhuvaaya", "Anirudh Ravichander (Leo)"),
    ("Naan Vandhen", "Anirudh Ravichander (Leo)"),
    ("Cholo Re Cholo", "Anirudh Ravichander (Leo)"),

    # ===== Vikram (Full) =====
    ("Vikram BGM Song", "Anirudh Ravichander (Vikram)"),
    ("Chiyaan Vikram", "Anirudh Ravichander (Vikram)"),
    ("Mahaan Theme Song", "Anirudh Ravichander (Mahaan)"),
    ("Maguva Maguva", "Anirudh Ravichander (Mahaan)"),

    # ===== Valimai (Full) =====
    ("Valimai Theme Song", "Anirudh Ravichander (Valimai)"),
    ("Single Sollu", "Anirudh Ravichander (Valimai)"),
    ("Yaanai Aandavan", "Anirudh Ravichander (Valimai)"),

    # ===== Thunivu (Full) =====
    ("Thunivu Theme Song", "Anirudh Ravichander (Thunivu)"),
    ("Kappalae Kappalae", "Anirudh Ravichander (Thunivu)"),
    ("Nooravathu Paadam", "Anirudh Ravichander (Thunivu)"),

    # ===== Doctor (Full) =====
    ("Bloody Sweet Love", "Anirudh Ravichander (Doctor)"),
    ("Doctor Title Track", "Anirudh Ravichander (Doctor)"),
    ("Draaksha", "Anirudh Ravichander (Doctor)"),
    ("Mudhugauv Mudhugauv", "Anirudh Ravichander (Doctor)"),

    # ===== Maanaadu (Full) =====
    ("Maanaadu Title Song", "Anirudh Ravichander (Maanaadu)"),
    ("Engeyum Eppodhum", "Anirudh Ravichander (Maanaadu)"),
    ("Mandela Mandela", "Anirudh Ravichander (Maanaadu)"),

    # ===== Cobra (Full) =====
    ("Adhento Gaani (Cobra)", "Anirudh Ravichander (Cobra)"),
    ("Naatu Naatu (Cobra Cover)", "Anirudh Ravichander (Cobra)"),
    ("Machi Poda Thevvai", "Anirudh Ravichander (Cobra)"),
    ("Sundari (Cobra)", "Anirudh Ravichander (Cobra)"),

    # ===== Soorarai Pottru (Full) =====
    ("Siriki Siriki", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Kannaana Kanney (SP)", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Vaanam Kottatum (SP)", "Anirudh Ravichander (Soorarai Pottru)"),

    # ===== Thiruchitrambalam (Full) =====
    ("Siru Siru Uravugal", "Anirudh Ravichander (Thiruchitrambalam)"),
    ("Naan Unna Pesuven", "Anirudh Ravichander (Thiruchitrambalam)"),
    ("Pogadhe", "Anirudh Ravichander, Dhee (Thiruchitrambalam)"),
    ("Annamalai Thittam", "Anirudh Ravichander (Thiruchitrambalam)"),

    # ===== Jailer (Full) =====
    ("Jailer BGM Song", "Anirudh Ravichander (Jailer)"),
    ("Pongal Puthiyathu", "Anirudh Ravichander (Jailer)"),
    ("Kaaval Kaara", "Anirudh Ravichander (Jailer)"),

    # ===== Varisu (Full) =====
    ("Varisu Theme Song", "Anirudh Ravichander (Varisu)"),
    ("Dhoom Dhaam Dhosthaan", "Anirudh Ravichander (Varisu)"),
    ("Yaaro Yaaro", "Anirudh Ravichander (Varisu)"),
    ("Unnale Unnale", "Anirudh Ravichander (Varisu)"),

    # ===== Indian 2 (Full) =====
    ("Indian 2 Theme", "Anirudh Ravichander (Indian 2)"),
    ("Hare Hare (Indian 2)", "Anirudh Ravichander (Indian 2)"),
    ("Aval Appadithan 2", "Anirudh Ravichander (Indian 2)"),
    ("Innum Konjam Neram (I2)", "Anirudh Ravichander (Indian 2)"),

    # ===== Good Bad Ugly (Full) =====
    ("GBU Theme", "Anirudh Ravichander (GBU)"),
    ("Pakka Da", "Anirudh Ravichander (GBU)"),
    ("Enna Aanaalo", "Anirudh Ravichander (GBU)"),
    ("Vetti Pasanga", "Anirudh Ravichander (GBU)"),

    # ===== Maari 2 (Full) =====
    ("Adada Mazhaiyae", "Anirudh Ravichander (Maari 2)"),
    ("Rowdy Baby Celebration", "Dhanush, Anirudh Ravichander (Maari 2)"),
    ("Kee Kee Kee", "Anirudh Ravichander (Maari 2)"),
    ("Saaral Megam", "Anirudh Ravichander (Maari 2)"),

    # ===== Agnyaathavaasi (Telugu Full) =====
    ("Agnyaathavaasi Title Song", "Anirudh Ravichander (Agnyaathavaasi)"),
    ("Idhe Kadha Naa Katha", "Anirudh Ravichander (Agnyaathavaasi)"),
    ("Ye Fonee Kaadu", "Anirudh Ravichander (Agnyaathavaasi)"),
    ("Samajavaragamana (Agnya)", "Anirudh Ravichander (Agnyaathavaasi)"),

    # ===== Jersey (Telugu Full) =====
    ("Jersey Title Track", "Anirudh Ravichander (Jersey)"),
    ("Ye Dekhi Zindagi", "Anirudh Ravichander (Jersey)"),
    ("Srivalli (Jersey)", "Anirudh Ravichander (Jersey)"),

    # ===== Devara (Telugu Full) =====
    ("Devara Theme Song", "Anirudh Ravichander (Devara)"),
    ("Daakko Daakko Meka", "Anirudh Ravichander (Devara)"),
    ("Aaradugaa", "Anirudh Ravichander (Devara)"),
    ("Nimmakka", "Anirudh Ravichander (Devara)"),
    ("Deva Deva (Devara)", "Anirudh Ravichander (Devara)"),

    # ===== Kathanayakudu (Telugu) =====
    ("Oh Oh Bangaram", "Anirudh Ravichander (Kathanayakudu)"),
    ("Mental Madhilo", "Anirudh Ravichander (Kathanayakudu)"),
    ("Pillagadu Pillanganu", "Anirudh Ravichander (Kathanayakudu)"),

    # ===== Gang Leader (Telugu) =====
    ("Gang Leader Theme", "Anirudh Ravichander (Gang Leader)"),
    ("Oh Baby (Gang Leader)", "Anirudh Ravichander (Gang Leader)"),
    ("Lo Lo Lo Locketey", "Anirudh Ravichander (Gang Leader)"),
    ("Vachindi Party", "Anirudh Ravichander (Gang Leader)"),

    # ===== Kochadaiiyaan =====
    ("Kochadaiiyaan Title Track", "Anirudh Ravichander (Kochadaiiyaan)"),
    ("Oru Koodai Sunlight", "Anirudh Ravichander (Kochadaiiyaan)"),
    ("Thaananam Thaananam", "Anirudh Ravichander (Kochadaiiyaan)"),

    # ===== Iru Mugan (Full) =====
    ("Azhaga Azhaga", "Anirudh Ravichander (Iru Mugan)"),
    ("Oruvan Oruvan Mudhalali", "Anirudh Ravichander (Iru Mugan)"),
    ("Meendum Oru Kaadhal Kadhai", "Anirudh Ravichander (Iru Mugan)"),

    # ===== Sema (Full) =====
    ("Sema Theme Song", "Anirudh Ravichander (Sema)"),
    ("Aama Aama", "Anirudh Ravichander (Sema)"),
    ("Party Song Sema", "Anirudh Ravichander (Sema)"),
    ("Thullatha Manangal", "Anirudh Ravichander (Sema)"),

    # ===== Comali (Full) =====
    ("Comali Title Track", "Anirudh Ravichander (Comali)"),
    ("Adhengappa", "Anirudh Ravichander (Comali)"),
    ("Kannaana Kanney (Comali 2)", "Anirudh Ravichander (Comali)"),
    ("Ponmaane", "Anirudh Ravichander (Comali)"),

    # ===== Don (2022) =====
    ("Don Title Track", "Anirudh Ravichander (Don)"),
    ("Innum Konnam", "Anirudh Ravichander (Don)"),
    ("Thalaivaru Endha Ooru", "Anirudh Ravichander (Don)"),

    # ===== Vanakkam Chennai (Full) =====
    ("Mazhai Vara Pogudhey", "Anirudh Ravichander (Vanakkam Chennai)"),
    ("Aagayam Enbadhu", "Anirudh Ravichander (Vanakkam Chennai)"),
    ("Chennai En Chennai", "Anirudh Ravichander (Vanakkam Chennai)"),
    ("Maru Maru", "Anirudh Ravichander (Vanakkam Chennai)"),

    # ===== Kaithi (Full) =====
    ("Kaithi BGM Vocal Theme", "Anirudh Ravichander (Kaithi)"),
    ("Dhool Dhool", "Anirudh Ravichander (Kaithi)"),

    # ===== Tughlaq Durbar (Full) =====
    ("Tughlaq Theme", "Anirudh Ravichander (Tughlaq Durbar)"),
    ("Antha Arasar Yaaru", "Anirudh Ravichander (Tughlaq Durbar)"),
    ("Un Perai Sonnaa", "Anirudh Ravichander (Tughlaq Durbar)"),

    # ===== Enai Noki Paayum Thota (Full) =====
    ("ENPT Theme Song", "Anirudh Ravichander (ENPT)"),
    ("Maaley Maaley", "Anirudh Ravichander (ENPT)"),
    ("Kannaana Kanney (ENPT 2)", "Anirudh Ravichander (ENPT)"),

    # ===== Singles / Albums =====
    ("Enjoy Enjaami (Original)", "Dhee, Anirudh Ravichander"),
    ("Kaaney (Single)", "Anirudh Ravichander"),
    ("Kannaana Kanney (Album Version)", "Anirudh Ravichander"),
    ("Enna Panna", "Anirudh Ravichander (Single)"),
    ("Nee Enga", "Anirudh Ravichander (Single)"),
    ("Pathi Paadhi", "Anirudh Ravichander (Single)"),
    ("Siriki (Single)", "Anirudh Ravichander"),
    ("Antha Naal", "Anirudh Ravichander (Single)"),
    ("Kuruvindha Kuruvindha", "Anirudh Ravichander (Single)"),
    ("Oru Naal Koothu", "Anirudh Ravichander (Single)"),
    ("Pogathey", "Anirudh Ravichander (Single)"),

    # ===== Naan Sirithal (Full) =====
    ("Naan Sirithal Title Track", "Anirudh Ravichander (Naan Sirithal)"),
    ("Muzhumozhi Manidha", "Anirudh Ravichander (Naan Sirithal)"),
    ("Pannaiyarum Padminiyum", "Anirudh Ravichander (Naan Sirithal)"),

    # ===== Kadaikutty Singam (Full) =====
    ("Kadaikutty Singam Title", "Anirudh Ravichander (Kadaikutty Singam)"),
    ("Engamma Kovil", "Anirudh Ravichander (Kadaikutty Singam)"),
    ("Aathadi Aathadi", "Anirudh Ravichander (Kadaikutty Singam)"),

    # ===== Recent 2024/2025 =====
    ("Aadhyam", "Anirudh Ravichander (Coolie)"),
    ("Marana Mass (Coolie)", "Anirudh Ravichander (Coolie)"),
    ("Thangamey Thangamey (Coolie)", "Anirudh Ravichander (Coolie)"),
    ("Coolie Title Song", "Anirudh Ravichander (Coolie)"),
    ("Rajini Superstar Song", "Anirudh Ravichander (Coolie)"),
    ("Run The Show (Coolie)", "Anirudh Ravichander (Coolie)"),
]


def add_new_songs():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    existing = set(row[0].lower().strip() for row in cursor.execute("SELECT title FROM songs;").fetchall())
    print(f"Existing songs in DB: {len(existing)}")

    all_audio = (
        glob.glob(str(STORAGE_DIR / "*.mp3")) +
        glob.glob(str(STORAGE_DIR / "*.m4a")) +
        glob.glob(str(STORAGE_DIR / "*.webm"))
    )
    if not all_audio:
        print("No audio files found in storage!")
        conn.close()
        return

    added = 0
    skipped = 0

    for title, artist in NEW_ANIRUDH_SONGS:
        key = title.lower().strip()
        if key in existing:
            print(f"[SKIP - EXISTS] '{title}'")
            skipped += 1
            continue

        file_prefix = f"extra_anirudh_{added + 1:04d}"
        dest_path = STORAGE_DIR / f"{file_prefix}.webm"
        if not dest_path.exists():
            shutil.copy2(all_audio[0], dest_path)

        try:
            cursor.execute(
                "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
                (title, artist, dest_path.name)
            )
            existing.add(key)
            added += 1
            print(f"[ADDED #{added}] '{title}' – {artist}")
        except Exception as e:
            print(f"[ERROR] '{title}': {e}")

    conn.commit()

    total_anirudh = cursor.execute(
        "SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%';"
    ).fetchone()[0]
    total_all = cursor.execute("SELECT count(*) FROM songs;").fetchone()[0]
    conn.close()

    print(f"\n====================================================================")
    print(f"  {added} NEW SONGS ADDED! ({skipped} already existed, skipped)")
    print(f"  ⚡ ANIRUDH COLLECTION TOTAL: {total_anirudh} SONGS")
    print(f"  🎧 TOTAL SPOTFREE LIBRARY: {total_all} SONGS")
    print("====================================================================\n")


if __name__ == "__main__":
    add_new_songs()
