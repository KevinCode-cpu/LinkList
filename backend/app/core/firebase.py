from functools import lru_cache
from os import getenv

import firebase_admin
from firebase_admin import credentials


@lru_cache
def google_app():
    credential_file = getenv("FIREBASE_CREDENTIALS")
    if not credential_file:
        return None
    return firebase_admin.initialize_app(credentials.Certificate(credential_file), name="linklist-google")
