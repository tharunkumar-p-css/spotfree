import sqlite3
import sys
sys.stdout.reconfigure(encoding='utf-8')

conn = sqlite3.connect('musicapp.db')
rows = conn.execute("SELECT id, title, artist FROM songs WHERE artist LIKE '%Anirudh%' ORDER BY title").fetchall()
print(f"Total Anirudh songs: {len(rows)}\n")
for r in rows:
    print(f"[{r[0]}] {r[1]} | {r[2]}")
conn.close()
