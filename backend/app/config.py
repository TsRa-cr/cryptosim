from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "CryptoSim Pro API"
    database_url: str = "sqlite:///./cryptosim.db"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    binance_base_url: str = "https://api.binance.com"
    price_cache_seconds: int = 3
    klines_cache_seconds: int = 30
    auth_secret_key: str = "dev-change-me-cryptosim-pro"
    access_token_minutes: int = 15
    refresh_token_days: int = 30

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
