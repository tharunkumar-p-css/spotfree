from fastapi import FastAPI, UploadFile, File, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
import shutil
import os
import uuid
from pathlib import Path

import models
from database import engine, get_db

models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="Music Streaming API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = Path(__file__).resolve().parent
MUSIC_DIR = BASE_DIR / ".." / "storage" / "music"
os.makedirs(MUSIC_DIR, exist_ok=True)

@app.get("/")
def read_root():
    return {"status": "success", "message": "Music Streaming API is running with SQLite!"}

@app.post("/api/songs/upload")
async def upload_song(
    file: UploadFile = File(...),
    title: str = None,
    artist: str = None,
    db: Session = Depends(get_db)
):
    if not file.filename.lower().endswith(('.mp3', '.wav', '.flac', '.m4a', '.ogg')):
        raise HTTPException(status_code=400, detail="Invalid file type")
    
    unique_filename = f"{uuid.uuid4()}_{file.filename}"
    file_path = MUSIC_DIR / unique_filename
    
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    song_title = title if title and title.strip() else file.filename.rsplit('.', 1)[0].replace('_', ' ').replace('-', ' ').title()
    
    if artist and artist.strip():
        song_artist = artist.strip()
    elif "anirudh" in file.filename.lower() or "anirudh" in song_title.lower():
        song_artist = "Anirudh Ravichander"
    else:
        song_artist = "Anirudh Ravichander"  # Default to Anirudh Ravichander so uploaded songs immediately show up in the collection
    
    new_song = models.Song(title=song_title, artist=song_artist, file_path=unique_filename)
    db.add(new_song)
    db.commit()
    db.refresh(new_song)
    
    return {"message": "Song uploaded successfully", "song_id": new_song.id, "song": new_song}

@app.get("/api/songs")
def get_songs(db: Session = Depends(get_db)):
    songs = db.query(models.Song).all()
    return songs

@app.get("/api/songs/{song_id}/stream")
def stream_song(song_id: int, db: Session = Depends(get_db)):
    song = db.query(models.Song).filter(models.Song.id == song_id).first()
    if not song:
        raise HTTPException(status_code=404, detail="Song not found")
        
    file_path = MUSIC_DIR / song.file_path
    if not os.path.exists(file_path):
        file_path = BASE_DIR.parent / "storage" / song.file_path

    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Audio file not found on disk")
        
    ext = song.file_path.split('.')[-1].lower()
    media_types = {
        'mp3': 'audio/mpeg',
        'webm': 'audio/webm',
        'm4a': 'audio/mp4',
        'ogg': 'audio/ogg',
        'opus': 'audio/opus',
        'wav': 'audio/wav'
    }
    media_type = media_types.get(ext, 'audio/mpeg')
    return FileResponse(file_path, media_type=media_type)

@app.delete("/api/songs/{song_id}")
def delete_song(song_id: int, db: Session = Depends(get_db)):
    song = db.query(models.Song).filter(models.Song.id == song_id).first()
    if not song:
        raise HTTPException(status_code=404, detail="Song not found")
        
    file_path = MUSIC_DIR / song.file_path
    if os.path.exists(file_path):
        try:
            os.remove(file_path)
        except Exception as e:
            print(f"Error removing file: {e}")
            
    db.delete(song)
    db.commit()
    return {"message": "Song deleted successfully", "id": song_id}

