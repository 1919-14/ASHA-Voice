"""Configuration.

Every value here has a working default, because the app must start with no
environment variables at all. The Dockerfile sets ASHA_DB_PATH to the volume
path; on a developer machine the default writes into the working directory.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

APP_NAME = "ASHA-Voice"
VERSION = "0.1.0"
DEFAULT_DB_PATH = "asha.db"
DB_PATH_ENV = "ASHA_DB_PATH"


@dataclass(frozen=True)
class Settings:
    """Resolved runtime settings."""

    db_path: Path
    version: str = VERSION

    @property
    def db_parent(self) -> Path | None:
        """Directory that must exist before SQLite can open the file."""
        parent = self.db_path.parent
        return parent if str(parent) not in ("", ".") else None


def get_settings() -> Settings:
    """Build settings from the environment on each call.

    Not cached: tests set and clear ASHA_DB_PATH, and the app has no state worth
    caching for the cost of a dictionary lookup.
    """
    return Settings(db_path=Path(os.environ.get(DB_PATH_ENV, DEFAULT_DB_PATH)))
