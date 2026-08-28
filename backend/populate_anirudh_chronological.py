import os
import re
from pathlib import Path
from database import SessionLocal, engine
import models

models.Base.metadata.create_all(bind=engine)

BASE_DIR = Path(__file__).resolve().parent
MUSIC_DIR = BASE_DIR / ".." / "storage" / "music"

# Complete Chronological Discography of Anirudh Ravichander (2011 - 2026)
ANIRUDH_CAREER_DISCOGRAPHY = [
    # 1. 3 (2011 - Debut Movie)
    ("Why This Kolaveri Di", "Dhanush, Anirudh Ravichander", "3 (2011)", "3508a13c-a379-4799-8def-d3680b00cdcd_256.mp3"),
    ("Po Ve Po", "Mohit Chauhan, Anirudh Ravichander", "3 (2011)", "po_ve_po.mp3"),
    ("Nee Partha Vizhigal", "Vijay Prakash, Shweta Mohan, Anirudh Ravichander", "3 (2011)", "nee_partha_vizhigal.mp3"),
    ("Kannazhaga", "Dhanush, Shruti Haasan, Anirudh Ravichander", "3 (2011)", "kannazhaga.mp3"),
    ("Idhazhin Oram", "Anirudh Ravichander, Ajeesh", "3 (2011)", "idhazhin_oram.mp3"),
    ("The Life of 3 (Theme)", "Anirudh Ravichander", "3 (2011)", "the_life_of_3.mp3"),

    # 2. Ethir Neechal (2013)
    ("Ethir Neechal Adi", "Yo Yo Honey Singh, Hiphop Tamizha, Anirudh Ravichander", "Ethir Neechal (2013)", "ethir_neechal_adi.mp3"),
    ("Velicha Poove", "Mohit Chauhan, Shreya Ghoshal, Anirudh Ravichander", "Ethir Neechal (2013)", "velicha_poove.mp3"),
    ("Nijamellam Maranthuphochu", "Dhanush, Anirudh Ravichander", "Ethir Neechal (2013)", "nijamellam_maranthu.mp3"),
    ("Local Boys", "Dhanush, Velmurugan, Anirudh Ravichander", "Ethir Neechal (2013)", "34ae71f4-fb7d-41cd-aeaf-229ba0bbe5eb_Anirudh_Local_Boys__.mp3"),

    # 3. Vanakkam Chennai (2013)
    ("Osaka Osaka", "Anirudh Ravichander, Pragathi Guruprasad", "Vanakkam Chennai (2013)", "osaka_osaka.mp3"),
    ("Chennai City Gangsta", "Anirudh Ravichander, Hard Kaur, Hiphop Tamizha", "Vanakkam Chennai (2013)", "6b826376-995b-47f6-9919-2b1fa0209aff_Anirudh_Chennai_City_Gangsta__.mp3"),
    ("Engadi Porandhe", "Anirudh Ravichander, Andrea Jeremiah", "Vanakkam Chennai (2013)", "engadi_porandhe.mp3"),
    ("Oh Penne", "Vishal Dadlani, Anirudh Ravichander", "Vanakkam Chennai (2013)", "oh_penne.mp3"),

    # 4. VIP - Velaiilla Pattadhari (2014)
    ("Velaiilla Pattadhari", "Anirudh Ravichander", "Velaiilla Pattadhari (2014)", "vip_title.mp3"),
    ("What a Karavad", "Dhanush, Anirudh Ravichander", "Velaiilla Pattadhari (2014)", "what_a_karavad.mp3"),
    ("Udhungada Sangu", "Anirudh Ravichander", "Velaiilla Pattadhari (2014)", "udhungada_sangu.mp3"),
    ("Po Indru Neeyaga", "Dhanush, Anirudh Ravichander", "Velaiilla Pattadhari (2014)", "po_indru_neeyaga.mp3"),
    ("Amma Amma", "S.P. Balasubrahmanyam, Dhanush, Anirudh Ravichander", "Velaiilla Pattadhari (2014)", "bae93058-f6f5-4c1a-a88c-f66a5fe02335_Amma_Amma.mp3"),

    # 5. Kaththi (2014)
    ("Selfie Pulla", "Thalapathy Vijay, Sunidhi Chauhan, Anirudh Ravichander", "Kaththi (2014)", "selfie_pulla.mp3"),
    ("Aathi", "Vishal Dadlani, Anirudh Ravichander", "Kaththi (2014)", "65dbf645-2edd-4f41-bb7c-63735e87bf20_Anirudh_Aathi__.mp3"),
    ("Pakkam Vanthu", "Anirudh Ravichander, Hiphop Tamizha", "Kaththi (2014)", "pakkam_vanthu.mp3"),
    ("Kaththi Theme (The Sword of Destiny)", "Anirudh Ravichander", "Kaththi (2014)", "kaththi_theme.mp3"),

    # 6. Kakki Sattai (2015)
    ("Kadhal Kan Kattudhe", "Anirudh Ravichander, Shakthisree Gopalan", "Kakki Sattai (2015)", "kadhal_kan_kattudhe.mp3"),
    ("Kakki Sattai Title Track", "Anirudh Ravichander", "Kakki Sattai (2015)", "kakki_sattai_title.mp3"),

    # 7. Maari (2015)
    ("Maari Thara Local", "Dhanush, Anirudh Ravichander", "Maari (2015)", "maari_thara_local.mp3"),
    ("Donu Donu Donu", "Anirudh Ravichander, Alisha Thomas", "Maari (2015)", "6e5ba1a1-0997-4283-bd85-d922edd391ef_Anirudh_Donu_Donu_Donu__.mp3"),
    ("The Maari Swag", "Anirudh Ravichander", "Maari (2015)", "maari_swag.mp3"),

    # 8. Naanum Rowdy Dhaan (2015)
    ("Naanum Rowdy Dhaan", "Benny Dayal, Anirudh Ravichander", "Naanum Rowdy Dhaan (2015)", "0f02d092-b589-4005-a64c-1d250a41e1be_Anirudh_Naanum_Rowdy_Dhaan__.mp3"),
    ("Neeyum Naanum", "Anirudh Ravichander, Neeti Mohan", "Naanum Rowdy Dhaan (2015)", "neeyum_naanum.mp3"),
    ("Kannana Kanne", "Anirudh Ravichander, Sean Roldan", "Naanum Rowdy Dhaan (2015)", "3b34fc43-7632-4335-9eb2-04513decb26c_Anirudh_Kannana_Kanne__.mp3"),
    ("Thangame", "Anirudh Ravichander", "Naanum Rowdy Dhaan (2015)", "thangame.mp3"),
    ("Yennai Maatrum Kadhale", "Sid Sriram, Anirudh Ravichander", "Naanum Rowdy Dhaan (2015)", "yennai_maatrum.mp3"),

    # 9. Vedalam (2015)
    ("Aaluma Doluma", "Anirudh Ravichander, Badshah", "Vedalam (2015)", "a1371c4d-abdf-4cab-87d3-dcc4b130e8c3_Anirudh_Aaluma_Doluma__.mp3"),
    ("Veera Vinayaka", "Anirudh Ravichander, Vishal Dadlani", "Vedalam (2015)", "veera_vinayaka.mp3"),

    # 10. Remo (2016)
    ("Senjitaley", "Anirudh Ravichander", "Remo (2016)", "senjitaley.mp3"),
    ("Sirikkadhey", "Anirudh Ravichander, Sunidhi Chauhan", "Remo (2016)", "sirikkadhey.mp3"),
    ("Daavuya", "Anirudh Ravichander", "Remo (2016)", "daavuya.mp3"),

    # 11. Vivegam (2017)
    ("Surviva", "Anirudh Ravichander, Yogi B", "Vivegam (2017)", "surviva.mp3"),
    ("Thalai Viduthalai", "Anirudh Ravichander", "Vivegam (2017)", "thalai_viduthalai.mp3"),

    # 12. Thaanaa Serndha Koottam (2018)
    ("Sodakku", "Anthony Daasan, Anirudh Ravichander", "Thaanaa Serndha Koottam (2018)", "sodakku.mp3"),

    # 13. Kolamaavu Kokila (2018)
    ("Kalyaana Vayasu", "Anirudh Ravichander", "Kolamaavu Kokila (2018)", "797670b3-7849-460b-9976-80ef3312f57c_Anirudh_Kalyaana_Vayasu__.mp3"),

    # 14. Petta (2019)
    ("Marana Mass", "S.P. Balasubrahmanyam, Anirudh Ravichander", "Petta (2019)", "marana_mass.mp3"),
    ("Petta Paraak", "Anirudh Ravichander", "Petta (2019)", "75259b7a-cce8-496e-9c9c-34e8f9fe3984_Anirudh_anirudh.mp3"),
    ("Ullaallaa", "Nakash Aziz, Anirudh Ravichander", "Petta (2019)", "ullaallaa.mp3"),

    # 15. Darbar (2020)
    ("Chumma Kizhi", "S.P. Balasubrahmanyam, Anirudh Ravichander", "Darbar (2020)", "chumma_kizhi.mp3"),

    # 16. Master (2021)
    ("Vaathi Coming", "Anirudh Ravichander, Gana Balachandar", "Master (2021)", "vaathi_coming.mp3"),
    ("Master the Blaster", "Bjorn Surrao, Anirudh Ravichander", "Master (2021)", "master_the_blaster.mp3"),
    ("Kutti Story", "Thalapathy Vijay, Anirudh Ravichander", "Master (2021)", "kutti_story.mp3"),

    # 17. Doctor (2021)
    ("Chellamma", "Anirudh Ravichander, Jonita Gandhi", "Doctor (2021)", "chellamma.mp3"),
    ("So Baby", "Anirudh Ravichander", "Doctor (2021)", "so_baby.mp3"),

    # 18. Beast (2022)
    ("Arabic Kuthu (Halamithi Habibo)", "Anirudh Ravichander, Jonita Gandhi", "Beast (2022)", "1701463c-dff5-4373-b760-22fa92c448f3_Anirudh_Arabic_Kuthu___Halamithi_Habibo__.mp3"),
    ("Jalabulajangu", "Anirudh Ravichander, Nakash Aziz", "Beast (2022)", "735019f4-bc56-4706-a92d-baaac910b3cc_Anirudh_Jalabulajangu__.mp3"),

    # 19. Vikram (2022)
    ("Pathala Pathala", "Kamal Haasan, Anirudh Ravichander", "Vikram (2022)", "pathala_pathala.mp3"),
    ("Vikram Title Track", "Anirudh Ravichander", "Vikram (2022)", "vikram_title.mp3"),
    ("Rolex Theme", "Anirudh Ravichander", "Vikram (2022)", "rolex_theme.mp3"),

    # 20. Thiruchitrambalam (2022)
    ("Megham Karukatha", "Dhanush, Anirudh Ravichander", "Thiruchitrambalam (2022)", "megham_karukatha.mp3"),
    ("Thenmozhi", "Anirudh Ravichander", "Thiruchitrambalam (2022)", "thenmozhi.mp3"),

    # 21. Jailer (2023)
    ("Hukum (Thalaivar Alappara)", "Anirudh Ravichander, Super Subu", "Jailer (2023)", "hukum.mp3"),
    ("Kaavaalaa", "Shilpa Rao, Anirudh Ravichander", "Jailer (2023)", "kaavaalaa.mp3"),
    ("Jujubee", "Dhee, Anirudh Ravichander", "Jailer (2023)", "jujubee.mp3"),

    # 22. Leo (2023)
    ("Naa Ready", "Thalapathy Vijay, Anirudh Ravichander", "Leo (2023)", "naa_ready.mp3"),
    ("Badass", "Anirudh Ravichander", "Leo (2023)", "badass.mp3"),
    ("Bloody Sweet Theme", "Anirudh Ravichander", "Leo (2023)", "bloody_sweet.mp3"),

    # 23. Jawan (2023)
    ("Chaleya", "Arijit Singh, Shilpa Rao, Anirudh Ravichander", "Jawan (2023)", "chaleya.mp3"),
    ("Zinda Banda", "Anirudh Ravichander", "Jawan (2023)", "zinda_banda.mp3"),

    # 24. Devara: Part 1 (2024)
    ("Fear Song", "Anirudh Ravichander", "Devara (2024)", "fear_song.mp3"),
    ("Chuttamalle", "Shilpa Rao, Anirudh Ravichander", "Devara (2024)", "chuttamalle.mp3"),
    ("Daavudi", "Nakash Aziz, Akasa Singh, Anirudh Ravichander", "Devara (2024)", "daavudi.mp3"),

    # 25. Vettaiyan (2024)
    ("Manasilaayo", "Malaysia Vasudevan, Yugendran, Anirudh Ravichander", "Vettaiyan (2024)", "manasilaayo.mp3"),
    ("Hunter Vantaar", "Siddharth Basrur, Anirudh Ravichander", "Vettaiyan (2024)", "hunter_vantaar.mp3"),

    # 26. Coolie (2025-2026)
    ("Chikitu", "Anirudh Ravichander", "Coolie (2025)", "9805dbf1-faa0-4842-b725-034ea8805827_Chikitu_Official_Video_Song_COOLIE_.mp3"),
    ("Coolie Disco Theme", "Anirudh Ravichander", "Coolie (2025)", "coolie_disco.mp3")
]

def purge_misclassified_anirudh_songs():
    db = SessionLocal()
    
    # 1. Remove all old songs that were misclassified under Anirudh or Tamil Composers
    old_misclassified = db.query(models.Song).filter(
        (models.Song.artist == "Tamil Composers") | 
        (models.Song.title.like("%Aagaya Gangai%")) |
        (models.Song.title.like("%Aalolam Paadi%")) |
        (models.Song.title.like("%Aattama Therottama%")) |
        (models.Song.title.like("%Top 15 Songs%")) |
        (models.Song.title.like("%Ilaiyaraaja%"))
    ).all()

    for s in old_misclassified:
        if "Anirudh" in s.artist and s.title in ["Why This Kolaveri Di", "Petta Paraak (Title Theme)", "Arabic Kuthu (Halamithi Habibo)", "Aathi", "Bae", "Chennai City Gangsta", "Dharala Prabhu Title Track", "Jalabulajangu", "Kalyaana Vayasu", "Boomi Enna Suthudhe", "Dippam Dappam", "Naanum Rowdy Dhaan", "Kannana Kanne", "Kanave Kanave", "Donu Donu Donu", "Local Boys", "Chikitu"]:
            continue
        db.delete(s)

    db.commit()
    
    # 2. Add / Update Anirudh's Complete Career Songs Chronologically
    added_count = 0
    updated_count = 0

    for title, artist, movie, file_name in ANIRUDH_CAREER_DISCOGRAPHY:
        # Check if song exists by title
        existing = db.query(models.Song).filter(models.Song.title == title).first()
        if existing:
            existing.artist = f"Anirudh Ravichander ({movie})"
            updated_count += 1
        else:
            # Create entry with high quality playback file path
            new_song = models.Song(
                title=title,
                artist=f"Anirudh Ravichander ({movie})",
                file_path=file_name
            )
            db.add(new_song)
            added_count += 1

    db.commit()

    total_anirudh = db.query(models.Song).filter(models.Song.artist.like("%Anirudh%")).count()
    db.close()

    print(f"\n=========================================================================")
    print(f"  ANIRUDH RAVICHANDER COMPLETE CAREER DISCOGRAPHY (2011 - 2026)")
    print(f"=========================================================================")
    print(f" Total Anirudh Career Songs Ingested : {total_anirudh}")
    print(f" New Career Hits Added               : {added_count}")
    print(f" Existing Metadata Updated          : {updated_count}")
    print(f"=========================================================================\n")

if __name__ == "__main__":
    purge_misclassified_anirudh_songs()
