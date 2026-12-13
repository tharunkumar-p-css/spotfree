# Deploying SpotFree to PythonAnywhere (`https://spotfree.pythonanywhere.com/`)

PythonAnywhere's free tier provides **512 MiB** total disk space, while the 248 active songs in `backend/musicapp.db` total **~1.2 GB**. Keep the Flask backend + `musicapp.db` + frontend on PythonAnywhere, and host the audio files on external storage (e.g. Cloudflare R2, Backblaze B2, AWS S3, or Supabase Storage).

## 1. Export only the 248 active audio files (~1.2 GB)
Run locally to collect only the 248 tracks referenced by `musicapp.db` (skipping unused files in `storage/`):

```bash
cd backend
python export_active_library.py --export-dir ../active_audio_export
```

Upload the files from `active_audio_export/` to your external bucket and note its public base URL (for example `https://pub-xxxx.r2.dev/music`).

*(Optional)* Embed those permanent URLs directly into `backend/musicapp.db` before uploading the database:

```bash
python export_active_library.py --set-base-url https://pub-xxxx.r2.dev/music
```

## 2. Pull code & install dependencies on PythonAnywhere
In a PythonAnywhere Bash console:

```bash
cd ~/spotfree
git pull origin main
mkvirtualenv --python=/usr/bin/python3.11 spotfree-env || workon spotfree-env
pip install -r backend/requirements.txt
```

## 3. Initial 248 songs (automatic seeding or `musicapp.db` upload)
On startup, `database.py` automatically seeds all **248** initial song records from `backend/seed_songs.json` if the hosted database is empty (without overwriting any existing records).
- You can also upload `backend/musicapp.db` manually via PythonAnywhere **Files** tab into `~/spotfree/backend/musicapp.db` if needed.
- Do **not** upload `storage/music/` (1.2 GB will exceed the 512 MiB quota).

## 4. Configure `backend/.env` on PythonAnywhere
Create `~/spotfree/backend/.env`:

```ini
AUDIO_BASE_URL=https://pub-xxxx.r2.dev/music
ADMIN_TOKEN=choose-a-strong-secret-token
ALLOW_LOCAL_UPLOAD=false
CORS_ORIGINS=https://spotfree.pythonanywhere.com
```

## 5. Point PythonAnywhere WSGI file to `backend/wsgi.py`
In the **Web** tab on PythonAnywhere, open your WSGI configuration file and replace its contents with:

```python
import sys
path = '/home/spotfree/spotfree/backend'
if path not in sys.path:
    sys.path.insert(0, path)

from wsgi import application
```

Click **Reload spotfree.pythonanywhere.com**.

## 6. Verify live deployment
- Open `https://spotfree.pythonanywhere.com/` (loads the updated UI pointing to `/api`, no `:8000`).
- Verify `https://spotfree.pythonanywhere.com/api/health` returns `"songs_count": 248`.
- Click **Admin** in the top bar and enter your `ADMIN_TOKEN` to add external URL tracks, edit metadata, or bulk-apply an `AUDIO_BASE_URL`.
