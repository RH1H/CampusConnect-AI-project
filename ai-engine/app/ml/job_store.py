from datetime import datetime, timezone
import json
from pathlib import Path
import threading
from typing import Any
from app.config import settings


class PersistentJobStore:
    """Thread-safe file-backed training job state store."""

    def __init__(self, base_dir: Path | None = None) -> None:
        self.jobs_dir = (base_dir or settings.artifacts_dir) / "_jobs"
        self.jobs_dir.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()

    def _job_path(self, job_id: str) -> Path:
        safe_id = "".join(c for c in job_id if c.isalnum() or c in ("-", "_"))
        return self.jobs_dir / f"{safe_id}.json"

    def save(self, job_id: str, payload: dict[str, Any]) -> None:
        with self._lock:
            self._job_path(job_id).write_text(json.dumps(payload, indent=2), encoding="utf-8")

    def get(self, job_id: str) -> dict[str, Any] | None:
        path = self._job_path(job_id)
        if not path.exists():
            return None
        with self._lock:
            return json.loads(path.read_text(encoding="utf-8"))

    def create_queued(self, job_id: str, institution_token: str, sample_count: int) -> dict[str, Any]:
        record = {
            "job_id": job_id,
            "institution_token": institution_token,
            "status": "queued",
            "submitted_at": datetime.now(timezone.utc).isoformat(),
            "started_at": None,
            "completed_at": None,
            "sample_count": sample_count,
            "message": "Training job queued.",
            "result": None,
            "error": None,
        }
        self.save(job_id, record)
        return record