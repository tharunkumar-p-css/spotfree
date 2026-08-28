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
# BATCH 3 — 130+ MORE unique Anirudh songs
# Movies NOT covered in Batch 1 & 2
# =====================================================================
SONGS_BATCH3 = [
    # ===== Maan Karate 2014 =====
    ("Pakka Local Maan Karate Anirudh song official", "Pakka Local", "Anirudh Ravichander (Maan Karate)"),

    # ===== Naanum Rowdy Dhaan 2015 =====
    ("Ooru Vittu Ouru Vandhu Naanum Rowdy Dhaan Anirudh", "Ooru Vittu Ouru Vandhu", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),

    # ===== Kaththi 2014 =====
    ("The Sword of Kaththi Anirudh Vijay Kaththi", "The Sword of Kaththi", "Anirudh Ravichander (Kaththi)"),
    ("Selfie Pulla Kaththi Anirudh Vijay Sunidhi Chauhan", "Selfie Pulla (Kaththi)", "Anirudh Ravichander, Sunidhi Chauhan (Kaththi)"),
    ("Nee Partha Vizhigal Kaththi Anirudh", "Nee Partha Vizhigal", "Anirudh Ravichander (Kaththi)"),
    ("Maanja Kaththi Anirudh song", "Maanja", "Anirudh Ravichander (Kaththi)"),
    ("Oh Penne Kaththi Anirudh Tamil", "Oh Penne", "Anirudh Ravichander (Kaththi)"),
    ("Engadi Poranthadhu Kaththi Anirudh Dhanush", "Engadi Poranthadhu", "Anirudh Ravichander (Kaththi)"),

    # ===== VIP 2014 =====
    ("Un Vizhigalil VIP Anirudh Dhanush Shruthi Haasan", "Un Vizhigalil", "Anirudh Ravichander, Shruthi Haasan (VIP)"),
    ("Neeyum Naanum VIP Anirudh Dhanush", "Neeyum Naanum", "Anirudh Ravichander (VIP)"),
    ("Udhungada Sangu VIP 2014 Anirudh Dhanush", "Udhungada Sangu", "Anirudh Ravichander (VIP)"),

    # ===== Vedalam 2015 =====
    ("Veera Vinayaka Vedalam Anirudh Ajith Vishal Dadlani", "Veera Vinayaka", "Anirudh Ravichander, Vishal Dadlani (Vedalam)"),
    ("Aaluma Doluma Vedalam Anirudh Ajith", "Aaluma Doluma", "Anirudh Ravichander (Vedalam)"),
    ("Naan Thedum Sevanthi Poo Vedalam Anirudh", "Naan Thedum Sevanthi Poo", "Anirudh Ravichander (Vedalam)"),
    ("Yennai Maatrum Kadhale Vedalam Anirudh Sid Sriram", "Yennai Maatrum Kadhale", "Sid Sriram, Anirudh Ravichander (Vedalam)"),
    ("Idhazhin Oram Vedalam Anirudh", "Idhazhin Oram (Vedalam)", "Anirudh Ravichander (Vedalam)"),

    # ===== Iru Mugan 2016 =====
    ("Inaindha Nenjangal Iru Mugan Anirudh 2016", "Inaindha Nenjangal", "Anirudh Ravichander (Iru Mugan)"),
    ("Machi Open The Bottle Iru Mugan Anirudh Nakash Aziz", "Machi Open The Bottle", "Anirudh Ravichander, Nakash Aziz (Iru Mugan)"),
    ("Kannaana Kanney Iru Mugan Anirudh Tamil", "Kannaana Kanney (Iru Mugan)", "Anirudh Ravichander (Iru Mugan)"),

    # ===== Remo 2016 =====
    ("Vaa Machan Remo Anirudh 2016 Sivakarthikeyan", "Vaa Machan", "Anirudh Ravichander (Remo)"),

    # ===== Kabali 2016 =====
    ("Neruppu Da Kabali Anirudh Pa Ranjith Rajinikanth", "Neruppu Da", "Anirudh Ravichander (Kabali)"),
    ("Semma Weightu Kabali Anirudh Rajinikanth 2016", "Semma Weightu", "Anirudh Ravichander (Kabali)"),
    ("Maya Nadhi Kabali Anirudh Rajinikanth 2016", "Maya Nadhi", "Anirudh Ravichander (Kabali)"),
    ("Ulagam Oruvanukkaaga Kabali Anirudh Rajinikanth", "Ulagam Oruvanukkaaga", "Anirudh Ravichander (Kabali)"),

    # ===== Kaala 2018 =====
    ("Kaala Kaala song Anirudh Rajinikanth Pa Ranjith 2018", "Kaala Kaala", "Anirudh Ravichander (Kaala)"),
    ("Thozha Kaala Anirudh Rajinikanth 2018", "Thozha", "Anirudh Ravichander (Kaala)"),
    ("Semma Simma Kaala Anirudh Rajinikanth 2018 song", "Semma Simma", "Anirudh Ravichander (Kaala)"),
    ("Nindra Nindra Kaala Anirudh Pa Ranjith 2018", "Nindra Nindra", "Anirudh Ravichander (Kaala)"),

    # ===== Vivegam 2017 =====
    ("Surviva Vivegam Anirudh Ajith 2017 official", "Surviva", "Anirudh Ravichander, Yogi B (Vivegam)"),
    ("Do You Know Vivegam Anirudh Ajith 2017 official", "Do You Know", "Anirudh Ravichander (Vivegam)"),
    ("Kanave Kanave Vivegam Anirudh 2017", "Kanave Kanave", "Anirudh Ravichander (Vivegam)"),
    ("Kannai Vittu Vivegam Anirudh 2017", "Kannai Vittu", "Anirudh Ravichander (Vivegam)"),

    # ===== Mersal 2017 =====
    ("Mersal Arasan Mersal Anirudh Vijay 2017 official", "Mersal Arasan", "Anirudh Ravichander (Mersal)"),
    ("Aalaporan Tamizhan Mersal Anirudh Vijay 2017", "Aalaporan Tamizhan", "Anirudh Ravichander (Mersal)"),
    ("Neethanae Mersal Anirudh Vijay Kajal 2017", "Neethanae", "Anirudh Ravichander (Mersal)"),
    ("Unna Vita Mersal Anirudh 2017 official", "Unna Vita", "Anirudh Ravichander (Mersal)"),

    # ===== Thaanaa Serndha Koottam 2018 =====
    ("Sodakku Sokku TSK Anirudh Suriya 2018", "Sodakku Sokku", "Anirudh Ravichander (Thaanaa Serndha Koottam)"),
    ("Kurumba TSK Anirudh Suriya 2018 song", "Kurumba", "Anirudh Ravichander (Thaanaa Serndha Koottam)"),
    ("Vanakkam Mapla TSK Anirudh 2018", "Vanakkam Mapla", "Anirudh Ravichander (Thaanaa Serndha Koottam)"),
    ("Dey Vaa Da TSK Thaanaa Serndha Koottam Anirudh", "Dey Vaa Da", "Anirudh Ravichander (Thaanaa Serndha Koottam)"),
    ("Vaarayo Vaarayo TSK Anirudh 2018", "Vaarayo Vaarayo", "Anirudh Ravichander (Thaanaa Serndha Koottam)"),

    # ===== Sema 2018 =====
    ("Vera Level Sema Anirudh 2018 G.V.Prakash", "Vera Level", "Anirudh Ravichander (Sema)"),
    ("Andangkaka Sema Anirudh G.V.Prakash 2018", "Andangkaka", "Anirudh Ravichander (Sema)"),
    ("Kutti Story Sema Anirudh 2018 official", "Kutti Story (Sema)", "Anirudh Ravichander (Sema)"),
    ("Odaara Odaara Sema Anirudh 2018 Tamil", "Odaara Odaara", "Anirudh Ravichander (Sema)"),

    # ===== Petta 2019 =====
    ("Petta Paraak Petta Anirudh Rajinikanth 2019 official", "Petta Paraak", "Anirudh Ravichander (Petta)"),
    ("Marana Mass Petta Anirudh Rajinikanth 2019", "Marana Mass", "Anirudh Ravichander (Petta)"),
    ("Naan Yaar Petta Anirudh Rajinikanth 2019 song", "Naan Yaar", "Anirudh Ravichander (Petta)"),
    ("Ullaallaa Petta Anirudh Nakash Aziz Rajinikanth", "Ullaallaa", "Nakash Aziz, Anirudh Ravichander (Petta)"),
    ("Antha Neram Idha Neram Petta Anirudh 2019", "Antha Neram Idha Neram", "Anirudh Ravichander (Petta)"),

    # ===== Comali 2019 =====
    ("Kannamoochi Yenada Comali Anirudh Jayam Ravi 2019", "Kannamoochi Yenada", "Anirudh Ravichander (Comali)"),
    ("Kaadhal Munnetra Kazhagam Comali Anirudh 2019", "Kaadhal Munnetra Kazhagam", "Anirudh Ravichander (Comali)"),
    ("Kannaana Kanney Comali Anirudh 2019", "Kannaana Kanney (Comali)", "Anirudh Ravichander (Comali)"),

    # ===== Bigil 2019 =====
    ("Bigil title song Anirudh Vijay 2019 official", "Bigil Title Song", "Anirudh Ravichander (Bigil)"),
    ("Singappenney Bigil Anirudh Sid Sriram 2019", "Singappenney", "Anirudh Ravichander, Sid Sriram (Bigil)"),
    ("Verithanam Bigil Anirudh Vijay 2019 official", "Verithanam", "Anirudh Ravichander (Bigil)"),
    ("Rayappan Bigil Anirudh Vijay 2019 song", "Rayappan", "Anirudh Ravichander (Bigil)"),
    ("Sirikkadhey Bigil Anirudh Sunidhi Chauhan Vijay", "Sirikkadhey (Bigil)", "Anirudh Ravichander, Sunidhi Chauhan (Bigil)"),

    # ===== Darbar 2020 =====
    ("Chumma Kizhi Darbar Anirudh Rajinikanth 2020 official", "Chumma Kizhi", "Anirudh Ravichander (Darbar)"),
    ("Kannamma Darbar Anirudh Rajinikanth 2020", "Kannamma", "Anirudh Ravichander (Darbar)"),
    ("Aval Appadithan Darbar Anirudh Rajinikanth 2020", "Aval Appadithan", "Anirudh Ravichander (Darbar)"),
    ("Thani Vazhi Darbar Anirudh Yogi B Rajinikanth 2020", "Thani Vazhi", "Anirudh Ravichander, Yogi B (Darbar)"),

    # ===== Soorarai Pottru 2020 =====
    ("Veyyon Silli Soorarai Pottru Anirudh 2020 official", "Veyyon Silli", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Theendum Innauyir Soorarai Pottru Anirudh 2020", "Theendum Innauyir", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Kaattu Payale Soorarai Pottru Anirudh", "Kaattu Payale", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Unarvu Soorarai Pottru Anirudh 2020 official", "Unarvu", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Ye Yenda Soorarai Pottru Anirudh Suriya 2020", "Ye Yenda", "Anirudh Ravichander (Soorarai Pottru)"),

    # ===== Master 2021 =====
    ("Vaathi Coming Master Anirudh Vijay 2021 official", "Vaathi Coming", "Anirudh Ravichander (Master)"),
    ("Kutti Story Master Anirudh Vijay 2021", "Kutti Story", "Anirudh Ravichander (Master)"),
    ("Master Title Track Anirudh Vijay 2021 official", "Master Title Track", "Anirudh Ravichander (Master)"),
    ("Polladha Ulagam Master Anirudh Vijay 2021", "Polladha Ulagam", "Anirudh Ravichander (Master)"),
    ("Adiye Master Anirudh Vijay 2021 official", "Adiye", "Anirudh Ravichander (Master)"),
    ("Enjoy Enjaami Dhee Anirudh Ravichander 2021 viral", "Enjoy Enjaami", "Dhee ft. Anirudh Ravichander"),

    # ===== Annaatthe 2021 =====
    ("Annaatthe Annaatthe song Anirudh Rajinikanth 2021 official", "Annaatthe Annaatthe", "Anirudh Ravichander (Annaatthe)"),
    ("Vettu Mela Annaatthe Anirudh Rajinikanth 2021", "Vettu Mela", "Anirudh Ravichander (Annaatthe)"),
    ("Naan Pogiren Annaatthe Anirudh 2021 official", "Naan Pogiren", "Anirudh Ravichander (Annaatthe)"),
    ("Inga Enna Solludhu Annaatthe Anirudh 2021", "Inga Enna Solludhu", "Anirudh Ravichander (Annaatthe)"),
    ("Mannangatti Since 1992 Annaatthe Anirudh 2021 official", "Mannangatti Since 1992", "Anirudh Ravichander (Annaatthe)"),

    # ===== Maanaadu 2021 =====
    ("Yethi Yethi Maanaadu Anirudh Simbu 2021 official", "Yethi Yethi", "Anirudh Ravichander (Maanaadu)"),
    ("Oru Murai Kootam Maanaadu Anirudh Simbu 2021", "Oru Murai Kootam", "Anirudh Ravichander (Maanaadu)"),

    # ===== Cobra 2022 =====
    ("Thumbi Thullal Cobra Anirudh Vikram 2022 official", "Thumbi Thullal", "Anirudh Ravichander (Cobra)"),
    ("Nee Naan Kadhal Cobra Anirudh 2022 song", "Nee Naan Kadhal", "Anirudh Ravichander (Cobra)"),
    ("Sariya Illa Cobra Anirudh Vikram 2022", "Sariya Illa", "Anirudh Ravichander (Cobra)"),
    ("Adheeraa Cobra Anirudh Vikram 2022 official", "Adheeraa (Cobra)", "Anirudh Ravichander (Cobra)"),
    ("Manasukkul Konjam Nillu Cobra Anirudh 2022", "Manasukkul Konjam Nillu", "Anirudh Ravichander (Cobra)"),

    # ===== Valimai 2022 =====
    ("Nanga Yaaru Valimai Anirudh Ajith 2022 official", "Nanga Yaaru", "Anirudh Ravichander (Valimai)"),
    ("Nanga Romba Busy Valimai Anirudh Ajith 2022", "Nanga Romba Busy", "Anirudh Ravichander (Valimai)"),
    ("Vaa Vaathiyaare Valimai Anirudh 2022 official", "Vaa Vaathiyaare", "Anirudh Ravichander (Valimai)"),

    # ===== Beast 2022 =====
    ("Halamithi Habibo Beast Anirudh Vijay 2022 official", "Halamithi Habibo", "Anirudh Ravichander (Beast)"),
    ("Jolly O Gymkhana Beast Anirudh Vijay 2022", "Jolly O Gymkhana", "Anirudh Ravichander (Beast)"),
    ("Arabic Kuthu Beast Anirudh Jonita Gandhi 2022", "Arabic Kuthu", "Anirudh Ravichander, Jonita Gandhi (Beast)"),

    # ===== Don 2022 =====
    ("Bae Don Anirudh Sivakarthikeyan 2022 official", "Bae", "Anirudh Ravichander (Don)"),
    ("Run Come Don Anirudh Sivakarthikeyan 2022 song", "Run Come", "Anirudh Ravichander (Don)"),
    ("Marana Mass Don Anirudh Sivakarthikeyan 2022", "Marana Mass (Don)", "Anirudh Ravichander (Don)"),

    # ===== Vikram 2022 =====
    ("Pathala Pathala Vikram Anirudh Kamal Haasan 2022 official", "Pathala Pathala", "Anirudh Ravichander (Vikram)"),
    ("Once Upon a Time Vikram Anirudh Kamal Haasan 2022", "Once Upon a Time", "Anirudh Ravichander (Vikram)"),
    ("Innum Konjam Neram Vikram Anirudh 2022 song", "Innum Konjam Neram", "Anirudh Ravichander (Vikram)"),
    ("Nootrenbadhu Madurai Vikram Anirudh 2022 official", "Nootrenbadhu Madurai", "Anirudh Ravichander (Vikram)"),

    # ===== Doctor 2021 =====
    ("Chellamma Doctor Anirudh Sivakarthikeyan 2021 official", "Chellamma", "Anirudh Ravichander (Doctor)"),
    ("Nenjame Nenjame Doctor Anirudh 2021 song", "Nenjame Nenjame", "Anirudh Ravichander (Doctor)"),
    ("Cool Bro Doctor Anirudh Sivakarthikeyan 2021", "Cool Bro", "Anirudh Ravichander (Doctor)"),
    ("So Baby Doctor Anirudh 2021 official song", "So Baby", "Anirudh Ravichander (Doctor)"),

    # ===== Leo 2023 =====
    ("Naa Ready Leo Anirudh Vijay 2023 official", "Naa Ready", "Anirudh Ravichander (Leo)"),
    ("Badass Leo Anirudh Vijay 2023 official song", "Badass", "Anirudh Ravichander (Leo)"),
    ("Pooveli Leo Anirudh 2023 Vijay official", "Pooveli", "Anirudh Ravichander (Leo)"),
    ("Ordinary Person Leo Anirudh Vijay 2023 song", "Ordinary Person", "Anirudh Ravichander (Leo)"),

    # ===== Jailer 2023 =====
    ("Kaavaalaa Jailer Anirudh Rajinikanth Shilpa Rao 2023", "Kaavaalaa", "Anirudh Ravichander, Shilpa Rao (Jailer)"),
    ("Hukum Jailer Anirudh Rajinikanth 2023 official", "Hukum", "Anirudh Ravichander (Jailer)"),
    ("Laalaa Jailer Anirudh Rajinikanth 2023 song", "Laalaa", "Anirudh Ravichander (Jailer)"),
    ("Anbe Sivam Jailer Anirudh 2023 official Tamil", "Anbe Sivam", "Anirudh Ravichander (Jailer)"),
    ("Jailer Title Track Anirudh 2023 Rajinikanth", "Jailer Title Track", "Anirudh Ravichander (Jailer)"),

    # ===== Thunivu 2023 =====
    ("Chilla Chilla Thunivu Anirudh Ajith 2023 official", "Chilla Chilla", "Anirudh Ravichander (Thunivu)"),
    ("Ada Thada Thunivu Anirudh Ajith 2023 song", "Ada Thada", "Anirudh Ravichander (Thunivu)"),
    ("En Kathai Nee Thunivu Anirudh 2023", "En Kathai Nee", "Anirudh Ravichander (Thunivu)"),

    # ===== Varisu 2023 =====
    ("Roja Kaadhal Varisu Anirudh Vijay 2023 official", "Roja Kaadhal (Varisu)", "Anirudh Ravichander (Varisu)"),
    ("Marthandam Varisu Anirudh Vijay 2023", "Marthandam", "Anirudh Ravichander (Varisu)"),
    ("Poorvakaalathu Varisu Anirudh 2023", "Poorvakaalathu", "Anirudh Ravichander (Varisu)"),
    ("Lady Superstar Varisu Anirudh Vijay 2023 song", "Lady Superstar", "Anirudh Ravichander (Varisu)"),
    ("Rakkamma Kaiya Thattu Varisu Anirudh 2023", "Rakkamma Kaiya Thattu", "Anirudh Ravichander (Varisu)"),

    # ===== Thiruchitrambalam 2022 =====
    ("Mazhai Kuruvi Thiruchitrambalam Anirudh 2022 official", "Mazhai Kuruvi", "Anirudh Ravichander (Thiruchitrambalam)"),
    ("Kaathal Ennadi Thiruchitrambalam Anirudh Dhanush 2022", "Kaathal Ennadi", "Anirudh Ravichander (Thiruchitrambalam)"),
    ("Pogadhey Thiruchitrambalam Anirudh Dhee 2022 song", "Pogadhey", "Anirudh Ravichander, Dhee (Thiruchitrambalam)"),
    ("Kannakkol Pottu Thiruchitrambalam Anirudh 2022", "Kannakkol Pottu", "Anirudh Ravichander (Thiruchitrambalam)"),

    # ===== Devara 2024 =====
    ("Chuttamalle Devara Anirudh NTR 2024 official song", "Chuttamalle", "Anirudh Ravichander (Devara)"),
    ("Fear Song Devara Anirudh NTR Junior 2024 official", "Fear Song", "Anirudh Ravichander (Devara)"),
    ("Dheere Dheere Devara Anirudh 2024 NTR song", "Dheere Dheere", "Anirudh Ravichander (Devara)"),

    # ===== Indian 2 2024 =====
    ("Paaraa Indian 2 Anirudh Kamal Haasan Shakthisree 2024", "Paaraa", "Anirudh Ravichander, Shakthisree Gopalan (Indian 2)"),

    # ===== Jawan 2023 =====
    ("Zinda Banda Jawan Anirudh Shah Rukh Khan 2023", "Zinda Banda", "Anirudh Ravichander (Jawan)"),
    ("Chaleya Jawan Anirudh Shah Rukh Khan 2023 official", "Chaleya", "Anirudh Ravichander (Jawan)"),
    ("Not Ramaiya Vastavaiya Jawan Anirudh SRK 2023", "Not Ramaiya Vastavaiya", "Anirudh Ravichander (Jawan)"),

    # ===== Good Bad Ugly 2025 =====
    ("Good Bad Ugly Title Track Anirudh Ajith 2025 official", "Good Bad Ugly Title Track", "Anirudh Ravichander (Good Bad Ugly)"),
    ("Villain Villain Good Bad Ugly Anirudh Ajith 2025 song", "Villain Villain", "Anirudh Ravichander (Good Bad Ugly)"),

    # ===== Kolamaavu Kokila 2018 =====
    ("Thittam Poda Theriyala Kolamaavu Kokila Anirudh", "Thittam Poda Theriyala", "Anirudh Ravichander (Kolamaavu Kokila)"),
    ("Aathi Kolamaavu Kokila Anirudh Sri Divya", "Aathi", "Anirudh Ravichander (Kolamaavu Kokila)"),

    # ===== Kaithi 2019 =====
    ("Kannaana Kanney Kaithi Anirudh Karthi 2019 song", "Kannaana Kanney (Kaithi)", "Anirudh Ravichander (Kaithi)"),

    # ===== Maari 2 2018 =====
    ("Rowdy Baby Maari 2 Dhanush Dhee Anirudh 2018 official", "Rowdy Baby (Maari 2)", "Dhanush, Dhee, Anirudh Ravichander (Maari 2)"),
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
    print(f"Batch 3 to process: {len(SONGS_BATCH3)}")
    print("=" * 65)

    downloaded = 0
    skipped = 0
    failed = 0

    for i, (query, title, artist) in enumerate(SONGS_BATCH3, 1):
        if title.lower().strip() in existing:
            print(f"[{i}/{len(SONGS_BATCH3)}] SKIP: '{title}'")
            skipped += 1
            continue

        file_stem = f"ani_b3_{downloaded+1:04d}_{sanitize_filename(title)}"
        dest_path = STORAGE_DIR / file_stem
        print(f"[{i}/{len(SONGS_BATCH3)}] Downloading: '{title}'...", flush=True)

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
    print(f"  ✅ BATCH 3 DONE: {downloaded} downloaded | {skipped} skipped | {failed} failed")
    print(f"  ⚡ ANIRUDH: {total_ani} | 🎧 TOTAL: {total_all}")
    print(f"{'='*65}")


if __name__ == "__main__":
    main()
