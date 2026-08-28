import sqlite3
import sys
sys.stdout.reconfigure(encoding='utf-8')

conn = sqlite3.connect('musicapp.db')
rows = conn.execute("SELECT title, artist FROM songs ORDER BY title").fetchall()
print(f"Total songs in DB: {len(rows)}")
print("\n--- ALL EXISTING TITLES ---")
for r in rows:
    print(r[0])
conn.close()
