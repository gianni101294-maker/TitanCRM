"""Freno a quien prueba contraseñas al azar.

Se guarda en memoria: basta porque la API corre en un solo proceso, y se reinicia con él.
"""

from collections import defaultdict, deque
from time import monotonic

WINDOW_SECONDS = 15 * 60
# Por correo y dirección, y un tope por correo para quien cambia de dirección.
MAX_PER_ORIGIN = 10
MAX_PER_EMAIL = 100
MAX_KEYS = 10_000

_failures: dict[tuple[str, str], deque[float]] = defaultdict(deque)


def _count(key: tuple[str, str]) -> int:
    attempts = _failures.get(key)
    if not attempts:
        return 0
    while attempts and attempts[0] < monotonic() - WINDOW_SECONDS:
        attempts.popleft()
    if not attempts:
        del _failures[key]
        return 0
    return len(attempts)


def is_blocked(email: str, origin: str) -> bool:
    return _count((email, origin)) >= MAX_PER_ORIGIN or _count((email, "")) >= MAX_PER_EMAIL


def record_failure(email: str, origin: str) -> None:
    if len(_failures) > MAX_KEYS:
        for key in list(_failures):
            _count(key)
        if len(_failures) > MAX_KEYS:
            _failures.clear()
    for key in ((email, origin), (email, "")):
        _failures[key].append(monotonic())


def clear(email: str, origin: str) -> None:
    _failures.pop((email, origin), None)
