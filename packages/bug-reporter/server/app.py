"""Приёмник баг-репортов от расширения Bug Report Collector.

Запуск: uvicorn app:app --port 8765
Отчёты складываются в папку, заданную env REPORTS_DIR (по умолчанию ../reports/).
"""

import base64
import os
import re
from datetime import datetime
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="Bug Report Receiver")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Учитываем и локальный запуск, и запуск в Docker (/app/reports).
REPORTS_DIR = Path(
    os.environ.get("REPORTS_DIR", str(Path(__file__).resolve().parent.parent / "reports"))
)
REPORTS_DIR.mkdir(parents=True, exist_ok=True)


class BugReport(BaseModel):
    report: str
    screenshot: str | None = None  # data:image/png;base64,...


def slugify(text: str, limit: int = 40) -> str:
    """Безопасное имя папки (латиница, цифры, дефис)."""
    slug = re.sub(r"[^\w\- ]", "", (text or "").lower(), flags=re.ASCII)
    slug = slug.strip().replace(" ", "-")
    return slug[:limit] or "report"


def unique_folder(base: Path) -> Path:
    """Возвращает несуществующую папку, добавляя -2, -3, ... при коллизии."""
    if not base.exists():
        return base
    i = 2
    while True:
        candidate = base.with_name(f"{base.name}-{i}")
        if not candidate.exists():
            return candidate
        i += 1


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/report")
def receive(report: BugReport):
    now = datetime.now().strftime("%Y%m%d_%H%M%S")

    lines = (report.report or "").splitlines()
    title = lines[1] if len(lines) > 1 else "report"
    folder = unique_folder(REPORTS_DIR / f"{now}_{slugify(title)}")
    folder.mkdir(parents=True, exist_ok=False)

    (folder / "report.md").write_text(report.report or "", encoding="utf-8")

    files = ["report.md"]
    if report.screenshot:
        try:
            b64 = report.screenshot.split(",", 1)[-1]
            (folder / "screenshot.png").write_bytes(base64.b64decode(b64))
            files.append("screenshot.png")
        except Exception:
            (folder / "screenshot.error.txt").write_text(
                "Не удалось декодировать скриншот\n", encoding="utf-8"
            )
            files.append("screenshot.error.txt")

    return {"status": "ok", "folder": folder.name, "files": files}