import os
import json
import re
import urllib.request
import urllib.parse
import uuid
import time
from pathlib import Path
from database import SessionLocal, engine
import models

models.Base.metadata.create_all(bind=engine)

BASE_DIR = Path(__file__).resolve().parent
MUSIC_DIR = BASE_DIR / ".." / "storage" / "music"

# Curated Mapping for Nameless / Numeric / Raw Files to Proper Song Titles & Artists
TITLE_MAP = {
    "256": ("Why This Kolaveri Di", "Dhanush, Anirudh Ravichander"),
    "anirudh": ("Petta Paraak (Title Theme)", "Anirudh Ravichander"),
    "Song - 1 Sarasangi": ("Sarasangi (Anirudh Musical)", "Anirudh Ravichander"),
    "Song - 2 Vathapi": ("Vathapi Ganapatim (Anirudh Style)", "Anirudh Ravichander"),
    "Song - 3 Mamavasada Varade": ("Mamavasada Varade", "Anirudh Ravichander"),
    "Song - 4 Yati Yochanamu": ("Yati Yochanamu", "Anirudh Ravichander"),
    "Song - 5 Samaja Varagamana": ("Samaja Varagamana", "Anirudh Ravichander"),
    "Song - 6 Dakshinamoorthy": ("Dakshinamoorthy Stotram", "Anirudh Ravichander"),
    "Song - 7 Kandena Govinda": ("Kandena Govinda", "Anirudh Ravichander"),
    "Song - 8 Iyal Isayil Ujitha Vanji": ("Iyal Isayil Ujitha Vanji", "Anirudh Ravichander"),
    "Song - 9 Bhagyada Lakshmi": ("Bhagyada Lakshmi Baramma", "Anirudh Ravichander"),
    "A Love Blossoms Instrumental": ("A Love Blossoms (Instrumental)", "Anirudh Ravichander"),
    "BaII Formation Mode MassTamilan com": ("Ball Formation Mode (BGM)", "Anirudh Ravichander"),
    "Celebration of Life": ("Celebration of Life (BGM)", "Anirudh Ravichander"),
    "Disco Sound English": ("Disco Sound (Coolie Teaser BGM)", "Anirudh Ravichander"),
    "Andro Humanoid Test Failed MassTamilan com": ("Robot Test BGM", "Anirudh Ravichander"),
    "Arunachalam Theme Music": ("Arunachalam (Theme Music)", "Ilaiyaraaja / Anirudh"),
    "Bombay Theme": ("Bombay Theme", "A.R. Rahman"),
}

ANIRUDH_DISCOGRAPHY_SEEDS = [
    # (Song Title, Artist, Search Query)
    ("Why This Kolaveri Di", "Dhanush, Anirudh Ravichander", "Why This Kolaveri Di Dhanush"),
    ("Po Ve Po", "Mohit Chauhan, Anirudh Ravichander", "Po Ve Po Anirudh 3"),
    ("Nee Partha Vizhigal", "Vijay Prakash, Shweta Mohan, Anirudh Ravichander", "Nee Partha Vizhigal Anirudh 3"),
    ("Kannazhaga", "Dhanush, Shruti Haasan, Anirudh Ravichander", "Kannazhaga Anirudh 3"),
    ("Idhazhin Oram", "Anirudh Ravichander, Ajeesh", "Idhazhin Oram Anirudh 3"),
    ("Ethir Neechal Adi", "Yo Yo Honey Singh, Hiphop Tamizha, Anirudh Ravichander", "Ethir Neechal Adi Anirudh"),
    ("Velaiilla Pattadhari", "Anirudh Ravichander", "Velaiilla Pattadhari VIP Anirudh"),
    ("What a Karavad", "Dhanush, Anirudh Ravichander", "What a Karavad VIP Anirudh"),
    ("Udhungada Sangu", "Anirudh Ravichander", "Udhungada Sangu VIP Anirudh"),
    ("Amma Amma", "Dhanush, S. Janaki, Anirudh Ravichander", "Amma Amma VIP Anirudh"),
    ("Po Indru Neeyaga", "Dhanush, Anirudh Ravichander", "Po Indru Neeyaga VIP Anirudh"),
    ("Selfie Pulla", "Thalapathy Vijay, Sunidhi Chauhan, Anirudh Ravichander", "Selfie Pulla Kaththi Anirudh"),
    ("Aathi", "Vishal Dadlani, Anirudh Ravichander", "Aathi Kaththi Anirudh"),
    ("Pakkam Vanthu", "Anirudh Ravichander, Hiphop Tamizha", "Pakkam Vanthu Kaththi Anirudh"),
    ("Kaththi Theme (The Sword of Destiny)", "Anirudh Ravichander", "Kaththi Theme Anirudh BGM"),
    ("Yennai Maatrum Kadhale", "Sid Sriram, Anirudh Ravichander", "Yennai Maatrum Kadhale Naanum Rowdy Dhaan"),
    ("Neeyum Naanum", "Anirudh Ravichander, Neeti Mohan", "Neeyum Naanum Naanum Rowdy Dhaan"),
    ("Kannana Kanne", "Anirudh Ravichander", "Kannana Kanne Naanum Rowdy Dhaan"),
    ("Thangame", "Anirudh Ravichander", "Thangame Naanum Rowdy Dhaan"),
    ("Aaluma Doluma", "Anirudh Ravichander, Badshah", "Aaluma Doluma Vedalam Anirudh"),
    ("Veera Vinayaka", "Anirudh Ravichander, Vishal Dadlani", "Veera Vinayaka Vedalam Anirudh"),
    ("Donu Donu Donu", "Anirudh Ravichander, Alisha Thomas", "Donu Donu Donu Maari Anirudh"),
    ("Maari Thara Local", "Dhanush, Anirudh Ravichander", "Maari Thara Local Anirudh"),
    ("Senjitaley", "Anirudh Ravichander", "Senjitaley Remo Anirudh"),
    ("Sirikkadhey", "Anirudh Ravichander, Sunidhi Chauhan", "Sirikkadhey Remo Anirudh"),
    ("Surviva", "Anirudh Ravichander, Yogi B", "Surviva Vivegam Anirudh"),
    ("Thalai Viduthalai", "Anirudh Ravichander", "Thalai Viduthalai Vivegam Anirudh"),
    ("Marana Mass", "SPB, Anirudh Ravichander", "Marana Mass Petta Anirudh"),
    ("Petta Paraak", "Anirudh Ravichander", "Petta Paraak Petta Anirudh"),
    ("Ullaallaa", "Nakash Aziz, Anirudh Ravichander", "Ullaallaa Petta Anirudh"),
    ("Kalyaana Vayasu", "Anirudh Ravichander", "Kalyaana Vayasu Kolamaavu Kokila"),
    ("Vaathi Coming", "Anirudh Ravichander, Gana Balachandar", "Vaathi Coming Master Anirudh"),
    ("Master the Blaster", "Bjorn Surrao, Anirudh Ravichander", "Master the Blaster Anirudh"),
    ("Kutti Story", "Thalapathy Vijay, Anirudh Ravichander", "Kutti Story Master Anirudh"),
    ("Arabic Kuthu (Halamithi Habibo)", "Anirudh Ravichander, Jonita Gandhi", "Arabic Kuthu Beast Anirudh"),
    ("Beast Mode", "Anirudh Ravichander", "Beast Mode Anirudh"),
    ("Vikram Title Track", "Anirudh Ravichander", "Vikram Title Track Anirudh"),
    ("Pathala Pathala", "Kamal Haasan, Anirudh Ravichander", "Pathala Pathala Vikram Anirudh"),
    ("Porkanda Singam", "Ravi G, Anirudh Ravichander", "Porkanda Singam Vikram Anirudh"),
    ("Rolex Theme", "Anirudh Ravichander", "Rolex Theme Vikram Anirudh BGM"),
    ("Hukum (Thalaivar Alappara)", "Anirudh Ravichander, Super Subu", "Hukum Jailer Anirudh"),
    ("Kaavaalaa", "Shilpa Rao, Anirudh Ravichander", "Kaavaalaa Jailer Anirudh"),
    ("Jujubee", "Dhee, Anirudh Ravichander", "Jujubee Jailer Anirudh"),
    ("Naa Ready", "Thalapathy Vijay, Anirudh Ravichander", "Naa Ready LEO Anirudh"),
    ("Badass", "Anirudh Ravichander", "Badass LEO Anirudh"),
    ("Bloody Sweet Theme", "Anirudh Ravichander", "Bloody Sweet LEO Anirudh"),
    ("Lokiverse 2.0", "Anirudh Ravichander", "Lokiverse 2.0 LEO Anirudh"),
    ("Chaleya", "Arijit Singh, Shilpa Rao, Anirudh Ravichander", "Chaleya Jawan Anirudh"),
    ("Zinda Banda", "Anirudh Ravichander", "Zinda Banda Jawan Anirudh"),
    ("Fear Song", "Anirudh Ravichander", "Fear Song Devara Anirudh"),
    ("Chuttamalle", "Shilpa Rao, Anirudh Ravichander", "Chuttamalle Devara Anirudh"),
    ("Daavudi", "Nakash Aziz, Anirudh Ravichander", "Daavudi Devara Anirudh"),
    ("All Hail The Tiger", "Anirudh Ravichander", "All Hail The Tiger Devara Anirudh"),
    ("Manasilaayo", "Malaysia Vasudevan, Anirudh Ravichander", "Manasilaayo Vettaiyan Anirudh"),
    ("Hunter Vantaar", "Siddharth Basrur, Anirudh Ravichander", "Hunter Vantaar Vettaiyan Anirudh"),
    ("Chikitu", "Anirudh Ravichander", "Chikitu Coolie Anirudh"),
    ("Coolie Disco Theme", "Anirudh Ravichander", "Coolie Disco Anirudh"),
    ("Private Party", "Anirudh Ravichander, Jonita Gandhi", "Private Party Don Anirudh"),
    ("Bae", "Adithya RK, Anirudh Ravichander", "Bae Don Anirudh"),
    ("Thenmozhi", "Anirudh Ravichander", "Thenmozhi Thiruchitrambalam Anirudh"),
    ("Megham Karukatha", "Dhanush, Anirudh Ravichander", "Megham Karukatha Thiruchitrambalam Anirudh"),
]

HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}

def safe_print(msg):
    try:
        print(msg)
    except Exception:
        pass

def sanitize_title(title):
    if title in TITLE_MAP:
        return TITLE_MAP[title][0]

    t = title
    t = re.sub(r'MassTamilan\.[a-z0-9]+', '', t, flags=re.IGNORECASE)
    t = re.sub(r'MassTamilan\s+[a-z0-9]+', '', t, flags=re.IGNORECASE)
    t = re.sub(r'MassTamilan', '', t, flags=re.IGNORECASE)
    t = re.sub(r'5StarMusiQ\.[a-z0-9]+', '', t, flags=re.IGNORECASE)
    t = re.sub(r'5StarMusiQ', '', t, flags=re.IGNORECASE)
    t = re.sub(r'Isaimini\.[a-z0-9]+', '', t, flags=re.IGNORECASE)
    t = re.sub(r'Isaimini', '', t, flags=re.IGNORECASE)
    t = re.sub(r'Tamilmini\.[a-z0-9]+', '', t, flags=re.IGNORECASE)
    t = re.sub(r'Starmusiq\.[a-z0-9]+', '', t, flags=re.IGNORECASE)
    t = re.sub(r'Starmusiq', '', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(com|fm|dev|io|net|org|co)\b', '', t, flags=re.IGNORECASE)
    t = re.sub(r'MusiCStore', '', t, flags=re.IGNORECASE)
    t = re.sub(r'Video Song', '', t, flags=re.IGNORECASE)
    t = re.sub(r'Official', '', t, flags=re.IGNORECASE)
    t = re.sub(r'Full Video', '', t, flags=re.IGNORECASE)
    t = re.sub(r'4K HD', '', t, flags=re.IGNORECASE)
    t = re.sub(r'4K', '', t, flags=re.IGNORECASE)
    t = re.sub(r'HD 720p', '', t, flags=re.IGNORECASE)
    t = re.sub(r'720p', '', t, flags=re.IGNORECASE)
    t = re.sub(r'128k', '', t, flags=re.IGNORECASE)
    t = re.sub(r'256k', '', t, flags=re.IGNORECASE)
    t = re.sub(r'360p', '', t, flags=re.IGNORECASE)
    t = re.sub(r'mp3', '', t, flags=re.IGNORECASE)
    t = re.sub(r'm4a', '', t, flags=re.IGNORECASE)
    t = re.sub(r'\(.*?\)', '', t)
    t = re.sub(r'\[.*?\]', '', t)
    t = t.replace('_', ' ').replace('-', ' - ')
    t = re.sub(r'\s+', ' ', t).strip()

    # Clean trailing or leading hyphens
    t = re.sub(r'^[-|\s]+|[-|\s]+$', '', t)

    if not t or t.isdigit() or len(t) < 3 or t.lower() in ["anirudh", "video", "audio", "song"]:
        return "Anirudh Hit Melody"
    return t

def clean_database_titles():
    db = SessionLocal()
    songs = db.query(models.Song).all()
    cleaned_count = 0
    safe_print(f"Cleaning & renaming database titles for {len(songs)} songs...")

    for song in songs:
        orig_title = song.title
        orig_artist = song.artist

        new_title = sanitize_title(orig_title)
        if orig_title in TITLE_MAP:
            new_title, new_artist = TITLE_MAP[orig_title]
            song.title = new_title
            song.artist = new_artist
            cleaned_count += 1
            continue

        # Clean artist name
        new_artist = orig_artist or "Anirudh Ravichander"
        new_artist = re.sub(r' - MassTamilan\.[a-z0-9]+', '', new_artist, flags=re.IGNORECASE)
        new_artist = re.sub(r'MassTamilan.*', '', new_artist, flags=re.IGNORECASE)
        new_artist = re.sub(r'Tamil Hits', 'Anirudh Ravichander, Tamil Hits', new_artist)
        new_artist = re.sub(r'\s+', ' ', new_artist).strip()

        if "Anirudh" in orig_title or "Anirudh" in song.file_path:
            if "Anirudh" not in new_artist:
                new_artist = f"Anirudh Ravichander, {new_artist}"

        if new_title != orig_title or new_artist != orig_artist:
            song.title = new_title
            song.artist = new_artist
            cleaned_count += 1

    db.commit()
    db.close()
    safe_print(f"[OK] Cleaned and updated {cleaned_count} song titles and artist names in SQLite DB!")

def fetch_and_add_seed(title, artist, query):
    db = SessionLocal()
    existing = db.query(models.Song).filter(models.Song.title == title).first()
    if existing:
        db.close()
        return f"[EXISTS] {title}"

    url = f"https://archive.org/advancedsearch.php?q={urllib.parse.quote(query)}%20AND%20mediatype:(audio)&fl[]=identifier,title&rows=5&output=json"
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode('utf-8'))
            docs = data.get('response', {}).get('docs', [])
            for d in docs:
                ident = d.get('identifier')
                if ident:
                    meta_url = f"https://archive.org/metadata/{ident}"
                    mreq = urllib.request.Request(meta_url, headers=HEADERS)
                    with urllib.request.urlopen(mreq, timeout=10) as mresp:
                        mdata = json.loads(mresp.read().decode('utf-8'))
                        for f in mdata.get('files', []):
                            file_name = f.get('name', '')
                            if file_name.lower().endswith('.mp3') or file_name.lower().endswith('.m4a'):
                                dl_url = f"https://archive.org/download/{ident}/{urllib.parse.quote(file_name)}"
                                ext = ".m4a" if file_name.lower().endswith('.m4a') else ".mp3"
                                safe_t = re.sub(r'[^a-zA-Z0-9]', '_', title)[:35]
                                unique_name = f"{uuid.uuid4()}_Anirudh_{safe_t}{ext}"
                                target_path = MUSIC_DIR / unique_name

                                dreq = urllib.request.Request(dl_url, headers=HEADERS)
                                with urllib.request.urlopen(dreq, timeout=35) as dresp, open(target_path, 'wb') as out_f:
                                    out_f.write(dresp.read())

                                new_song = models.Song(
                                    title=title,
                                    artist=artist,
                                    file_path=unique_name
                                )
                                db.add(new_song)
                                db.commit()
                                db.close()
                                return f"[ADDED] Downloaded & Named: {title}"
    except Exception as e:
        pass
    db.close()
    return f"[SKIP] {title}"

def main():
    safe_print("=== Cleaning Database Titles & Ingesting Curated Anirudh Catalog ===")
    clean_database_titles()

    safe_print("\nIngesting curated Anirudh Ravichander hits with exact names...")
    for title, artist, query in ANIRUDH_DISCOGRAPHY_SEEDS:
        res = fetch_and_add_seed(title, artist, query)
        safe_print(res)

    safe_print("\nFinalizing database cleaning...")
    clean_database_titles()
    safe_print("=== Clean-up and Anirudh Catalog Ingestion Completed Successfully ===")

if __name__ == "__main__":
    main()
