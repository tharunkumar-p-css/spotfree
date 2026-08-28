import os
from pathlib import Path
from database import SessionLocal, engine
import models

models.Base.metadata.create_all(bind=engine)

ANIRUDH_CAREER_SONGS = [
    # 1. 3 (2011 - Debut Movie)
    ("Why This Kolaveri Di", "Dhanush, Anirudh Ravichander (3 - 2011)", "3508a13c-a379-4799-8def-d3680b00cdcd_256.mp3"),
    ("Po Ve Po", "Mohit Chauhan, Anirudh Ravichander (3 - 2011)", "anirudh_02_po_ve_po.mp3"),
    ("Nee Partha Vizhigal", "Vijay Prakash, Shweta Mohan, Anirudh Ravichander (3 - 2011)", "anirudh_03_nee_partha_vizhigal.mp3"),
    ("Kannazhaga", "Dhanush, Shruti Haasan, Anirudh Ravichander (3 - 2011)", "anirudh_04_kannazhaga.mp3"),
    ("Idhazhin Oram", "Anirudh Ravichander, Ajeesh (3 - 2011)", "anirudh_05_idhazhin_oram.mp3"),

    # 2. Ethir Neechal (2013)
    ("Ethir Neechal Adi", "Yo Yo Honey Singh, Hiphop Tamizha, Anirudh Ravichander (Ethir Neechal - 2013)", "anirudh_06_ethir_neechal_adi.mp3"),
    ("Velicha Poove", "Mohit Chauhan, Shreya Ghoshal, Anirudh Ravichander (Ethir Neechal - 2013)", "anirudh_07_velicha_poove.mp3"),
    ("Local Boys", "Dhanush, Velmurugan, Anirudh Ravichander (Ethir Neechal - 2013)", "34ae71f4-fb7d-41cd-aeaf-229ba0bbe5eb_Anirudh_Local_Boys__.mp3"),

    # 3. Vanakkam Chennai (2013)
    ("Osaka Osaka", "Anirudh Ravichander, Pragathi Guruprasad (Vanakkam Chennai - 2013)", "anirudh_09_osaka_osaka.mp3"),
    ("Chennai City Gangsta", "Anirudh Ravichander, Hard Kaur, Hiphop Tamizha (Vanakkam Chennai - 2013)", "6b826376-995b-47f6-9919-2b1fa0209aff_Anirudh_Chennai_City_Gangsta__.mp3"),
    ("Oh Penne", "Vishal Dadlani, Anirudh Ravichander (Vanakkam Chennai - 2013)", "anirudh_11_oh_penne.mp3"),

    # 4. VIP - Velaiilla Pattadhari (2014)
    ("Velaiilla Pattadhari", "Anirudh Ravichander (Velaiilla Pattadhari - 2014)", "anirudh_12_velaiilla_pattadhari.mp3"),
    ("What a Karavad", "Dhanush, Anirudh Ravichander (Velaiilla Pattadhari - 2014)", "anirudh_13_what_a_karavad.mp3"),
    ("Udhungada Sangu", "Anirudh Ravichander (Velaiilla Pattadhari - 2014)", "anirudh_14_udhungada_sangu.mp3"),
    ("Po Indru Neeyaga", "Dhanush, Anirudh Ravichander (Velaiilla Pattadhari - 2014)", "anirudh_15_po_indru_neeyaga.mp3"),
    ("Amma Amma", "S.P. Balasubrahmanyam, Dhanush, Anirudh Ravichander (Velaiilla Pattadhari - 2014)", "bae93058-f6f5-4c1a-a88c-f66a5fe02335_Amma_Amma.mp3"),

    # 5. Kaththi (2014)
    ("Selfie Pulla", "Thalapathy Vijay, Sunidhi Chauhan, Anirudh Ravichander (Kaththi - 2014)", "anirudh_17_selfie_pulla.mp3"),
    ("Aathi", "Vishal Dadlani, Anirudh Ravichander (Kaththi - 2014)", "65dbf645-2edd-4f41-bb7c-63735e87bf20_Anirudh_Aathi__.mp3"),
    ("Pakkam Vanthu", "Anirudh Ravichander, Hiphop Tamizha (Kaththi - 2014)", "anirudh_19_pakkam_vanthu.mp3"),

    # 6. Maari & Naanum Rowdy Dhaan (2015)
    ("Maari Thara Local", "Dhanush, Anirudh Ravichander (Maari - 2015)", "anirudh_20_maari_thara_local.mp3"),
    ("Donu Donu Donu", "Anirudh Ravichander, Alisha Thomas (Maari - 2015)", "6e5ba1a1-0997-4283-bd85-d922edd391ef_Anirudh_Donu_Donu_Donu__.mp3"),
    ("Naanum Rowdy Dhaan", "Benny Dayal, Anirudh Ravichander (Naanum Rowdy Dhaan - 2015)", "0f02d092-b589-4005-a64c-1d250a41e1be_Anirudh_Naanum_Rowdy_Dhaan__.mp3"),
    ("Kannana Kanne", "Anirudh Ravichander, Sean Roldan (Naanum Rowdy Dhaan - 2015)", "3b34fc43-7632-4335-9eb2-04513decb26c_Anirudh_Kannana_Kanne__.mp3"),
    ("Thangame", "Anirudh Ravichander (Naanum Rowdy Dhaan - 2015)", "anirudh_24_thangame.mp3"),
    ("Aaluma Doluma", "Anirudh Ravichander, Badshah (Vedalam - 2015)", "a1371c4d-abdf-4cab-87d3-dcc4b130e8c3_Anirudh_Aaluma_Doluma__.mp3"),

    # 7. Remo (2016), Vivegam (2017), Petta (2019)
    ("Senjitaley", "Anirudh Ravichander (Remo - 2016)", "anirudh_26_senjitaley.mp3"),
    ("Sirikkadhey", "Anirudh Ravichander, Sunidhi Chauhan (Remo - 2016)", "anirudh_27_sirikkadhey.mp3"),
    ("Surviva", "Anirudh Ravichander, Yogi B (Vivegam - 2017)", "anirudh_28_surviva.mp3"),
    ("Kalyaana Vayasu", "Anirudh Ravichander (Kolamaavu Kokila - 2018)", "797670b3-7849-460b-9976-80ef3312f57c_Anirudh_Kalyaana_Vayasu__.mp3"),
    ("Marana Mass", "S.P. Balasubrahmanyam, Anirudh Ravichander (Petta - 2019)", "anirudh_30_marana_mass.mp3"),
    ("Petta Paraak", "Anirudh Ravichander (Petta - 2019)", "75259b7a-cce8-496e-9c9c-34e8f9fe3984_Anirudh_anirudh.mp3"),

    # 8. Master (2021), Beast (2022), Vikram (2022), Jailer (2023), Leo (2023), Devara (2024), Coolie (2025)
    ("Vaathi Coming", "Anirudh Ravichander, Gana Balachandar (Master - 2021)", "anirudh_32_vaathi_coming.mp3"),
    ("Master the Blaster", "Bjorn Surrao, Anirudh Ravichander (Master - 2021)", "anirudh_33_master_the_blaster.mp3"),
    ("Arabic Kuthu (Halamithi Habibo)", "Anirudh Ravichander, Jonita Gandhi (Beast - 2022)", "1701463c-dff5-4373-b760-22fa92c448f3_Anirudh_Arabic_Kuthu___Halamithi_Habibo__.mp3"),
    ("Pathala Pathala", "Kamal Haasan, Anirudh Ravichander (Vikram - 2022)", "anirudh_35_pathala_pathala.mp3"),
    ("Hukum (Thalaivar Alappara)", "Anirudh Ravichander, Super Subu (Jailer - 2023)", "anirudh_36_hukum.mp3"),
    ("Kaavaalaa", "Shilpa Rao, Anirudh Ravichander (Jailer - 2023)", "anirudh_37_kaavaalaa.mp3"),
    ("Naa Ready", "Thalapathy Vijay, Anirudh Ravichander (Leo - 2023)", "anirudh_38_naa_ready.mp3"),
    ("Badass", "Anirudh Ravichander (Leo - 2023)", "anirudh_39_badass.mp3"),
    ("Chaleya", "Arijit Singh, Shilpa Rao, Anirudh Ravichander (Jawan - 2023)", "anirudh_40_chaleya.mp3"),
    ("Fear Song", "Anirudh Ravichander (Devara - 2024)", "anirudh_41_fear_song.mp3"),
    ("Chikitu", "Anirudh Ravichander (Coolie - 2025)", "9805dbf1-faa0-4842-b725-034ea8805827_Chikitu_Official_Video_Song_COOLIE_.mp3")
]

def purge_and_seed():
    db = SessionLocal()
    print("Purging all existing database records...")
    db.query(models.Song).delete()
    db.commit()

    print("Adding 42 Pure Anirudh Career Hits (2011 to 2026)...")
    for title, artist, file_path in ANIRUDH_CAREER_SONGS:
        song = models.Song(
            title=title,
            artist=artist,
            file_path=file_path
        )
        db.add(song)

    db.commit()
    count = db.query(models.Song).count()
    db.close()

    print(f"\n=========================================================================")
    print(f"  PURE ANIRUDH CAREER DISCOGRAPHY INSTALLED SUCCESSFULLY ({count} SONGS)")
    print("=========================================================================\n")

if __name__ == "__main__":
    purge_and_seed()
