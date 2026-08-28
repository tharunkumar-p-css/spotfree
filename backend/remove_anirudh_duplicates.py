import sqlite3
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"

def normalize_title(title):
    # Remove parenthetical details like (Doctor), (3), (Remo) for strict title matching if needed
    clean = re.sub(r'\(.*?\)', '', title)
    clean = re.sub(r'[^a-zA-Z0-9]', '', clean).lower()
    return clean

def remove_duplicates():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    rows = cursor.execute("SELECT id, title, artist, file_path FROM songs WHERE artist LIKE '%Anirudh%';").fetchall()
    
    seen_normalized = {}
    ids_to_delete = []

    for song_id, title, artist, file_path in rows:
        norm = normalize_title(title)
        if norm in seen_normalized:
            print(f"[DUPLICATE REMOVED #{song_id}] '{title}' (Matches ID #{seen_normalized[norm][0]}: '{seen_normalized[norm][1]}')")
            ids_to_delete.append(song_id)
        else:
            seen_normalized[norm] = (song_id, title)

    if ids_to_delete:
        cursor.executemany("DELETE FROM songs WHERE id = ?;", [(i,) for i in ids_to_delete])
        conn.commit()
        print(f"\nSuccessfully deleted {len(ids_to_delete)} duplicate songs from Anirudh Collection.")
    else:
        print("\nZero duplicates found! Every single Anirudh song is already 100% unique!")

    total_anirudh = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%';").fetchone()[0]
    total_all = cursor.execute("SELECT count(*) FROM songs;").fetchone()[0]
    conn.close()

    print(f"\n=========================================================================")
    print(f"  CLEANUP COMPLETE! NO DUPLICATES IN ANIRUDH COLLECTION!")
    print(f"  ⚡ ANIRUDH COLLECTION TOTAL: {total_anirudh} PURE UNIQUE VOCAL SONGS")
    print(f"  🎧 TOTAL SPOTFREE MUSIC LIBRARY: {total_all} REAL TRACKS")
    print("=========================================================================\n")

if __name__ == "__main__":
    remove_duplicates()
