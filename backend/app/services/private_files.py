from fastapi import HTTPException, Response

MAX_FILE_SIZE = 5 * 1024 * 1024
PRIVATE_HEADERS = {"Cache-Control": "private, no-store"}
EXTENSIONS = {"application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg"}


def document_type(content: bytes) -> str:
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(413, "Each attachment must be 5 MB or smaller")
    if content.startswith(b"%PDF-") and content[-1024:].rstrip().endswith(b"%%EOF"):
        return "application/pdf"
    if content.startswith(b"\x89PNG\r\n\x1a\n") and content.endswith(b"IEND\xaeB`\x82"):
        return "image/png"
    if content.startswith(b"\xff\xd8\xff") and content.endswith(b"\xff\xd9"):
        return "image/jpeg"
    raise HTTPException(422, "Upload a valid PDF, PNG, or JPEG file")


def download_attachment(content: bytes, media_type: str, filename: str):
    return Response(content, media_type=media_type, headers={**PRIVATE_HEADERS,
        "Content-Disposition": f'attachment; filename="{filename}.{EXTENSIONS[media_type]}"',
        "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'",
    })
