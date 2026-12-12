from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="AI_ENGINE_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    host: str = "127.0.0.1"
    port: int = 8000
    service_key: str = "dev-insecure-change-me"
    artifacts_dir: Path = Path("./artifacts")
    log_level: str = "INFO"
    max_workers: int = 2

    # Academic risk & data sufficiency guardrails
    risk_score_threshold: float = 50.0
    min_samples_regression: int = 40
    min_samples_classification: int = 50
    min_unique_students: int = 15
    min_class_examples: int = 8


settings = Settings()
settings.artifacts_dir.mkdir(parents=True, exist_ok=True)