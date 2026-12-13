"""
Export only the active audio files referenced in musicapp.db (ignoring unused files)
and optionally assign permanent external audio_url values without modifying existing rows.

Usage:
  python export_active_library.py --export-dir ./active_audio_export
  python export_active_library.py --set-base-url https://pub-xxx.r2.dev/music
"""

import argparse
import shutil
from pathlib import Path
from urllib.parse import quote

import config
import models
import song_service
from database import SessionLocal, ensure_schema


def main():
    parser = argparse.ArgumentParser(description="Export active SpotFree tracks and/or assign external audio URLs.")
    parser.add_argument("--export-dir", type=str, help="Directory to copy active audio files into.")
    parser.add_argument("--set-base-url", type=str, help="Permanent external base URL to assign to audio_url.")
    parser.add_argument("--overwrite", action="store_true", help="Overwrite existing audio_url values when setting base URL.")
    args = parser.parse_args()

    ensure_schema()
    db = SessionLocal()
    try:
        songs = db.query(models.Song).order_by(models.Song.id.asc()).all()
        print(f"Active songs in DB: {len(songs)}")

        if args.export_dir:
            out_dir = Path(args.export_dir).resolve()
            out_dir.mkdir(parents=True, exist_ok=True)
            copied = 0
            total_bytes = 0
            missing = []
            for song in songs:
                src = song_service.resolve_local_file(song)
                if src is None:
                    missing.append((song.id, song.file_path))
                    continue
                dest = out_dir / Path(song.file_path).name
                if not dest.exists() or dest.stat().st_size != src.stat().st_size:
                    shutil.copy2(src, dest)
                copied += 1
                total_bytes += src.stat().st_size
            print(f"Exported {copied} files ({total_bytes / (1024 * 1024):.2f} MB) to {out_dir}")
            if missing:
                print(f"Missing files: {len(missing)} -> {missing[:5]}")

        if args.set_base_url:
            base = args.set_base_url.strip().rstrip("/")
            if not song_service.is_valid_http_url(base):
                raise SystemExit("Invalid --set-base-url; must start with http:// or https://")
            updated = 0
            for song in songs:
                if args.overwrite or not song.audio_url:
                    filename = Path(song.file_path).name
                    song.audio_url = f"{base}/{quote(filename)}"
                    updated += 1
            db.commit()
            print(f"Updated audio_url for {updated} of {len(songs)} songs.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
