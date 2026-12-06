# security.py – small in-memory limiters (reset when the server restarts)
import threading
import time

_lock = threading.Lock()
_fails = {}    # key -> timestamps of recent failures
_blocked = {}  # key -> time until which the key is blocked
_hits = {}     # key -> timestamps of recent requests


def blocked_for(key):
    """Seconds left until `key` may try again (0 = not blocked)."""
    with _lock:
        left = _blocked.get(key, 0) - time.time()
    return int(left) + 1 if left > 0 else 0


def add_failure(key, limit, window=600, block=300):
    """Record a failure. After `limit` failures within `window` s the key is blocked for `block` s."""
    now = time.time()
    with _lock:
        recent = [t for t in _fails.get(key, []) if now - t < window] + [now]
        if len(recent) >= limit:
            _blocked[key] = now + block
            recent = []
        _fails[key] = recent


def clear(key):
    with _lock:
        _fails.pop(key, None)
        _blocked.pop(key, None)


def allow(key, limit, window=600):
    """True if `key` made fewer than `limit` requests within `window` seconds (and counts this one)."""
    now = time.time()
    with _lock:
        recent = [t for t in _hits.get(key, []) if now - t < window]
        if len(recent) >= limit:
            _hits[key] = recent
            return False
        _hits[key] = recent + [now]
        return True
