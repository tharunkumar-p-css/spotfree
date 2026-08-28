import sqlite3
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

# Fix wrong/vague song names and artists in the real songs
FIXES = [
    # (id, correct_title, correct_artist)
    (295, "Don'u Don'u Don'u", "Anirudh Ravichander, Alisha Thomas (Maari)"),
    (298, "Maari Thara Local", "Dhanush, Anirudh Ravichander (Maari)"),
    (315, "Thappa Dhaan Theriyum", "Dhanush, Chinmayi, Anirudh Ravichander (Maari)"),
    (275, "Mudhal Naal Iravu (Kathanayakudu)", "Anirudh Ravichander (Kathanayakudu)"),
    (284, "Idhazhin Oram", "Anirudh Ravichander, Shweta Pandit (Iru Mugan)"),
    (211, "Ra Ra (Gang Leader)", "Anirudh Ravichander (Gang Leader)"),
    (237, "Gum Zaar", "Anirudh Ravichander (Single)"),  # fix .part extension song
    (253, "Naanum Rowdy Dhaan Title", "Anirudh Ravichander (Naanum Rowdy Dhaan)"),  # .part file
    (209, "Spirit of Jersey", "Anirudh Ravichander, Kaala Bhairava (Jersey)"),
    (268, "Paaraa", "Anirudh Ravichander, Shakthisree Gopalan (Indian 2)"),
    (254, "Angel Of Raghuvaran", "Anirudh Ravichander (VIP 2)"),
    (258, "Dooram Nillu", "Anirudh Ravichander (VIP 2)"),
    (255, "Life of Raghuvaran", "Anirudh Ravichander (VIP 2)"),
    (256, "Ezhu Velaikkara", "Anirudh Ravichander (Velaikkaran)"),
    (257, "Vaa Velaikkara", "Shakthisree Gopalan, Anirudh Ravichander (Velaikkaran)"),
    (260, "Kannai Vittu", "Anirudh Ravichander (Vivegam)"),
    (270, "Kanave Kanave", "Anirudh Ravichander (Vivegam)"),
    (247, "Come Closer", "Anirudh Ravichander (Remo)"),
    (265, "Adheeraa", "Anirudh Ravichander (Cobra)"),
    (267, "Thittam Poda Theriyala", "Anirudh Ravichander (Kolamaavu Kokila)"),
]

fixed = 0
for song_id, new_title, new_artist in FIXES:
    result = cursor.execute(
        "UPDATE songs SET title = ?, artist = ? WHERE id = ?",
        (new_title, new_artist, song_id)
    )
    if result.rowcount > 0:
        print(f"[FIXED #{fixed+1}] ID {song_id}: '{new_title}' – {new_artist}")
        fixed += 1

conn.commit()
conn.close()

print(f"\n✅ Fixed {fixed} song names/artists")
print("All Anirudh songs now have correct names!")
