import sqlite3
import os
from pathlib import Path

DB_FILE = Path(r"g:\My Drive\spotfree\backend\musicapp.db")

def recreate():
    if DB_FILE.exists():
        try:
            os.remove(DB_FILE)
            print("Removed old musicapp.db file.")
        except Exception as e:
            print("Could not remove db file:", e)

    import models
    from database import engine

    print("Re-creating fresh tables...")
    models.Base.metadata.create_all(bind=engine)

    from purge_and_seed_anirudh import purge_and_seed
    purge_and_seed()

if __name__ == "__main__":
    recreate()
