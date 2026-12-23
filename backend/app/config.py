from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "sqlite+aiosqlite:///./datastrain.db"
    SECRET_KEY: str = "dev-secret-key-change-in-production"
    FIREBASE_CREDENTIALS_PATH: str = ""
    GCS_BUCKET_NAME: str = ""
    # Supabase Storage for uploaded photos (see services/image_service.py).
    # Both unset = save to the local uploads/ folder (fine for dev; on Railway
    # that disk is wiped on every deploy). Use the project's service_role key.
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_KEY: str = ""
    SUPABASE_STORAGE_BUCKET: str = "uploads"
    CORS_ORIGINS: str = "http://localhost:3000"
    # Comma-separated list of Google email addresses that may access the
    # admin API. Empty by default — an empty list means NOBODY is an admin,
    # which locks the panel down until the operator has explicitly named
    # someone. get_current_admin cross-checks Firebase-verified emails
    # against this list.
    ADMIN_EMAILS: str = ""
    # When true, the FastAPI lifespan calls Base.metadata.create_all on startup.
    # Safe for SQLite dev and preview Postgres (only creates missing tables).
    # Set false in real prod once alembic migrations are the source of truth.
    AUTO_CREATE_TABLES: bool = True
    # New early-access sign-up notifications (see app/services/notify.py).
    SIGNUP_WEBHOOK_URL: str = ""
    RESEND_API_KEY: str = ""
    SIGNUP_NOTIFY_EMAIL: str = ""
    SIGNUP_NOTIFY_FROM: str = "DataStrain <onboarding@resend.dev>"
    # Sender for emails to patients (password reset). Empty = use
    # SIGNUP_NOTIFY_FROM. Resend only delivers to other people once the
    # sender's domain is verified in Resend.
    EMAIL_FROM: str = ""
    # Early access: new accounts need a create-account link from an approval
    # (see routers/early_access.py). Admins can always sign up. Set false to
    # let anyone register once the site opens up.
    INVITE_ONLY_SIGNUP: bool = True
    # Show the made-up batches and reviews from seed.py. Unset = only on local
    # SQLite. See services/demo_data.py.
    SHOW_DEMO_DATA: bool | None = None
    # The business demo (see services/demo_server.py). DEMO_ENABLED=false on the
    # live backend turns it off.
    DEMO_ENABLED: bool = True
    # Set only by demo_server.py on the separate demo process it starts. Fills an
    # empty throwaway database with invented data. Never set it by hand.
    DEMO_MODE: bool = False
    # Folder for uploads kept on local disk. Empty = backend/uploads.
    UPLOADS_DIR: str = ""
    # Public site address, used for links in sign-up pings and reset emails.
    SITE_URL: str = "https://www.datastrain.co.uk"

    @property
    def is_sqlite(self) -> bool:
        return self.DATABASE_URL.startswith("sqlite")

    @property
    def show_demo_data(self) -> bool:
        return self.is_sqlite if self.SHOW_DEMO_DATA is None else self.SHOW_DEMO_DATA

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def admin_email_list(self) -> list[str]:
        return [e.strip().lower() for e in self.ADMIN_EMAILS.split(",") if e.strip()]

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()
