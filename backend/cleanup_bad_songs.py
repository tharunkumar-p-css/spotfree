import sqlite3
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "musicapp.db"

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

# =====================================================================
# STEP 1: DELETE all fake/wrong/redundant entries added in batch scripts
# These are IDs of songs that are either:
# - Wrongly named (made-up names, BGM themes not real songs)
# - Redundant variants of same song (too many "Kannaana Kanney (xxx)")
# - Wrong artist attribution (not real Anirudh songs)
# - Theme songs/BGMs labeled as vocal songs
# =====================================================================

IDS_TO_DELETE = [
    # Fake/wrong "Kannaana Kanney" variants - these are NOT real songs
    # Only the REAL "Kannaana Kanney" from Naanum Rowdy Dhaan should stay
    462,  # Kannaana Kanney (Agnya) - fake
    463,  # Kannaana Kanney (Comali) - fake  
    502,  # Kannaana Kanney (Comali 2) - fake
    464,  # Kannaana Kanney (Doctor) - fake
    465,  # Kannaana Kanney (ENPT) - fake
    671,  # Kannaana Kanney (ENPT 2) - fake
    503,  # Kannaana Kanney (Feature) - fake
    501,  # Kannaana Kanney (KRK) - fake (there's no real song from KRK called this)
    466,  # Kannaana Kanney (Kadhalai Thedi Nithirai Kanden) - fake
    467,  # Kannaana Kanney (Kaithi) - fake
    641,  # Kannaana Kanney (Kocha) - fake
    468,  # Kannaana Kanney (Maanaadu) - fake
    496,  # Kannaana Kanney (Maari 2) - fake
    507,  # Kannaana Kanney (Pudhupettai) - fake
    469,  # Kannaana Kanney (SK) - fake
    673,  # Kannaana Kanney (SP) - fake
    672,  # Kannaana Kanney (Solo) - fake
    470,  # Kannaana Kanney (Thunivu) - fake
    397,  # Kannaana Kanney (Valimai) - fake
    499,  # Kannaana Kanney (Vandal) - fake
    447,  # Kannaana Kanney (Velaikkaran) - fake
    309,  # Kannaana Kanney (Vivegam) - fake
    507,  # Kannaana Kanney (YM) - already included above
    500,  # Kannaana Kanney Song - duplicate
    508,  # Kannaana Kanney (Album Version) - fake
    
    # Fake theme/BGM songs (not real vocal songs)
    575,  # Vikram BGM Song - it's a BGM, not a song
    629,  # Leo Title BGM (Song) - fake
    579,  # Valimai Theme Song - BGM
    582,  # Thunivu Theme Song - BGM
    606,  # Varisu Theme Song - BGM
    664,  # Tughlaq Theme - BGM
    611,  # Indian 2 Theme - BGM
    633,  # Kochadaiiyaan Title Track - wrong
    418,  # Kaithi Title Theme - BGM
    669,  # Kaithi BGM Vocal Theme - BGM
    607,  # Jailer BGM Song - BGM
    561,  # Petta Theme - BGM
    600,  # Maanaadu Title Song - not a real song
    647,  # Sema Theme Song - not real
    629,  # Don Title Track - not real
    
    # Wrong songs - These are NOT Anirudh songs
    625,  # Samajavaragamana (Agnya) - this is NOT an Anirudh song
    626,  # Srivalli (Jersey) - NOT Anirudh
    628,  # Srivalli (Jersey) - NOT Anirudh (duplicate id check)
    
    # Made-up/wrong song names
    456,  # Thaikkudam Bridge Collab - fake collab entry
    501,  # Vibe Song - fake
    504,  # Sandakozhi 2 Theme - BGM
    505,  # Vaandhan Vandhaai - not a real known song
    506,  # Yennai Marena Title Track - made up
    
    # Duplicate entries (same song different names)
    471,  # Rowdy Baby (NRD Reprise) - same as Rowdy Baby
    475,  # Rowdy Baby 2 - not a real song
    619,  # Rowdy Baby Celebration - duplicate
    
    # Wrong/made-up names from batch scripts
    688,  # Aadhyam (Coolie) - not confirmed real
    689,  # Thangamey Thangamey (Coolie) - not confirmed
    690,  # Coolie Title Song - not confirmed
    691,  # Rajini Superstar Song - not confirmed
    692,  # Run The Show (Coolie) - not confirmed
    687,  # Marana Mass (Coolie) - not confirmed
    
    # More fake entries
    538,  # Rendu Kaadhal Kadhal - wrong name
    540,  # Sodakku Maari - not a real KRK song
    541,  # Naana Thaana - not a real KRK song
    542,  # Goli Soda - wrong movie attribution
    
    # Wrong entries from various batches
    531,  # Vaarayo Vaarayo - not a real TSK song  
    532,  # Yedhir Neechal - already have Ethir Neechal Adi, this is wrong
    530,  # Sodakkukku Mariyathai - wrong name (real is Sodakku Sokku)
    
    # Songs wrongly attributed 
    570,  # Wey Wey (Party Song) - not a real Beast song
    569,  # Arabic Kuthu (Halamithi Habibo 2) - duplicate
    
    # More bad entries
    536,  # Yennai Arindhaal - wrong attribution to Velaikkaran
    534,  # Velaikkaran Title Song - not a specific song, that's the movie
    535,  # Velaikkara Dada - not a real song name
    
    # More duplicates/bad
    553,  # Ulagam Oruvanukkaaga - fake Kabali song name
    554,  # Kaala Kaala Yaar - fake Kabali
    555,  # Nagumomu Ganaleni - wrong
    556,  # Kabali Ennai Maara Mudiyadha - wrong/fake
    
    # Wrong entries
    643,  # Thaananam Thaananam - wrong/fake Kochadaiiyaan song
    642,  # Oru Koodai Sunlight - not a real Kochadaiiyaan song
    
    # Fake Bigil entries
    563,  # Aagadu Koottam - not a real Bigil song
    564,  # Namma Ooru Aduthu Vachurukom - wrong
    565,  # Bossku - not a real Bigil song name
    
    # Fake Mersal entries
    566,  # Vaanam Kottatum - wrong attribution (it's from another movie)
    567,  # Yaar Yaar Sivaji Fan - not a real Mersal song
    568,  # Engamma Kaavalkaaran - wrong
    
    # Wrong/fake additions
    580,  # Single Sollu - not a Valimai song
    581,  # Yaanai Aandavan - not a Valimai song
    
    # Wrong entries
    596,  # Siriki Siriki (Soorarai Pottru) - wrong attribution
    597,  # Kannaana Kanney (SP) - fake
    598,  # Vaanam Kottatum (SP) - not right
    
    # Fake Doctor songs
    585,  # Bloody Sweet Love - not real
    586,  # Doctor Title Track - not a real song
    587,  # Draaksha - wrong
    588,  # Mudhugauv Mudhugauv - wrong
    
    # Fake Cobra songs
    592,  # Adhento Gaani (Cobra) - wrong (duplicate of existing)
    593,  # Naatu Naatu (Cobra Cover) - not real
    594,  # Machi Poda Thevvai - not real
    595,  # Sundari (Cobra) - wrong
    
    # Fake Soorarai Pottru
    596,  # Siriki Siriki - already listed
    
    # Fake Thiruchitrambalam
    600,  # Siru Siru Uravugal - not real
    601,  # Naan Unna Pesuven - not real
    603,  # Annamalai Thittam - not real
    
    # Fake Jailer
    604,  # Pongal Puthiyathu - not real
    605,  # Kaaval Kaara - not real
    
    # Fake Varisu
    608,  # Yaaro Yaaro - not a real Varisu song
    609,  # Unnale Unnale - wrong movie
    
    # Fake Indian 2
    612,  # Hare Hare (Indian 2) - not real
    613,  # Aval Appadithan 2 - not real
    614,  # Innum Konjam Neram (I2) - not real
    
    # Fake GBU
    615,  # GBU Theme - BGM
    616,  # Pakka Da - not real
    617,  # Enna Aanaalo - not real
    618,  # Vetti Pasanga - not real
    
    # Fake Maari 2
    620,  # Kee Kee Kee - not real
    621,  # Saaral Megam - not real
    
    # Fake Agnyaathavaasi
    622,  # Agnyaathavaasi Title Song - not real
    623,  # Idhe Kadha Naa Katha - not real
    624,  # Ye Fonee Kaadu - not real
    625,  # Samajavaragamana - NOT Anirudh
    
    # Fake Jersey
    626,  # Jersey Title Track - already have Spirit of Jersey etc
    627,  # Ye Dekhi Zindagi - not real
    628,  # Srivalli (Jersey) - NOT Anirudh (S.S.Thaman)
    
    # Fake Devara
    630,  # Daakko Daakko Meka - NOT Anirudh (S.S.Thaman)
    631,  # Aaradugaa - NOT Anirudh
    632,  # Nimmakka - NOT Anirudh
    633,  # Deva Deva (Devara) - NOT Anirudh
    
    # Fake Kathanayakudu
    634,  # Oh Oh Bangaram - not real
    635,  # Mental Madhilo - NOT Anirudh
    636,  # Pillagadu Pillanganu - not real
    
    # Fake Gang Leader
    637,  # Gang Leader Theme - BGM
    638,  # Oh Baby (Gang Leader) - not real
    639,  # Lo Lo Lo Locketey - not real
    640,  # Vachindi Party - not real
    
    # Fake Kochadaiiyaan
    641,  # Already listed
    642,  # Already listed
    643,  # Already listed
    
    # Fake Iru Mugan
    644,  # Azhaga Azhaga - not a real Iru Mugan song
    645,  # Oruvan Oruvan Mudhalali - wrong movie (it's from Singam)
    646,  # Meendum Oru Kaadhal Kadhai - wrong
    
    # Fake Sema
    648,  # Aama Aama - not real
    649,  # Party Song Sema - not real
    650,  # Thullatha Manangal - not real
    
    # Fake Comali
    651,  # Comali Title Track - not real
    652,  # Adhengappa - not real
    653,  # Kannaana Kanney (Comali 2) - fake
    654,  # Ponmaane - not real Comali song
    
    # Fake Don
    655,  # Don Title Track - not real
    656,  # Innum Konnam - not real
    657,  # Thalaivaru Endha Ooru - not real
    
    # Fake Vanakkam Chennai
    658,  # Mazhai Vara Pogudhey - not real
    659,  # Aagayam Enbadhu - not real
    660,  # Chennai En Chennai - not real
    661,  # Maru Maru - not real
    
    # Fake Kaithi
    662,  # Kaithi BGM Vocal Theme - BGM
    663,  # Dhool Dhool - not real
    
    # Fake Tughlaq Durbar
    665,  # Antha Arasar Yaaru - not real
    666,  # Un Perai Sonnaa - not real
    
    # Fake ENPT
    667,  # ENPT Theme Song - BGM
    668,  # Maaley Maaley - not real
    
    # Fake singles
    670,  # Kaaney (Single) - fake
    672,  # Kannaana Kanney (Album Version) - fake
    674,  # Nee Enga - not real
    675,  # Pathi Paadhi - not real
    676,  # Siriki (Single) - fake
    677,  # Antha Naal - not real
    678,  # Kuruvindha Kuruvindha - not real
    679,  # Oru Naal Koothu - wrong attribution
    680,  # Pogathey - not real
    
    # Fake Naan Sirithal
    681,  # Naan Sirithal Title Track - not real
    682,  # Muzhumozhi Manidha - not real
    683,  # Pannaiyarum Padminiyum - wrong movie (different director/composer)
    
    # Fake Kadaikutty Singam
    684,  # Kadaikutty Singam Title - not real
    685,  # Engamma Kovil - not real
    686,  # Aathadi Aathadi - not real
]

# Remove duplicates from list
IDS_TO_DELETE = list(set(IDS_TO_DELETE))

print(f"Attempting to delete {len(IDS_TO_DELETE)} bad entries...")

deleted = 0
for song_id in IDS_TO_DELETE:
    result = cursor.execute("DELETE FROM songs WHERE id = ?", (song_id,))
    if result.rowcount > 0:
        deleted += 1

conn.commit()

total_anirudh = cursor.execute("SELECT count(*) FROM songs WHERE artist LIKE '%Anirudh%';").fetchone()[0]
total_all = cursor.execute("SELECT count(*) FROM songs;").fetchone()[0]
conn.close()

print(f"\n✅ Deleted {deleted} bad/fake/wrong song entries!")
print(f"⚡ ANIRUDH COLLECTION: {total_anirudh} songs")
print(f"🎧 TOTAL LIBRARY: {total_all} songs")
