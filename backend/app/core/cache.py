import time
import threading
from typing import Any, Optional, Dict

class FastMemoryCache:
    """Thread-safe in-memory cache with TTL support to withstand 5000+ concurrent users."""
    def __init__(self):
        self._cache: Dict[str, Any] = {}
        self._expiry: Dict[str, float] = {}
        self._lock = threading.RLock()

    def get(self, key: str) -> Optional[Any]:
        with self._lock:
            if key not in self._cache:
                return None
            if time.time() > self._expiry.get(key, 0):
                self.delete(key)
                return None
            return self._cache[key]

    def set(self, key: str, value: Any, ttl_seconds: int = 60) -> None:
        with self._lock:
            self._cache[key] = value
            self._expiry[key] = time.time() + ttl_seconds

    def delete(self, key: str) -> None:
        with self._lock:
            self._cache.pop(key, None)
            self._expiry.pop(key, None)

    def invalidate_prefix(self, prefix: str) -> None:
        with self._lock:
            keys_to_del = [k for k in self._cache.keys() if k.startswith(prefix)]
            for k in keys_to_del:
                self.delete(k)

    def clear(self) -> None:
        with self._lock:
            self._cache.clear()
            self._expiry.clear()

fast_cache = FastMemoryCache()
