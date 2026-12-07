from hashlib import pbkdf2_hmac
from hmac import compare_digest
from secrets import token_hex


PASSWORD_ITERATIONS = 600_000


def hash_password(password: str) -> str:
    salt = token_hex(16)
    digest = pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), PASSWORD_ITERATIONS)
    return "$".join(("pbkdf2_sha256", str(PASSWORD_ITERATIONS), salt, digest.hex()))


def verify_password(password: str, password_hash: str | None) -> bool:
    if not password_hash:
        return False
    try:
        if password_hash.startswith(("$2a$", "$2b$", "$2y$")):
            import bcrypt

            return bcrypt.checkpw(password[:72].encode()[:72], password_hash.encode())
        scheme, iterations, salt, digest = password_hash.split("$")
        if scheme != "pbkdf2_sha256":
            return False
        actual = pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), int(iterations))
        return compare_digest(actual.hex(), digest)
    except ValueError:
        return False
