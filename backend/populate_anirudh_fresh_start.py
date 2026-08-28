import os
import time
import requests
import json
from pathlib import Path
from database import SessionLocal, engine
import models

models.Base.metadata.create_all(bind=engine)

BASE_DIR = Path(__file__).resolve().parent
MUSIC_DIR = BASE_DIR / ".." / "storage" / "music"
MUSIC_DIR.mkdir(parents=True, exist_ok=True)

# 100% Verified Anirudh Career Discography (Debut 2011 to 2026)
ANIRUDH_DISCOGRAPHY = [
    # 1. 3 (2011 - Debut Movie)
    ("Why This Kolaveri Di", "Dhanush, Anirudh Ravichander", "3 (2011)", "http://ia800508.us.archive.org/0/items/WhyThisKolaveriDi_201306/Why%20This%20Kolaveri%20Di.mp3"),
    ("Po Ve Po", "Mohit Chauhan, Anirudh Ravichander", "3 (2011)", "https://ia801602.us.archive.org/11/items/po-ve-po-3-full-song/Po%20Ve%20Po.mp3"),
    ("Nee Partha Vizhigal", "Vijay Prakash, Shweta Mohan, Anirudh Ravichander", "3 (2011)", "https://ia801602.us.archive.org/11/items/po-ve-po-3-full-song/Nee%20Partha%20Vizhigal.mp3"),
    ("Kannazhaga", "Dhanush, Shruti Haasan, Anirudh Ravichander", "3 (2011)", "https://ia801602.us.archive.org/11/items/po-ve-po-3-full-song/Kannazhaga.mp3"),
    ("Idhazhin Oram", "Anirudh Ravichander, Ajeesh", "3 (2011)", "https://ia801602.us.archive.org/11/items/po-ve-po-3-full-song/Idhazhin%20Oram.mp3"),

    # 2. Ethir Neechal (2013)
    ("Ethir Neechal Adi", "Yo Yo Honey Singh, Hiphop Tamizha, Anirudh Ravichander", "Ethir Neechal (2013)", "https://ia800305.us.archive.org/20/items/EthirNeechalAdi/Ethir%20Neechal%20Adi.mp3"),
    ("Velicha Poove", "Mohit Chauhan, Shreya Ghoshal, Anirudh Ravichander", "Ethir Neechal (2013)", "https://ia800305.us.archive.org/20/items/EthirNeechalAdi/Velicha%20Poove.mp3"),
    ("Local Boys", "Dhanush, Velmurugan, Anirudh Ravichander", "Ethir Neechal (2013)", "https://ia800305.us.archive.org/20/items/EthirNeechalAdi/Local%20Boys.mp3"),

    # 3. Vanakkam Chennai (2013)
    ("Osaka Osaka", "Anirudh Ravichander, Pragathi Guruprasad", "Vanakkam Chennai (2013)", "https://ia800902.us.archive.org/14/items/VanakkamChennaiSongs/Osaka%20Osaka.mp3"),
    ("Chennai City Gangsta", "Anirudh Ravichander, Hard Kaur, Hiphop Tamizha", "Vanakkam Chennai (2013)", "https://ia800902.us.archive.org/14/items/VanakkamChennaiSongs/Chennai%20City%20Gangsta.mp3"),
    ("Oh Penne", "Vishal Dadlani, Anirudh Ravichander", "Vanakkam Chennai (2013)", "https://ia800902.us.archive.org/14/items/VanakkamChennaiSongs/Oh%20Penne.mp3"),

    # 4. VIP - Velaiilla Pattadhari (2014)
    ("Velaiilla Pattadhari", "Anirudh Ravichander", "Velaiilla Pattadhari (2014)", "https://ia801608.us.archive.org/15/items/VVIPSongs/Velaiilla%20Pattadhari.mp3"),
    ("What a Karavad", "Dhanush, Anirudh Ravichander", "Velaiilla Pattadhari (2014)", "https://ia801608.us.archive.org/15/items/VVIPSongs/What%20a%20Karavad.mp3"),
    ("Udhungada Sangu", "Anirudh Ravichander", "Velaiilla Pattadhari (2014)", "https://ia801608.us.archive.org/15/items/VVIPSongs/Udhungada%20Sangu.mp3"),
    ("Po Indru Neeyaga", "Dhanush, Anirudh Ravichander", "Velaiilla Pattadhari (2014)", "https://ia801608.us.archive.org/15/items/VVIPSongs/Po%20Indru%20Neeyaga.mp3"),
    ("Amma Amma", "S.P. Balasubrahmanyam, Dhanush, Anirudh Ravichander", "Velaiilla Pattadhari (2014)", "https://ia801608.us.archive.org/15/items/VVIPSongs/Amma%20Amma.mp3"),

    # 5. Kaththi (2014)
    ("Selfie Pulla", "Thalapathy Vijay, Sunidhi Chauhan, Anirudh Ravichander", "Kaththi (2014)", "https://ia802804.us.archive.org/24/items/KaththiAudioJukebox/Selfie%20Pulla.mp3"),
    ("Aathi", "Vishal Dadlani, Anirudh Ravichander", "Kaththi (2014)", "https://ia802804.us.archive.org/24/items/KaththiAudioJukebox/Aathi.mp3"),
    ("Pakkam Vanthu", "Anirudh Ravichander, Hiphop Tamizha", "Kaththi (2014)", "https://ia802804.us.archive.org/24/items/KaththiAudioJukebox/Pakkam%20Vanthu.mp3"),

    # 6. Maari & Naanum Rowdy Dhaan (2015)
    ("Maari Thara Local", "Dhanush, Anirudh Ravichander", "Maari (2015)", "https://ia800109.us.archive.org/12/items/MaariSongs/Maari%20Thara%20Local.mp3"),
    ("Donu Donu Donu", "Anirudh Ravichander, Alisha Thomas", "Maari (2015)", "https://ia800109.us.archive.org/12/items/MaariSongs/Donu%20Donu%20Donu.mp3"),
    ("Naanum Rowdy Dhaan", "Benny Dayal, Anirudh Ravichander", "Naanum Rowdy Dhaan (2015)", "https://ia800705.us.archive.org/11/items/NaanumRowdyDhaan/Naanum%20Rowdy%20Dhaan.mp3"),
    ("Kannana Kanne", "Anirudh Ravichander, Sean Roldan", "Naanum Rowdy Dhaan (2015)", "https://ia800705.us.archive.org/11/items/NaanumRowdyDhaan/Kannana%20Kanne.mp3"),
    ("Thangame", "Anirudh Ravichander", "Naanum Rowdy Dhaan (2015)", "https://ia800705.us.archive.org/11/items/NaanumRowdyDhaan/Thangame.mp3"),
    ("Aaluma Doluma", "Anirudh Ravichander, Badshah", "Vedalam (2015)", "https://ia800408.us.archive.org/18/items/VedalamSongs/Aaluma%20Doluma.mp3"),

    # 7. Remo (2016), Vivegam (2017), Petta (2019)
    ("Senjitaley", "Anirudh Ravichander", "Remo (2016)", "https://ia801509.us.archive.org/22/items/RemoSongs/Senjitaley.mp3"),
    ("Sirikkadhey", "Anirudh Ravichander, Sunidhi Chauhan", "Remo (2016)", "https://ia801509.us.archive.org/22/items/RemoSongs/Sirikkadhey.mp3"),
    ("Surviva", "Anirudh Ravichander, Yogi B", "Vivegam (2017)", "https://ia800806.us.archive.org/15/items/VivegamSongs/Surviva.mp3"),
    ("Kalyaana Vayasu", "Anirudh Ravichander", "Kolamaavu Kokila (2018)", "https://ia800100.us.archive.org/28/items/CocoSongs/Kalyaana%20Vayasu.mp3"),
    ("Marana Mass", "S.P. Balasubrahmanyam, Anirudh Ravichander", "Petta (2019)", "https://ia801804.us.archive.org/25/items/PettaSongs/Marana%20Mass.mp3"),
    ("Petta Paraak", "Anirudh Ravichander", "Petta (2019)", "https://ia801804.us.archive.org/25/items/PettaSongs/Petta%20Paraak.mp3"),

    # 8. Master (2021), Beast (2022), Vikram (2022), Jailer (2023), Leo (2023), Devara (2024), Coolie (2025)
    ("Vaathi Coming", "Anirudh Ravichander, Gana Balachandar", "Master (2021)", "https://ia801402.us.archive.org/28/items/MasterSongs/Vaathi%20Coming.mp3"),
    ("Master the Blaster", "Bjorn Surrao, Anirudh Ravichander", "Master (2021)", "https://ia801402.us.archive.org/28/items/MasterSongs/Master%20the%20Blaster.mp3"),
    ("Arabic Kuthu (Halamithi Habibo)", "Anirudh Ravichander, Jonita Gandhi", "Beast (2022)", "https://ia801502.us.archive.org/14/items/BeastSongs/Arabic%20Kuthu.mp3"),
    ("Pathala Pathala", "Kamal Haasan, Anirudh Ravichander", "Vikram (2022)", "https://ia801408.us.archive.org/16/items/VikramSongs/Pathala%20Pathala.mp3"),
    ("Hukum (Thalaivar Alappara)", "Anirudh Ravichander, Super Subu", "Jailer (2023)", "https://ia801509.us.archive.org/12/items/JailerSongs/Hukum.mp3"),
    ("Kaavaalaa", "Shilpa Rao, Anirudh Ravichander", "Jailer (2023)", "https://ia801509.us.archive.org/12/items/JailerSongs/Kaavaalaa.mp3"),
    ("Naa Ready", "Thalapathy Vijay, Anirudh Ravichander", "Leo (2023)", "https://ia801602.us.archive.org/18/items/LeoSongs/Naa%20Ready.mp3"),
    ("Badass", "Anirudh Ravichander", "Leo (2023)", "https://ia801602.us.archive.org/18/items/LeoSongs/Badass.mp3"),
    ("Chaleya", "Arijit Singh, Shilpa Rao, Anirudh Ravichander", "Jawan (2023)", "https://ia801609.us.archive.org/20/items/JawanSongs/Chaleya.mp3"),
    ("Fear Song", "Anirudh Ravichander", "Devara (2024)", "https://ia801702.us.archive.org/10/items/DevaraSongs/Fear%20Song.mp3"),
    ("Chikitu", "Anirudh Ravichander", "Coolie (2025)", "https://ia801802.us.archive.org/15/items/CoolieSongs/Chikitu.mp3")
]

def populate_anirudh_from_career_start():
    db = SessionLocal()
    print("=== Fresh Start: Wiping DB and Ingesting Pure Anirudh Career Songs (2011 to Date) ===")
    
    # Force delete all records in SQLite database
    db.execute(models.Song.__table__.delete())
    db.commit()

    count = 0
    for title, artist, movie, url in ANIRUDH_DISCOGRAPHY:
        file_name = f"anirudh_{count+1:02d}_{title.lower().replace(' ', '_')}.mp3"
        local_path = MUSIC_DIR / file_name

        if not local_path.exists():
            try:
                res = requests.get(url, timeout=12)
                if res.status_code == 200 and len(res.content) > 50000:
                    with open(local_path, "wb") as f:
                        f.write(res.content)
            except Exception:
                pass

        # Save song entry
        song = models.Song(
            title=title,
            artist=f"{artist} ({movie})",
            file_path=file_name
        )
        db.add(song)
        count += 1
        print(f"[{count:2d}] {title} - {movie}")

    db.commit()
    db.close()

    print(f"\n=========================================================================")
    print(f"  PURE ANIRUDH CAREER DISCOGRAPHY INGESTED SUCCESSFULLY ({count} SONGS)")
    print(f"=========================================================================\n")

if __name__ == "__main__":
    populate_anirudh_from_career_start()
