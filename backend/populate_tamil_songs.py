import os
import urllib.request
import urllib.parse
import uuid
from pathlib import Path
from sqlalchemy.orm import Session
from database import SessionLocal, engine
import models

models.Base.metadata.create_all(bind=engine)

BASE_DIR = Path(__file__).resolve().parent
MUSIC_DIR = BASE_DIR / ".." / "storage" / "music"
os.makedirs(MUSIC_DIR, exist_ok=True)

# Full Tamil vocal songs from Archive.org
TAMIL_SONGS = [
    {
        "title": "Adi Athadi (Kadalora Kavithagal)",
        "artist": "Ilaiyaraaja & S. Janaki",
        "identifier": "voice-of-ilaiyaraaja-love-songs",
        "filename": "Adi Athadi - Kadalora Kavithagal.mp3"
    },
    {
        "title": "Idhayam Oru Koyil (Idhaya Koyil)",
        "artist": "Ilaiyaraaja",
        "identifier": "voice-of-ilaiyaraaja-love-songs",
        "filename": "Idhayam Oru Koyil - Idhaya Koyil.mp3"
    },
    {
        "title": "Indha Maan (Karagattakaran)",
        "artist": "Ilaiyaraaja & K.S. Chithra",
        "identifier": "voice-of-ilaiyaraaja-love-songs",
        "filename": "Indhaman - Karagattakaran.mp3"
    },
    {
        "title": "Kaadhal Un Leelaya (Japanil Kalyanaraman)",
        "artist": "Ilaiyaraaja",
        "identifier": "voice-of-ilaiyaraaja-love-songs",
        "filename": "Kaadhal Un Leelaya - Japanil Kalyanaraman.mp3"
    },
    {
        "title": "Kuyil Pattu (En Rasavin Manasile)",
        "artist": "Ilaiyaraaja & Swarnalatha",
        "identifier": "voice-of-ilaiyaraaja-love-songs",
        "filename": "Kuyil Pattu - En Rasavin Manasile.mp3"
    },
    {
        "title": "Maanchola Kili Irukku (Amman Kovil Thiruvizha)",
        "artist": "Ilaiyaraaja & K.S. Chithra",
        "identifier": "voice-of-ilaiyaraaja-love-songs",
        "filename": "Maanchola Kili Irukku - Amman Kovil Thiruvizha.mp3"
    },
    {
        "title": "Mamarathu Kuyilu (Raja Rajathan)",
        "artist": "Ilaiyaraaja & K.S. Chithra",
        "identifier": "voice-of-ilaiyaraaja-love-songs",
        "filename": "Mamarathu Kuyilu - Raja Rajathan.mp3"
    },
    {
        "title": "Poo Malayae (Pagal Nilavu)",
        "artist": "Ilaiyaraaja & S. Janaki",
        "identifier": "voice-of-ilaiyaraaja-love-songs",
        "filename": "Poo Malayae - Pagal Nilavu.mp3"
    },
    {
        "title": "Nethu Oruthara (Pudhu Paattu)",
        "artist": "Ilaiyaraaja & K.S. Chithra",
        "identifier": "voice-of-ilaiyaraaja-love-songs",
        "filename": "Nethu Oruthara - Pudhu Paattu.mp3"
    },
    {
        "title": "Thulli Ezhunthadu Pattu (Geethanjali)",
        "artist": "Ilaiyaraaja & K.S. Chithra",
        "identifier": "voice-of-ilaiyaraaja-love-songs",
        "filename": "Thulli Ezhunthadu Pattu - Geethanjali.mp3"
    },
    {
        "title": "Yaaradi Naan Thedum Kadhali (Pondatti Thevai)",
        "artist": "Ilaiyaraaja",
        "identifier": "voice-of-ilaiyaraaja-love-songs",
        "filename": "Yaaradi Naan Thedum Kadhali - Pondatti Thevai.mp3"
    }
]

def main():
    db: Session = SessionLocal()
    print("Clearing previous non-Tamil songs...")
    
    # Delete old records
    db.query(models.Song).delete()
    db.commit()

    # Clear old storage files
    for existing_file in MUSIC_DIR.glob("*"):
        try:
            if existing_file.is_file():
                existing_file.unlink()
        except Exception as e:
            print(f"Could not remove {existing_file}: {e}")

    headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}

    print("Downloading authentic Tamil vocal songs...")
    for song_info in TAMIL_SONGS:
        encoded_filename = urllib.parse.quote(song_info["filename"])
        download_url = f"https://archive.org/download/{song_info['identifier']}/{encoded_filename}"
        
        unique_name = f"{uuid.uuid4()}_{song_info['title'].replace(' ', '_')}.mp3"
        target_path = MUSIC_DIR / unique_name

        try:
            print(f"Downloading Tamil track: {song_info['title']}...")
            req = urllib.request.Request(download_url, headers=headers)
            with urllib.request.urlopen(req, timeout=60) as response, open(target_path, 'wb') as out_file:
                out_file.write(response.read())
            
            song = models.Song(
                title=song_info["title"],
                artist=song_info["artist"],
                file_path=unique_name
            )
            db.add(song)
            db.commit()
            print(f"Successfully added: {song_info['title']}")
        except Exception as e:
            print(f"Failed to download {song_info['title']}: {e}")

    db.close()
    print("Tamil song library population complete!")

if __name__ == "__main__":
    main()
