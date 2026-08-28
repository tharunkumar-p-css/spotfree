import os
import math
import wave
import struct
import urllib.request
import uuid
from pathlib import Path
from sqlalchemy.orm import Session
from database import SessionLocal, engine
import models

models.Base.metadata.create_all(bind=engine)

BASE_DIR = Path(__file__).resolve().parent
MUSIC_DIR = BASE_DIR / ".." / "storage" / "music"
os.makedirs(MUSIC_DIR, exist_ok=True)

# SoundHelix Royalty-Free Test Songs
PUBLIC_TRACKS = [
    {
        "title": "SoundHelix Symphony No. 1",
        "artist": "SoundHelix Orchestra",
        "url": "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3"
    },
    {
        "title": "Electric Chill Vibe",
        "artist": "SoundHelix Beats",
        "url": "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3"
    },
    {
        "title": "Midnight Drive Synth",
        "artist": "SoundHelix Wave",
        "url": "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3"
    },
    {
        "title": "Deep Space Ambient",
        "artist": "CosmoSound",
        "url": "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3"
    },
    {
        "title": "Retro Arcade Odyssey",
        "artist": "8-Bit Heroes",
        "url": "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3"
    }
]

def generate_synthwave_wav(filename, title, frequencies, duration_sec=15):
    sample_rate = 44100
    num_samples = sample_rate * duration_sec
    file_path = MUSIC_DIR / filename
    
    with wave.open(str(file_path), 'w') as wav_file:
        wav_file.setnchannels(2)
        wav_file.setsampwidth(2)
        wav_file.setframerate(sample_rate)
        
        frames = bytearray()
        for i in range(num_samples):
            t = i / sample_rate
            env = min(1.0, t / 0.8) * min(1.0, (duration_sec - t) / 0.8)
            
            left_val = 0
            right_val = 0
            for idx, freq in enumerate(frequencies):
                arp_mod = 1.0 + 0.04 * math.sin(2 * math.pi * 3 * t + idx)
                val = math.sin(2 * math.pi * freq * arp_mod * t) * 0.2
                bass = math.sin(2 * math.pi * (freq / 2.0) * t) * 0.25
                left_val += (val + bass)
                right_val += (val * math.cos(t * 1.5) + bass)

            beat = math.sin(2 * math.pi * 2 * t) ** 4 * 0.2 if (t % 0.5 < 0.1) else 0.0
            
            final_left = int(max(-1.0, min(1.0, (left_val + beat) * env * 0.4)) * 32767)
            final_right = int(max(-1.0, min(1.0, (right_val + beat) * env * 0.4)) * 32767)
            
            frames.extend(struct.pack('<hh', final_left, final_right))
            
        wav_file.writeframes(frames)
    print(f"Generated synth track: {title}")

def main():
    db: Session = SessionLocal()
    print("Populating music library...")
    
    headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}

    for track in PUBLIC_TRACKS:
        existing = db.query(models.Song).filter(models.Song.title == track["title"]).first()
        if existing:
            print(f"Already exists: {track['title']}")
            continue

        ext = track["url"].split(".")[-1]
        unique_name = f"{uuid.uuid4()}_{track['title'].replace(' ', '_')}.{ext}"
        target_path = MUSIC_DIR / unique_name
        
        try:
            print(f"Downloading: {track['title']}...")
            req = urllib.request.Request(track["url"], headers=headers)
            with urllib.request.urlopen(req, timeout=30) as response, open(target_path, 'wb') as out_file:
                out_file.write(response.read())
            
            song = models.Song(
                title=track["title"],
                artist=track["artist"],
                file_path=unique_name
            )
            db.add(song)
            db.commit()
            print(f"Successfully downloaded & added: {track['title']}")
        except Exception as e:
            print(f"Failed to download {track['title']}: {e}")

    # Generate custom syntheses
    custom_synth_tracks = [
        {"title": "Lofi Rain Beats", "artist": "SpotFree Synthesizer", "freqs": [220.0, 277.18, 329.63, 440.0]},
        {"title": "Sunset Horizon Groove", "artist": "Cyber Pulse", "freqs": [196.0, 246.94, 293.66, 392.0]},
        {"title": "Acoustic Warmth & Chill", "artist": "LoFi Lab", "freqs": [261.63, 329.63, 392.0, 523.25]}
    ]

    for track in custom_synth_tracks:
        existing = db.query(models.Song).filter(models.Song.title == track["title"]).first()
        if existing:
            continue

        unique_name = f"{uuid.uuid4()}_{track['title'].replace(' ', '_')}.wav"
        generate_synthwave_wav(unique_name, track["title"], track["freqs"], duration_sec=25)
        
        song = models.Song(
            title=track["title"],
            artist=track["artist"],
            file_path=unique_name
        )
        db.add(song)
        db.commit()
        print(f"Successfully generated & added: {track['title']}")

    db.close()
    print("Library population complete!")

if __name__ == "__main__":
    main()
