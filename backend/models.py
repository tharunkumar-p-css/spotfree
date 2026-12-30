from sqlalchemy import Column, Integer, String, Float
from database import Base


class Song(Base):
    __tablename__ = "songs"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, index=True)
    artist = Column(String, index=True)
    file_path = Column(String, unique=True, index=True)
    duration = Column(Float, nullable=True)
    audio_url = Column(String, nullable=True)


class SpecialAttempt(Base):
    __tablename__ = "special_attempts"

    id = Column(Integer, primary_key=True, index=True)
    section = Column(String, index=True)
    attempt_date = Column(String, index=True)
    attempts = Column(Integer, default=0)


class SpecialMeta(Base):
    __tablename__ = "special_meta"

    key = Column(String, primary_key=True)
    value = Column(String)
