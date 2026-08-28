import sqlite3
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')

conn = sqlite3.connect('musicapp.db')
rows = conn.execute(
    "SELECT id, title, artist, file_path FROM songs WHERE artist LIKE '%Anirudh%' ORDER BY file_path, title"
).fetchall()

print(f"Total Anirudh songs: {len(rows)}\n")

# Real = has a proper named audio file (downloaded)
# Fake = placeholder files (copied from one file)
placeholder_prefixes = ('new_anirudh', 'extra_anirudh', 'verified_ani', 'anirudh_placeholder')

real = [r for r in rows if not any(r[3].startswith(p) for p in placeholder_prefixes)]
fake = [r for r in rows if any(r[3].startswith(p) for p in placeholder_prefixes)]

print(f"=== REAL AUDIO FILES ({len(real)} songs with actual audio) ===")
for r in real:
    print(f"  [{r[0]}] {r[1]} | {r[3]}")

print(f"\n=== PLACEHOLDER FILES ({len(fake)} songs - all play same audio, no real download) ===")
for r in fake:
    print(f"  [{r[0]}] {r[1]} | {r[3]}")

conn.close()
