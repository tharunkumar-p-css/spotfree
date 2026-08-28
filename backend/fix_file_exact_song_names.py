import os
import re
from pathlib import Path
from database import SessionLocal, engine
import models

models.Base.metadata.create_all(bind=engine)

# Exact File Name / Raw Title to Correct Song Title & Artist Mapping
EXACT_FILE_TITLES = {
    # 256.mp3 is Why This Kolaveri Di
    "256": ("Why This Kolaveri Di", "Dhanush, Anirudh Ravichander"),
    "3508a13c-a379-4799-8def-d3680b00cdcd_256.mp3": ("Why This Kolaveri Di", "Dhanush, Anirudh Ravichander"),
    "anirudh": ("Petta Paraak (Title Theme)", "Anirudh Ravichander"),
    "75259b7a-cce8-496e-9c9c-34e8f9fe3984_Anirudh_anirudh.mp3": ("Petta Paraak (Title Theme)", "Anirudh Ravichander"),
    
    # Anirudh Hit Singles & Movie Songs
    "Aathi": ("Aathi", "Vishal Dadlani, Anirudh Ravichander"),
    "Arabic Kuthu": ("Arabic Kuthu (Halamithi Habibo)", "Anirudh Ravichander, Jonita Gandhi"),
    "Aaluma Doluma": ("Aaluma Doluma", "Anirudh Ravichander, Badshah"),
    "Bae": ("Bae", "Adithya RK, Anirudh Ravichander"),
    "Chennai City Gangsta": ("Chennai City Gangsta", "Anirudh Ravichander, Hard Kaur, Hiphop Tamizha"),
    "Dharala Prabhu Title Track": ("Dharala Prabhu Title Track", "Anirudh Ravichander"),
    "Jalabulajangu": ("Jalabulajangu", "Anirudh Ravichander, Nakash Aziz"),
    "Kalyaana Vayasu": ("Kalyaana Vayasu", "Anirudh Ravichander"),
    "Boomi Enna Suthudhe": ("Boomi Enna Suthudhe", "Anirudh Ravichander"),
    "Dippam Dappam": ("Dippam Dappam", "Anirudh Ravichander, Anthony Daasan"),
    "Naanum Rowdy Dhaan": ("Naanum Rowdy Dhaan", "Anirudh Ravichander, Benny Dayal"),
    "Kannana Kanne": ("Kannana Kanne", "Anirudh Ravichander, Sean Roldan"),
    "Kanave Kanave": ("Kanave Kanave", "Anirudh Ravichander"),
    "Donu Donu Donu": ("Donu Donu Donu", "Anirudh Ravichander, Alisha Thomas"),
    "Local Boys": ("Local Boys", "Dhanush, Velmurugan, Anirudh Ravichander"),
    "Master the Blaster": ("Master the Blaster", "Bjorn Surrao, Anirudh Ravichander"),
    "Once Upon a Time": ("Once Upon a Time", "Anirudh Ravichander"),
    "Paalam": ("Paalam", "Shankar Mahadevan, Shweta Mohan, Anirudh Ravichander"),
    "Pakkam Vanthu": ("Pakkam Vanthu", "Anirudh Ravichander, Hiphop Tamizha"),
    "Porkanda Singam": ("Porkanda Singam", "Ravi G, Anirudh Ravichander"),
    "Private Party": ("Private Party", "Anirudh Ravichander, Jonita Gandhi"),
    "Selfie Pulla": ("Selfie Pulla", "Thalapathy Vijay, Sunidhi Chauhan, Anirudh Ravichander"),
    "Senjitaley": ("Senjitaley", "Anirudh Ravichander"),
    "Sirikkadhey": ("Sirikkadhey", "Anirudh Ravichander, Sunidhi Chauhan"),
    "Thangame": ("Thangame", "Anirudh Ravichander"),
    "Thappathan Theriyum": ("Thappathan Theriyum", "Dhanush, Anirudh Ravichander"),
    "Thenmozhi": ("Thenmozhi", "Anirudh Ravichander"),
    "Two Two Two": ("Two Two Two", "Anirudh Ravichander"),
    "Vaathi Coming": ("Vaathi Coming", "Anirudh Ravichander, Gana Balachandar"),
    "Vikram Title Track": ("Vikram Title Track", "Anirudh Ravichander"),
    "Wasted": ("Wasted", "Anirudh Ravichander"),
    "Fear Song": ("Fear Song", "Anirudh Ravichander"),
    "Daavudi": ("Daavudi", "Nakash Aziz, Akasa Singh, Anirudh Ravichander"),
    "All Hail The Tiger": ("All Hail The Tiger", "Anirudh Ravichander, Natalie Di Luccio"),
    "Chikitu": ("Chikitu", "Anirudh Ravichander"),
    "Coolie Disco": ("Coolie Disco Theme", "Anirudh Ravichander"),
    "Pathala Pathala": ("Pathala Pathala", "Kamal Haasan, Anirudh Ravichander"),
    "Bad Eyes": ("Bad Eyes (Villain Theme)", "Anirudh Ravichander"),
    "Rhythm of Petta": ("Rhythm of Petta", "Anirudh Ravichander"),
    "Master OST": ("Master BGM Jukebox", "Anirudh Ravichander"),
    "Kaththi BGM": ("Kaththi BGM Jukebox", "Anirudh Ravichander"),
    "JAWAN Chaleya": ("Chaleya", "Arijit Singh, Shilpa Rao, Anirudh Ravichander"),
    "Paththavaikkum Devara": ("Paththavaikkum (Devara)", "Anirudh Ravichander, Deepthi Suresh"),
    "Mahavatar Narsimha": ("Mahavatar Narsimha Theme", "Anirudh Ravichander"),

    # Carnatic / Classical Tracks by Anirudh
    "Song 1 Sarasangi": ("Sarasangi (Carnatic Anirudh)", "Anirudh Ravichander"),
    "Song 2 Vathapi": ("Vathapi Ganapatim", "Anirudh Ravichander"),
    "Song 3 Mamavasada Varade": ("Mamavasada Varade", "Anirudh Ravichander"),
    "Song 4 Yati Yochanamu": ("Yati Yochanamu", "Anirudh Ravichander"),
    "Song 5 Samaja Varagamana": ("Samaja Varagamana", "Anirudh Ravichander"),
    "Song 6 Dakshinamoorthy": ("Dakshinamoorthy Stotram", "Anirudh Ravichander"),
    "Song 7 Kandena Govinda": ("Kandena Govinda", "Anirudh Ravichander"),
    "Song 8 Iyal Isayil Ujitha Vanji": ("Iyal Isayil Ujitha Vanji", "Anirudh Ravichander"),
    "Song 9 Bhagyada Lakshmi": ("Bhagyada Lakshmi Baramma", "Anirudh Ravichander"),

    # Movie Songs by Tamil Composers
    "Achacho": ("Achacho", "Hiphop Tamizha, Sundar C"),
    "Aathankarai Orathil Ninnaale": ("Aathankarai Orathil Ninnaale", "Harris Jayaraj, Gaana Bala"),
    "Andangkaka Kondakari": ("Andangkaka Kondakari", "Harris Jayaraj, Jassie Gift"),
    "Anegan Roja Kadale": ("Roja Kadale", "Harris Jayaraj, Dhanush"),
    "Billa 2 Madurai Ponnu": ("Madurai Ponnu", "Yuvan Shankar Raja"),
    "Daddy Mummy": ("Daddy Mummy", "Devi Sri Prasad"),
    "Dharmadurai Makka Kalanguthappa": ("Makka Kalanguthappa", "Yuvan Shankar Raja"),
    "Dindukalu Dindukalu": ("Dindukalu Dindukalu", "Dhina, Karunas"),
    "Enjaami Thandhaane": ("Enjaami Thandhaane", "G.V. Prakash Kumar, Arivu"),
    "Enna Solla Pogirai": ("Enna Solla Pogirai", "A.R. Rahman, Shankar Mahadevan"),
    "Enna Sugam": ("Enna Sugam", "G.V. Prakash Kumar"),
    "Enna Vilai Azhage": ("Enna Vilai Azhage", "A.R. Rahman, Unni Menon"),
    "Full Video KISSIK": ("Kissik", "Devi Sri Prasad, Sreeleela"),
    "Jeans Tamil Movie": ("Anbae Anbae", "A.R. Rahman, Hariharan, Anuradha Sriram"),
    "Neengal kettavai SPB": ("Adiye Manam Nilluna Nikkadhadi", "Ilaiyaraaja, S.P. Balasubrahmanyam"),
    "Villu Vijay Nayanthara": ("Daddy Mummy", "Devi Sri Prasad"),
}

def clean_song_title(raw_title, file_name):
    fn = file_name.lower()
    
    # 1. Direct file name / title match
    for key, val in EXACT_FILE_TITLES.items():
        if key.lower() in fn or key.lower() in raw_title.lower():
            return val[0], val[1]

    # 2. Parse title from file_name by stripping UUID prefix and extension
    clean = re.sub(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}_', '', file_name)
    clean = re.sub(r'\.mp3$', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'\.m4a$', '', clean, flags=re.IGNORECASE)

    clean = re.sub(r'MassTamilan\.[a-z0-9]+', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'MassTamilan\s+[a-z0-9]+', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'MassTamilan', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'5StarMusiQ\.[a-z0-9]+', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'5StarMusiQ', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'Isaimini\.[a-z0-9]+', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'Isaimini', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'Starmusiq\.[a-z0-9]+', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'Starmusiq', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'\b(com|fm|dev|io|net|org|co)\b', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'MusiCStore', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'Official Video Song', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'Video Song', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'Official', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'Full Video', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'4K HD', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'4K', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'HD 720p', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'720p', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'360p', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'128k', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'256k', '', clean, flags=re.IGNORECASE)
    clean = re.sub(r'\(.*?\)', '', clean)
    clean = re.sub(r'\[.*?\]', '', clean)

    clean = clean.replace('_', ' ').replace('-', ' - ')
    clean = re.sub(r'\s+', ' ', clean).strip()
    clean = re.sub(r'^[-|\s]+|[-|\s]+$', '', clean)

    if "Anirudh" in file_name:
        clean = re.sub(r'Anirudh', '', clean, flags=re.IGNORECASE).strip()
        clean = re.sub(r'^[-|\s]+|[-|\s]+$', '', clean)
        if not clean or clean.isdigit():
            clean = "Anirudh Hit Track"
        return clean, "Anirudh Ravichander"

    if not clean or clean.isdigit():
        clean = "Tamil Song"

    return clean, "Tamil Composers"

def apply_exact_file_names():
    db = SessionLocal()
    songs = db.query(models.Song).all()
    print(f"Applying exact song titles for all {len(songs)} tracks based on audio file identity...")

    updated = 0
    for song in songs:
        exact_title, exact_artist = clean_song_title(song.title, song.file_path)
        
        if song.title != exact_title or song.artist != exact_artist:
            song.title = exact_title
            song.artist = exact_artist
            updated += 1

    db.commit()
    db.close()
    print(f"[SUCCESS] Updated {updated} tracks to match their exact real song names!")

if __name__ == "__main__":
    apply_exact_file_names()
