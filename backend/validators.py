# validators.py – only real images are accepted
import base64
import re

IMG_PREFIX = re.compile(r"^data:image/(jpeg|png|webp);base64,")
SAFE_PATH = re.compile(r"^images/[A-Za-z0-9_\-./]{1,120}$")  # built-in pictures, e.g. images/default-avatar.svg
MAX_IMAGE_BYTES = 2 * 1024 * 1024


def check_data_image(value, max_bytes=MAX_IMAGE_BYTES):
    """Accepts data:image/jpeg|png|webp;base64,... and checks size and file signature."""
    m = IMG_PREFIX.match(value)
    if not m:
        raise ValueError("Images must be JPEG, PNG or WebP.")
    b64 = value[m.end():]
    if len(b64) > max_bytes * 4 // 3 + 8:
        raise ValueError("Image is too large (max 2 MB).")
    try:
        raw = base64.b64decode(b64, validate=True)
    except Exception:
        raise ValueError("Image data is not valid.")
    kind = m.group(1)
    ok = ((kind == "jpeg" and raw[:3] == b"\xff\xd8\xff")
          or (kind == "png" and raw[:8] == b"\x89PNG\r\n\x1a\n")
          or (kind == "webp" and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"))
    if not ok:
        raise ValueError("The file content does not match its image type.")
    return value


def clean_image_ref(value):
    """A data-URL image, or one of the built-in picture paths."""
    if not isinstance(value, str):
        raise ValueError("Images must be JPEG, PNG or WebP.")
    v = value.strip()
    if v.startswith("data:"):
        return check_data_image(v)
    if SAFE_PATH.match(v) and ".." not in v:
        return v
    raise ValueError("Images must be JPEG, PNG or WebP.")
