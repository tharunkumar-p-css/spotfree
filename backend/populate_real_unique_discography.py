import os
import sqlite3
import uuid
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
import yt_dlp

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"
STORAGE_DIR = BASE_DIR / ".." / "storage" / "music"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# 1. Pure Authentic Anirudh Career Songs
ANIRUDH_REAL_TRACKS = [
    ("Why This Kolaveri Di", "Dhanush, Anirudh Ravichander (3 - 2011)", "Why This Kolaveri Di Official Audio Song 3 Dhanush Anirudh"),
    ("Po Ve Po", "Mohit Chauhan, Anirudh Ravichander (3 - 2011)", "Po Ve Po Official Audio Song 3 Dhanush Anirudh"),
    ("Nee Partha Vizhigal", "Vijay Prakash, Shweta Mohan, Anirudh (3 - 2011)", "Nee Partha Vizhigal Official Audio Song 3 Dhanush Anirudh"),
    ("Kannazhaga", "Dhanush, Shruti Haasan, Anirudh (3 - 2011)", "Kannazhaga Official Audio Song 3 Dhanush Anirudh"),
    ("Idhazhin Oram", "Anirudh Ravichander, Ajeesh (3 - 2011)", "Idhazhin Oram Official Audio Song 3 Dhanush Anirudh"),
    ("Ethir Neechal Adi", "Yo Yo Honey Singh, Hiphop Tamizha, Anirudh (2013)", "Ethir Neechal Adi Audio Song Anirudh"),
    ("Velicha Poove", "Mohit Chauhan, Shreya Ghoshal, Anirudh (2013)", "Velicha Poove Audio Song Ethir Neechal Anirudh"),
    ("Local Boys", "Dhanush, Velmurugan, Anirudh (Ethir Neechal)", "Local Boys Ethir Neechal Dhanush Anirudh"),
    ("Osaka Osaka", "Anirudh Ravichander, Pragathi (Vanakkam Chennai)", "Osaka Osaka Vanakkam Chennai Anirudh"),
    ("Chennai City Gangsta", "Anirudh, Hard Kaur, Hiphop Tamizha (2013)", "Chennai City Gangsta Vanakkam Chennai Anirudh"),
    ("Oh Penne", "Vishal Dadlani, Anirudh Ravichander (2013)", "Oh Penne Vanakkam Chennai Anirudh"),
    ("Velaiilla Pattadhari", "Anirudh Ravichander (VIP - 2014)", "Velaiilla Pattadhari Title Song Dhanush Anirudh"),
    ("What a Karavad", "Dhanush, Anirudh Ravichander (VIP - 2014)", "What a Karavad VIP Dhanush Anirudh"),
    ("Udhungada Sangu", "Anirudh Ravichander (VIP - 2014)", "Udhungada Sangu VIP Dhanush Anirudh"),
    ("Po Indru Neeyaga", "Dhanush, Anirudh Ravichander (VIP - 2014)", "Po Indru Neeyaga VIP Dhanush Anirudh"),
    ("Amma Amma", "S.P. Balasubrahmanyam, Dhanush, Anirudh (2014)", "Amma Amma VIP Dhanush Anirudh SPB"),
    ("Selfie Pulla", "Thalapathy Vijay, Sunidhi Chauhan, Anirudh (2014)", "Selfie Pulla Kaththi Vijay Anirudh"),
    ("Aathi", "Vishal Dadlani, Anirudh Ravichander (Kaththi - 2014)", "Aathi Kaththi Vijay Anirudh"),
    ("Pakkam Vanthu", "Anirudh Ravichander, Hiphop Tamizha (2014)", "Pakkam Vanthu Kaththi Anirudh"),
    ("Maari Thara Local", "Dhanush, Anirudh Ravichander (Maari - 2015)", "Maari Thara Local Dhanush Anirudh"),
    ("Donu Donu Donu", "Anirudh Ravichander, Alisha Thomas (Maari - 2015)", "Donu Donu Donu Maari Dhanush Anirudh"),
    ("Naanum Rowdy Dhaan", "Benny Dayal, Anirudh Ravichander (2015)", "Naanum Rowdy Dhaan Title Track Anirudh"),
    ("Kannana Kanne", "Anirudh Ravichander, Sean Roldan (2015)", "Kannana Kanne Naanum Rowdy Dhaan Anirudh"),
    ("Thangame", "Anirudh Ravichander (Naanum Rowdy Dhaan - 2015)", "Thangame Naanum Rowdy Dhaan Anirudh"),
    ("Aaluma Doluma", "Anirudh Ravichander, Badshah (Vedalam - 2015)", "Aaluma Doluma Vedalam Ajith Anirudh"),
    ("Senjitaley", "Anirudh Ravichander (Remo - 2016)", "Senjitaley Remo Sivakarthikeyan Anirudh"),
    ("Sirikkadhey", "Anirudh Ravichander, Sunidhi Chauhan (Remo - 2016)", "Sirikkadhey Remo Sivakarthikeyan Anirudh"),
    ("Surviva", "Anirudh Ravichander, Yogi B (Vivegam - 2017)", "Surviva Vivegam Ajith Kumar Anirudh"),
    ("Kalyaana Vayasu", "Anirudh Ravichander (Kolamaavu Kokila - 2018)", "Kalyaana Vayasu Kolamaavu Kokila Anirudh"),
    ("Marana Mass", "S.P. Balasubrahmanyam, Anirudh (Petta - 2019)", "Marana Mass Petta Rajinikanth Anirudh"),
    ("Petta Paraak", "Anirudh Ravichander (Petta - 2019)", "Petta Paraak Petta Rajinikanth Anirudh"),
    ("Vaathi Coming", "Anirudh Ravichander, Gana Balachandar (Master)", "Vaathi Coming Master Vijay Anirudh"),
    ("Master the Blaster", "Bjorn Surrao, Anirudh Ravichander (Master)", "Master the Blaster Vijay Anirudh"),
    ("Arabic Kuthu (Halamithi Habibo)", "Anirudh, Jonita Gandhi (Beast - 2022)", "Arabic Kuthu Halamithi Habibo Beast Vijay Anirudh"),
    ("Pathala Pathala", "Kamal Haasan, Anirudh Ravichander (Vikram)", "Pathala Pathala Vikram Kamal Haasan Anirudh"),
    ("Hukum (Thalaivar Alappara)", "Anirudh Ravichander, Super Subu (Jailer)", "Hukum Thalaivar Alappara Jailer Rajinikanth Anirudh"),
    ("Kaavaalaa", "Shilpa Rao, Anirudh Ravichander (Jailer - 2023)", "Kaavaalaa Jailer Rajinikanth Tamannaah Anirudh"),
    ("Naa Ready", "Thalapathy Vijay, Anirudh Ravichander (Leo)", "Naa Ready Leo Thalapathy Vijay Anirudh"),
    ("Badass", "Anirudh Ravichander (Leo - 2023)", "Badass Leo Vijay Anirudh"),
    ("Chaleya", "Arijit Singh, Shilpa Rao, Anirudh (Jawan - 2023)", "Chaleya Jawan Shah Rukh Khan Anirudh"),
    ("Fear Song", "Anirudh Ravichander (Devara - 2024)", "Fear Song Devara NTR Anirudh"),
    ("Chikitu", "Anirudh Ravichander (Coolie - 2025)", "Chikitu Coolie Rajinikanth Anirudh")
]

# 2. Pure Authentic Ilaiyaraaja Classic Hits
ILAIYARAAJA_REAL_TRACKS = [
    ("Thendral Vanthu Theandum Pothu", "Ilaiyaraaja, S. Janaki (Avatharam)", "Thendral Vanthu Theandum Pothu Avatharam Ilaiyaraaja Janaki"),
    ("Raja Raja Chozhan Naan", "Ilaiyaraaja, K.J. Yesudas (Agni Natchathiram)", "Raja Raja Chozhan Naan Agni Natchathiram Yesudas Ilaiyaraaja"),
    ("Kanne Kalaimaane", "Ilaiyaraaja, K.J. Yesudas (Moondram Pirai)", "Kanne Kalaimaane Moondram Pirai Kamal Haasan Yesudas Ilaiyaraaja"),
    ("Sundari Kannal Oru Sethi", "Ilaiyaraaja, S.P. Balasubrahmanyam, S. Janaki (Thalapathi)", "Sundari Kannal Oru Sethi Thalapathi Rajinikanth SPB Janaki Ilaiyaraaja"),
    ("Valaiyosai Kala Kala", "Ilaiyaraaja, S.P. Balasubrahmanyam, Lata Mangeshkar (Sathya)", "Valaiyosai Kala Kala Sathya Kamal Haasan SPB Lata Ilaiyaraaja"),
    ("Janani Janani", "Ilaiyaraaja (Thaai Mookaambikai)", "Janani Janani Thaai Mookaambikai Ilaiyaraaja original song"),
    ("Mandram Vantha Thendralukku", "Ilaiyaraaja, S.P. Balasubrahmanyam (Mouna Raagam)", "Mandram Vantha Thendralukku Mouna Raagam Mohan SPB Ilaiyaraaja"),
    ("Poove Sempoove", "Ilaiyaraaja, K.J. Yesudas (Solla Thudikuthu Manasu)", "Poove Sempoove Solla Thudikuthu Manasu Yesudas Ilaiyaraaja"),
    ("Sundari Neeyum Sundaran Njanum", "Ilaiyaraaja, Kamal Haasan, S. Janaki (Michael Madana Kama Rajan)", "Sundari Neeyum Sundaran Njanum Michael Madana Kama Rajan Kamal Janaki Ilaiyaraaja"),
    ("Noru Naal Povu", "Ilaiyaraaja, S.P. Balasubrahmanyam (Virumaandi)", "Unna Vida Virumaandi Kamal Haasan Shreya Ghoshal Ilaiyaraaja"),
    ("Shenbagame Shenbagame", "Ilaiyaraaja, Asha Bhosle (Enga Ooru Pattukaran)", "Shenbagame Shenbagame Enga Ooru Pattukaran Asha Bhosle Ilaiyaraaja"),
    ("Oru Maina Maina", "Ilaiyaraaja, S.P. Balasubrahmanyam (Uzhaippali)", "Oru Maina Maina Uzhaippali Rajinikanth SPB Ilaiyaraaja"),
    ("Madai Thiranthu", "Ilaiyaraaja, S.P. Balasubrahmanyam (Nizhalgal)", "Madai Thiranthu Nizhalgal SPB Ilaiyaraaja"),
    ("Ilaya Nila Pozhigirathu", "Ilaiyaraaja, S.P. Balasubrahmanyam (Payanangal Mudivathillai)", "Ilaya Nila Pozhigirathu Payanangal Mudivathillai SPB Ilaiyaraaja"),
    ("En Iniya Pon Nilave", "Ilaiyaraaja, K.J. Yesudas (Moodu Pani)", "En Iniya Pon Nilave Moodu Pani Yesudas Ilaiyaraaja"),
    ("Guruvayurappa Guruvayurappa", "Ilaiyaraaja, S.P. Balasubrahmanyam, K.S. Chithra (Pudhu Pudhu Arthangal)", "Guruvayurappa Pudhu Pudhu Arthangal SPB Chithra Ilaiyaraaja"),
    ("Kalyana Maalai", "Ilaiyaraaja, S.P. Balasubrahmanyam (Pudhu Pudhu Arthangal)", "Kalyana Maalai Pudhu Pudhu Arthangal SPB Ilaiyaraaja"),
    ("Sangeetha Megam", "Ilaiyaraaja, S.P. Balasubrahmanyam (Sindhu Bhairavi)", "Sangeetha Megam Sindhu Bhairavi SPB Ilaiyaraaja"),
    ("Rakkamma Kaiya Thattu", "Ilaiyaraaja, S.P. Balasubrahmanyam, Swarnalatha (Thalapathi)", "Rakkamma Kaiya Thattu Thalapathi Rajinikanth SPB Ilaiyaraaja"),
    ("Poonkaatru Thirumbuma", "Ilaiyaraaja, S.P. Balasubrahmanyam, S. Janaki (Muthal Mariyathai)", "Poonkaatru Thirumbuma Muthal Mariyathai Sivaji SPB Janaki Ilaiyaraaja"),
    ("Andhi Mazhai Pozhigirathu", "Ilaiyaraaja, S.P. Balasubrahmanyam, S. Janaki (Raaja Paarvai)", "Andhi Mazhai Pozhigirathu Raaja Paarvai Kamal SPB Janaki Ilaiyaraaja"),
    ("Poongatru Un Per Solla", "Ilaiyaraaja, K.J. Yesudas (Vetri Vizha)", "Poongatru Un Per Solla Vetri Vizha Kamal Yesudas Ilaiyaraaja"),
    ("Kanmani Anbodu Kadhalan", "Ilaiyaraaja, Kamal Haasan, S. Janaki (Gunaa)", "Kanmani Anbodu Kadhalan Gunaa Kamal Haasan Janaki Ilaiyaraaja"),
    ("Aasaiya Kaathula", "Ilaiyaraaja, S.P. Balasubrahmanyam (Johnny)", "Aasaiya Kaathula Johnny Rajinikanth SPB Ilaiyaraaja"),
    ("Kaatril Enthan Geetham", "Ilaiyaraaja, S. Janaki (Johnny)", "Kaatril Enthan Geetham Johnny S Janaki Ilaiyaraaja"),
    ("Ninnukori Varanam", "Ilaiyaraaja, K.S. Chithra (Agni Natchathiram)", "Ninnukori Varanam Agni Natchathiram Chithra Ilaiyaraaja"),
    ("Vaa Vaa Anbe Anbe", "Ilaiyaraaja, K.J. Yesudas, K.S. Chithra (Agni Natchathiram)", "Vaa Vaa Anbe Anbe Agni Natchathiram Yesudas Chithra Ilaiyaraaja"),
    ("Oho Megam Vandhatho", "Ilaiyaraaja, S. Janaki (Mouna Raagam)", "Oho Megam Vandhatho Mouna Raagam Revathi Janaki Ilaiyaraaja"),
    ("Nilaave Vaa Sellathey", "Ilaiyaraaja, S.P. Balasubrahmanyam (Mouna Raagam)", "Nilaave Vaa Sellathey Mouna Raagam Mohan SPB Ilaiyaraaja"),
    ("Chinna Kannan Azhaikiran", "Ilaiyaraaja, Balamuralikrishna (Kavikkuyil)", "Chinna Kannan Azhaikiran Kavikkuyil Balamuralikrishna Ilaiyaraaja"),
    ("Pani Vizhum Malar Vanam", "Ilaiyaraaja, S.P. Balasubrahmanyam (Nenjathai Killadhe)", "Pani Vizhum Malar Vanam Nenjathai Killadhe SPB Ilaiyaraaja"),
    ("Amma Endru Azhaikatha", "Ilaiyaraaja, K.J. Yesudas (Mannan)", "Amma Endru Azhaikatha Mannan Rajinikanth Yesudas Ilaiyaraaja"),
    ("Adikuthu Kuliru", "Ilaiyaraaja, Rajinikanth, Swarnalatha (Mannan)", "Adikuthu Kuliru Mannan Rajinikanth Swarnalatha Ilaiyaraaja"),
    ("Rajathi Raja Unna", "Ilaiyaraaja, Swarnalatha (Mannan)", "Rajathi Raja Unna Mannan Rajinikanth Swarnalatha Ilaiyaraaja"),
    ("Marugo Marugo", "Ilaiyaraaja, S.P. Balasubrahmanyam, S. Janaki (Sathi Leelavathi)", "Marugo Marugo Sathi Leelavathi Kamal SPB Janaki Ilaiyaraaja"),
    ("Namma Ooru Singari", "Ilaiyaraaja, S.P. Balasubrahmanyam (Ninaithale Inikkum)", "Namma Ooru Singari Ninaithale Inikkum Rajinikanth SPB Ilaiyaraaja"),
    ("Kattukuyilu Manasukkulle", "Ilaiyaraaja, S.P. Balasubrahmanyam, K.J. Yesudas (Thalapathi)", "Kattukuyilu Manasukkulle Thalapathi Rajinikanth Mammootty SPB Yesudas Ilaiyaraaja"),
    ("Yamunai Aatrile", "Ilaiyaraaja, Mitali Banerjee Bhawmik (Thalapathi)", "Yamunai Aatrile Thalapathi Rajinikanth Shobana Ilaiyaraaja"),
    ("Thenpandi Cheemaiyile", "Ilaiyaraaja, Kamal Haasan (Nayakan)", "Thenpandi Cheemaiyile Nayakan Kamal Haasan Ilaiyaraaja"),
    ("Nee Oru Kaadhal Sangeetham", "Ilaiyaraaja, S.P. Balasubrahmanyam, K.S. Chithra (Nayakan)", "Nee Oru Kaadhal Sangeetham Nayakan Kamal SPB Chithra Ilaiyaraaja")
]

def download_track_audio(title, artist, search_query):
    file_id = f"{uuid.uuid4()}_{title.lower().replace(' ', '_').replace('(', '').replace(')', '')}.mp3"
    target_path = STORAGE_DIR / file_id

    ydl_opts = {
        'format': 'bestaudio/best',
        'noplaylist': True,
        'quiet': True,
        'no_warnings': True,
        'outtmpl': str(STORAGE_DIR / f"temp_{file_id}.%(ext)s"),
        'postprocessors': [{
            'key': 'FFmpegExtractAudio',
            'preferredcodec': 'mp3',
            'preferredquality': '192',
        }],
    }

    print(f"Downloading REAL VOCAL track for '{title}'...")
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([f"ytsearch1:{search_query}"])
        
        temp_mp3 = STORAGE_DIR / f"temp_{file_id}.mp3"
        if temp_mp3.exists():
            temp_mp3.rename(target_path)
            print(f"[OK REAL VOCAL] Successfully downloaded '{title}' ({os.path.getsize(target_path)} bytes)")
            return (title, artist, file_id, True)
    except Exception as e:
        print(f"[WARN] Standard ffmpeg extract failed for '{title}': {e}. Retrying direct audio download...")

    ydl_opts_direct = {
        'format': 'm4a/bestaudio/best',
        'noplaylist': True,
        'quiet': True,
        'outtmpl': str(target_path),
    }

    try:
        with yt_dlp.YoutubeDL(ydl_opts_direct) as ydl:
            ydl.download([f"ytsearch1:{search_query}"])
        if target_path.exists():
            print(f"[OK DIRECT] Downloaded '{title}' ({os.path.getsize(target_path)} bytes)")
            return (title, artist, file_id, True)
    except Exception as ex:
        print(f"[FAIL] Could not download audio for '{title}': {ex}")

    return (title, artist, None, False)

def rebuild_entire_real_discography():
    print("Purging SQLite database and removing old BGM files...")
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("DELETE FROM songs;")
    conn.commit()

    # Clear old storage files
    for f in STORAGE_DIR.glob("*.mp3"):
        try:
            os.remove(f)
        except Exception:
            pass

    all_targets = ANIRUDH_REAL_TRACKS + ILAIYARAAJA_REAL_TRACKS
    print(f"Downloading {len(all_targets)} UNIQUE REAL VOCAL SONGS using 6 parallel threads...")

    successful_songs = []
    with ThreadPoolExecutor(max_workers=6) as executor:
        futures = [
            executor.submit(download_track_audio, title, artist, query)
            for title, artist, query in all_targets
        ]
        for f in as_completed(futures):
            title, artist, file_path, ok = f.result()
            if ok and file_path:
                successful_songs.append((title, artist, file_path))

    print(f"\nInserting {len(successful_songs)} REAL UNIQUE SONGS into SQLite database...")
    for title, artist, file_path in successful_songs:
        cursor.execute(
            "INSERT INTO songs (title, artist, file_path) VALUES (?, ?, ?)",
            (title, artist, file_path)
        )

    conn.commit()
    count = cursor.execute("SELECT count(*) FROM songs;").fetchone()[0]
    conn.close()

    print(f"\n=========================================================================")
    print(f"  SUCCESSFULLY INSTALLED {count} REAL VOCAL TAMIL MOVIE SONGS!")
    print("=========================================================================\n")

if __name__ == "__main__":
    rebuild_entire_real_discography()
