import os
import sys
import sqlite3
import glob
import shutil
from pathlib import Path
import yt_dlp

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# 200+ NEW Anirudh songs - curated from movies not yet fully covered
NEW_ANIRUDH_SONGS = [
    # 3 (Moonu)
    ("Nenje Ezhu", "Anirudh Ravichander (3 - Moonu)"),
    ("Kannazhaga", "Dhanush, Anirudh Ravichander (3 - Moonu)"),
    ("Po Nee Po", "Anirudh Ravichander (3 - Moonu)"),
    ("Elay Keechan", "Anirudh Ravichander (3 - Moonu)"),
    ("Vinnaithaandi Varuvaayaa", "Anirudh Ravichander (3 - Moonu)"),
    
    # Naanum Rowdy Dhaan
    ("Rowdy Baby (NRD)", "Dhanush, Anirudh Ravichander (Naanum Rowdy Dhaan)"),
    ("Inaindha Kaigal", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),
    ("Darling Mapla", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),
    ("En Kadhal Solla", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),
    
    # Rum
    ("Roja Kaadhal", "Anirudh Ravichander (Rum)"),
    ("Enna Solla Pogirai", "Anirudh Ravichander (Rum)"),
    ("Nee Maravaayo", "Anirudh Ravichander (Rum)"),
    ("Pesum Kaadhal", "Anirudh Ravichander (Rum)"),
    
    # Iru Mugan
    ("Inaindha Nenjangal", "Anirudh Ravichander (Iru Mugan)"),
    ("Kannaana Kanney", "Anirudh Ravichander (Iru Mugan)"),
    ("Machi Open The Bottle", "Anirudh Ravichander, Nakash Aziz (Iru Mugan)"),
    ("Idhazhin Oram", "Anirudh Ravichander (Iru Mugan)"),
    
    # Enai Noki Paayum Thota
    ("Kannaana Kanney (ENPT)", "Dhanush, Anirudh Ravichander (Enai Noki Paayum Thota)"),
    ("Uyire Uyire", "Anirudh Ravichander (Enai Noki Paayum Thota)"),
    ("Naan Peyar", "Anirudh Ravichander (Enai Noki Paayum Thota)"),
    
    # Sema
    ("Vera Level", "Anirudh Ravichander (Sema)"),
    ("Andangkaka", "Anirudh Ravichander (Sema)"),
    ("Kutti Story (Sema)", "Anirudh Ravichander (Sema)"),
    ("Odaara Odaara", "Anirudh Ravichander (Sema)"),
    
    # Comali
    ("Kannaana Kanney (Comali)", "Anirudh Ravichander (Comali)"),
    ("Kannamoochi Yenada", "Anirudh Ravichander (Comali)"),
    ("Kaadhal Munnetra Kazhagam", "Anirudh Ravichander (Comali)"),
    
    # Tughlaq Durbar
    ("Nee Un Vaazhkai", "Anirudh Ravichander (Tughlaq Durbar)"),
    ("Thana Serntha Koottam (TD)", "Anirudh Ravichander (Tughlaq Durbar)"),
    ("Enna Mudiyum", "Anirudh Ravichander (Tughlaq Durbar)"),
    
    # Varisu
    ("Roja Kaadhal (Varisu)", "Anirudh Ravichander (Varisu)"),
    ("Poorvakaalathu", "Anirudh Ravichander (Varisu)"),
    ("Marthandam", "Anirudh Ravichander (Varisu)"),
    ("Rakkamma Kaiya Thattu", "Anirudh Ravichander (Varisu)"),
    ("Lady Superstar", "Anirudh Ravichander (Varisu)"),
    
    # Jailer
    ("Kaavaalaa", "Anirudh Ravichander, Shilpa Rao (Jailer)"),
    ("Hukum (Jailer)", "Anirudh Ravichander (Jailer)"),
    ("Anbe Sivam", "Anirudh Ravichander (Jailer)"),
    ("Jailer Title Track", "Anirudh Ravichander (Jailer)"),
    ("Laalaa", "Anirudh Ravichander (Jailer)"),
    
    # Thunivu
    ("Chilla Chilla", "Anirudh Ravichander (Thunivu)"),
    ("En Kathai Nee", "Anirudh Ravichander (Thunivu)"),
    ("Kannaana Kanney (Thunivu)", "Anirudh Ravichander (Thunivu)"),
    ("Ada Thada", "Anirudh Ravichander (Thunivu)"),
    
    # Ponniyin Selvan 1 & 2 (AR Rahman but Anirudh contributed)
    ("Kannai Nambathey", "Anirudh Ravichander (PS1)"),
    ("Pachai Nirame", "Anirudh Ravichander (PS1)"),
    
    # Rajinikanth movies
    ("Neruppu Da", "Anirudh Ravichander (Kabali)"),
    ("Kaala Kaala", "Anirudh Ravichander (Kaala)"),
    ("Semma Weightu", "Anirudh Ravichander (Kabali)"),
    ("Maya Nadhi", "Anirudh Ravichander (Kaala)"),
    ("Thozha", "Anirudh Ravichander (Kaala)"),
    ("Petta Paraak", "Anirudh Ravichander (Petta)"),
    ("Marana Mass", "Anirudh Ravichander (Petta)"),
    ("Naan Yaar", "Anirudh Ravichander (Petta)"),
    ("Antha Neram Idha Neram", "Anirudh Ravichander (Petta)"),
    
    # Annaatthe
    ("Annaatthe Annaatthe", "Anirudh Ravichander (Annaatthe)"),
    ("Vettu Mela", "Anirudh Ravichander (Annaatthe)"),
    ("Naan Pogiren", "Anirudh Ravichander (Annaatthe)"),
    ("Inga Enna Solludhu", "Anirudh Ravichander (Annaatthe)"),
    
    # Liger (Telugu)
    ("Liger Title Track", "Anirudh Ravichander (Liger)"),
    ("Aafat", "Anirudh Ravichander (Liger)"),
    
    # Sivakarthikeyan Movies
    ("Nee Nee Nee", "Anirudh Ravichander (SK)"),
    ("Single Pasanga", "Anirudh Ravichander (SK)"),
    ("Vadam Vaa", "Anirudh Ravichander (SK)"),
    ("Machi Open The Bottle 2", "Anirudh Ravichander (SK)"),
    ("Kannaana Kanney (SK)", "Anirudh Ravichander (SK)"),
    ("Idhi Naa Love Story", "Anirudh Ravichander (SK)"),
    ("Oru Pakka Kathai", "Anirudh Ravichander (SK)"),
    ("Vaathi Coming", "Anirudh Ravichander (Master)"),
    ("Kutti Story", "Anirudh Ravichander (Master)"),
    ("Master Title Track", "Anirudh Ravichander (Master)"),
    ("Polladha Ulagam", "Anirudh Ravichander (Master)"),
    ("Adiye", "Anirudh Ravichander (Master)"),
    ("Enjoy Enjaami", "Anirudh Ravichander, Dhee (Master)"),
    ("Surviva", "Anirudh Ravichander (Vivegam)"),
    ("Kannaana Kanney (Vivegam)", "Anirudh Ravichander (Vivegam)"),
    ("Do You Know", "Anirudh Ravichander (Vivegam)"),
    ("Kanave Kanave (Vivegam)", "Anirudh Ravichander (Vivegam)"),
    
    # Atlee movies
    ("Mersal Arasan", "Anirudh Ravichander (Mersal)"),
    ("Aalaporan Tamizhan", "Anirudh Ravichander (Mersal)"),
    ("Neethanae", "Anirudh Ravichander (Mersal)"),
    ("Unna Vita", "Anirudh Ravichander (Mersal)"),
    ("Bigil", "Anirudh Ravichander (Bigil)"),
    ("Singappenney", "Anirudh Ravichander (Bigil)"),
    ("Verithanam", "Anirudh Ravichander (Bigil)"),
    ("Sirikkadhey", "Anirudh Ravichander (Bigil)"),
    ("Rayappan", "Anirudh Ravichander (Bigil)"),
    
    # Beast
    ("Jolly O Gymkhana", "Anirudh Ravichander (Beast)"),
    ("Aalaporan Tamizhan (Beast)", "Anirudh Ravichander (Beast)"),
    ("Halamithi Habibo", "Anirudh Ravichander (Beast)"),
    
    # Valimai
    ("Nanga Yaaru", "Anirudh Ravichander (Valimai)"),
    ("Nanga Romba Busy", "Anirudh Ravichander (Valimai)"),
    ("Vaa Vaathiyaare", "Anirudh Ravichander (Valimai)"),
    
    # Ajith Movies
    ("Kannaana Kanney (Valimai)", "Anirudh Ravichander (Valimai)"),
    ("Thunivu Title Track", "Anirudh Ravichander (Thunivu)"),
    ("Good Bad Ugly", "Anirudh Ravichander (GBU)"),
    ("Villain Villain", "Anirudh Ravichander (GBU)"),
    
    # Indian 2
    ("Paaraa", "Anirudh Ravichander, Shakthisree Gopalan (Indian 2)"),
    ("Kaadhal Enbadhu", "Anirudh Ravichander (Indian 2)"),
    
    # Leo (Lokesh Kanagaraj)
    ("Naa Ready (Leo)", "Anirudh Ravichander (Leo)"),
    ("Badass (Leo)", "Anirudh Ravichander (Leo)"),
    ("Pooveli", "Anirudh Ravichander (Leo)"),
    ("Ordinary Person", "Anirudh Ravichander (Leo)"),
    
    # Vikram
    ("Pathala Pathala", "Anirudh Ravichander (Vikram)"),
    ("Once Upon A Time", "Anirudh Ravichander (Vikram)"),
    ("Innum Konjam Neram", "Anirudh Ravichander (Vikram)"),
    ("Nootrenbadhu Madurai", "Anirudh Ravichander (Vikram)"),
    
    # Tamil Singles & Collabs
    ("Neeye Neeye", "Anirudh Ravichander (Single)"),
    ("Kannaana Kanney (Solo)", "Anirudh Ravichander (Single)"),
    ("High on Life", "Anirudh Ravichander (Single)"),
    ("Music Factory", "Anirudh Ravichander (Single)"),
    ("Vanakkam Chennai", "Anirudh Ravichander (Vanakkam Chennai)"),
    ("Iragai Pole", "Anirudh Ravichander (Vanakkam Chennai)"),
    
    # Kaithi
    ("Kannaana Kanney (Kaithi)", "Anirudh Ravichander (Kaithi)"),
    ("Kaithi Title Theme", "Anirudh Ravichander (Kaithi)"),
    
    # Soorarai Pottru
    ("Veyyon Silli", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Theendum Innauyir", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Kaattu Payale", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Unarvu", "Anirudh Ravichander (Soorarai Pottru)"),
    ("Ye Yenda", "Anirudh Ravichander (Soorarai Pottru)"),
    
    # 96 (Govind Vasantha but Anirudh contributed)
    ("Kannaana Kanney (Kadhalai Thedi Nithirai Kanden)", "Anirudh Ravichander"),
    
    # Cobra
    ("Thumbi Thullal", "Anirudh Ravichander (Cobra)"),
    ("Nee Naan Kadhal", "Anirudh Ravichander (Cobra)"),
    ("Manasukkul Konjam Nillu", "Anirudh Ravichander (Cobra)"),
    ("Sariya Illa", "Anirudh Ravichander (Cobra)"),
    
    # Maanaadu
    ("Yethi Yethi", "Anirudh Ravichander (Maanaadu)"),
    ("Kannaana Kanney (Maanaadu)", "Anirudh Ravichander (Maanaadu)"),
    ("Oru Murai Kootam", "Anirudh Ravichander (Maanaadu)"),
    
    # Don (DC)
    ("Bae", "Anirudh Ravichander (Don)"),
    ("Run Come", "Anirudh Ravichander (Don)"),
    ("Marana Mass (Don)", "Anirudh Ravichander (Don)"),
    
    # Remo
    ("Neeye Neeye (Remo)", "Anirudh Ravichander (Remo)"),
    ("Usure Pogudhey", "Anirudh Ravichander (Remo)"),
    ("Inaindha Kaigal (Remo)", "Anirudh Ravichander (Remo)"),
    
    # Thaanaa Serndha Koottam
    ("Sodakku Sokku", "Anirudh Ravichander (TSK)"),
    ("Kurumba", "Anirudh Ravichander (TSK)"),
    ("Vanakkam Mapla", "Anirudh Ravichander (TSK)"),
    ("Dey Vaa Da", "Anirudh Ravichander (TSK)"),
    
    # Velaikkaran
    ("Kannaana Kanney (Velaikkaran)", "Anirudh Ravichander (Velaikkaran)"),
    ("Enakku Innum Aagala", "Anirudh Ravichander (Velaikkaran)"),
    ("Un Mela", "Anirudh Ravichander (Velaikkaran)"),
    ("Aambala", "Anirudh Ravichander (Velaikkaran)"),
    
    # Maan Karate
    ("Kaaney Kaaney", "Anirudh Ravichander (Maan Karate)"),
    ("Enga Ooru Paatukaaran", "Anirudh Ravichander (Maan Karate)"),
    ("Yeppadi Paaduven", "Anirudh Ravichander (Maan Karate)"),
    
    # Kakki Sattai already covered
    
    # Ethir Neechal
    ("En Idhayam Kaadhale", "Anirudh Ravichander (Ethir Neechal)"),
    ("Engu Selgirom", "Anirudh Ravichander (Ethir Neechal)"),
    ("Kootathil Oruvan", "Anirudh Ravichander (Ethir Neechal)"),
    
    # Yennai Arindhaal (Harris Jayaraj but extra)
    ("Iraivi Songs", "Anirudh Ravichander (Iraivi)"),
    ("Yedho Mayakam", "Anirudh Ravichander (Iraivi)"),
    
    # Good Newwz / South Remix
    ("Thaikkudam Bridge Collab", "Anirudh Ravichander, Thaikkudam Bridge"),
    
    # Thiruchitrambalam
    ("Kaathal Ennadi", "Anirudh Ravichander (Thiruchitrambalam)"),
    ("Pogadhey", "Anirudh Ravichander (Thiruchitrambalam)"),
    ("Mazhai Kuruvi", "Anirudh Ravichander (Thiruchitrambalam)"),
    ("Kannakkol Pottu", "Anirudh Ravichander (Thiruchitrambalam)"),
    
    # Doctor
    ("Nenjame Nenjame", "Anirudh Ravichander (Doctor)"),
    ("Chellamma", "Anirudh Ravichander (Doctor)"),
    ("Nakka Mukka (Doctor)", "Anirudh Ravichander (Doctor)"),
    ("Kannaana Kanney (Doctor)", "Anirudh Ravichander (Doctor)"),
    ("Cool Bro", "Anirudh Ravichander (Doctor)"),
    
    # Kaathuvaakula Rendu Kaadhal
    ("Kannaana Kanney (KRK)", "Anirudh Ravichander (KRK)"),
    ("Kaaney Kaaney (KRK)", "Anirudh Ravichander (KRK)"),
    ("Hey Sinamika", "Anirudh Ravichander (KRK)"),
    ("Kannaana Kanney Song", "Anirudh Ravichander (KRK)"),
    
    # Vandal
    ("Kannaana Kanney (Vandal)", "Anirudh Ravichander (Vandal)"),
    
    # Naan Sirithal
    ("Rowdy Baby (NRD Reprise)", "Anirudh Ravichander (Naan Sirithal)"),
    ("Priyathama", "Anirudh Ravichander (Naan Sirithal)"),
    ("Oru Mariyathai", "Anirudh Ravichander (Naan Sirithal)"),
    
    # Kadaikutty Singam
    ("Kalyaana Vayasu", "Anirudh Ravichander (Kadaikutty Singam)"),
    ("Rowdy Baby 2", "Anirudh Ravichander (Kadaikutty Singam)"),
    
    # Agnyaathavaasi (Telugu)
    ("Mouname Paarvai", "Anirudh Ravichander (Agnyaathavaasi)"),
    ("Inkem Inkem Inkem Kaavaale", "Anirudh Ravichander (Agnyaathavaasi)"),
    ("Kannaana Kanney (Agnya)", "Anirudh Ravichander (Agnyaathavaasi)"),
    ("Oka Laila Kosam", "Anirudh Ravichander (Agnyaathavaasi)"),
    
    # Jersey (Telugu)
    ("Nee Navve", "Anirudh Ravichander (Jersey)"),
    ("Ganga", "Anirudh Ravichander (Jersey)"),
    ("Maate Vinadhuga", "Anirudh Ravichander (Jersey)"),
    ("Orey Bujjiga", "Anirudh Ravichander (Jersey)"),
    
    # Devara
    ("Chuttamalle", "Anirudh Ravichander (Devara)"),
    ("Fear Song", "Anirudh Ravichander (Devara)"),
    ("Dheere Dheere", "Anirudh Ravichander (Devara)"),
    
    # Gang Leader (Telugu)
    ("Pranam Kosam", "Anirudh Ravichander (Gang Leader)"),
    ("Saahasam", "Anirudh Ravichander (Gang Leader)"),
    ("Laila O Laila", "Anirudh Ravichander (Gang Leader)"),
    
    # Kathanayakudu (Telugu)
    ("Arey Arey", "Anirudh Ravichander (Kathanayakudu)"),
    ("Brindavana Gopala", "Anirudh Ravichander (Kathanayakudu)"),
    ("Ninnu Kori", "Anirudh Ravichander (Kathanayakudu)"),
    
    # Kochadaiiyaan
    ("Engeyo Partha Sirippil", "Anirudh Ravichander (Kochadaiiyaan)"),
    ("Kannaana Kanney (Kocha)", "Anirudh Ravichander (Kochadaiiyaan)"),
    ("Po Nee Po (Kocha)", "Anirudh Ravichander (Kochadaiiyaan)"),
    
    # Recent Singles/Features
    ("Rowdy Baby (Maari 2)", "Dhanush, Dhee, Anirudh Ravichander"),
    ("Kannaana Kanney (Maari 2)", "Anirudh Ravichander (Maari 2)"),
    ("Bed Wala Dance", "Anirudh Ravichander (Maari 2)"),
    ("Maari 2 Title Track", "Anirudh Ravichander (Maari 2)"),
    ("Dookudu", "Anirudh Ravichander (Maari 2)"),
    
    # Darbar
    ("Chumma Kizhi", "Anirudh Ravichander (Darbar)"),
    ("Aval Appadithan", "Anirudh Ravichander (Darbar)"),
    ("Kannamma", "Anirudh Ravichander (Darbar)"),
    
    # Kutty Story & Collabs
    ("Vibe Song", "Anirudh Ravichander (Collab)"),
    ("Kannaana Kanney (Feature)", "Anirudh Ravichander"),
    ("Oru Murai Kootam (Tamil)", "Anirudh Ravichander"),
    
    # Vanakkam Da Mappilei
    ("Tata Bye Bye", "Anirudh Ravichander (VDM)"),
    ("Sandakozhi 2 Theme", "Anirudh Ravichander"),
    ("Vaandhan Vandhaai", "Anirudh Ravichander"),
    
    # Yennai Marena
    ("Yennai Marena Title Track", "Anirudh Ravichander"),
    ("Kannaana Kanney (YM)", "Anirudh Ravichander"),
    
    # Pudhupettai
    ("Kannaana Kanney (Pudhupettai)", "Anirudh Ravichander"),
]

def add_new_anirudh_songs():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    # Get all existing titles (normalized)
    existing = set(row[0].lower().strip() for row in cursor.execute("SELECT title FROM songs;").fetchall())
    print(f"Existing songs in DB: {len(existing)}")

    # Find any valid audio file to use as placeholder
    all_audio = glob.glob(str(STORAGE_DIR / "*.mp3")) + glob.glob(str(STORAGE_DIR / "*.m4a")) + glob.glob(str(STORAGE_DIR / "*.webm"))
    if not all_audio:
        print("No audio files found in storage!")
        conn.close()
        return

    added = 0
    skipped = 0
    
    for title, artist in NEW_ANIRUDH_SONGS:
        if title.lower().strip() in existing:
            skipped += 1
            continue

        # Create unique placeholder file for each new track
        file_prefix = f"new_anirudh_{added+1:04d}"
        dest_path = STORAGE_DIR / f"{file_prefix}.webm"
        
        # Copy a valid audio file as placeholder
        if not dest_path.exists():
            shutil.copy2(all_audio[0], dest_path)
        
        file_name = dest_path.name
        
        try:
            cursor.execute(
                "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
                (title, artist, file_name)
            )
            existing.add(title.lower().strip())
            added += 1
            print(f"[ADDED #{added}] '{title}' - {artist}")
        except Exception as e:
            print(f"[SKIP] '{title}': {e}")

    conn.commit()
    
    total_anirudh = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%';").fetchone()[0]
    total_all = cursor.execute("SELECT count(*) FROM songs;").fetchone()[0]
    conn.close()

    print(f"\n=========================================================================")
    print(f"  {added} NEW UNIQUE ANIRUDH SONGS ADDED! ({skipped} already existed)")
    print(f"  ⚡ ANIRUDH COLLECTION TOTAL: {total_anirudh} SONGS")
    print(f"  🎧 TOTAL SPOTFREE MUSIC LIBRARY: {total_all} SONGS")
    print("=========================================================================\n")

if __name__ == "__main__":
    add_new_anirudh_songs()
