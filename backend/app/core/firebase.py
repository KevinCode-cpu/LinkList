from functools import lru_cache
from os import getenv


@lru_cache
def google_auth():
    credentials_path = getenv("FIREBASE_CREDENTIALS")
    if not credentials_path:
        return None

    from firebase_admin import auth, credentials, initialize_app

    return auth, initialize_app(credentials.Certificate(credentials_path), name="linklist-signin")
