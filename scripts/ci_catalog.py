"""Fetch only the pinned organizer files. Never log URLs, headers or exception text."""
import hashlib
import io
import os
from pathlib import Path
import re
import sys
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, build_opener
from zipfile import ZipFile, BadZipFile

LIMIT = 16 * 1024 * 1024
PINS = {
    "restaurants": "4B5456C2FC5D90E8F641A93BF0ED376503597E3EAB25F3B7B5B1142235EAED08",
    "dishes": "C83E1DEA36BC499CC46E5B01205694A7C3315D16720AB6CAEA08B3ED15B15C23",
    "intents": "9135AEE90A94CC974C912253203610D96D07E3C94F9AFA4B1B42BD012DF0A2BC",
}


class Invalid(Exception):
    """Only constant, public diagnostics belong here."""


def normalize(raw):
    value = raw.strip().strip("\ufeff").strip()
    if not value:
        raise Invalid("missing secret")
    value = re.sub(r"^TWIGGY_DATASET_URL\s*=\s*", "", value)
    if len(value) >= 2 and value[0] in "\"'`<“‘" and value[-1] == {
        "<": ">", "“": "”", "‘": "’"
    }.get(value[0], value[0]):
        value = value[1:-1].strip()
    link = re.fullmatch(r"\[[^\]]*\]\((https://[^\s]+)\)", value)
    if link:
        value = link[1]
    if re.search(r'[\x00-\x20\x7f<>\\"\x60]', value):
        raise Invalid("malformed URL whitespace or delimiters")
    try:
        parts = urlsplit(value)
        if parts.scheme != "https" or not parts.hostname or parts.username is not None or parts.fragment or parts.port not in (443, None):
            raise Invalid("invalid HTTPS URL")
    except ValueError:
        raise Invalid("invalid URL syntax") from None
    return value


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def validate(blob):
    if len(blob) > LIMIT:
        raise Invalid("archive too large")
    files = {}
    with ZipFile(io.BytesIO(blob)) as archive:
        for name, pin in PINS.items():
            matches = [entry for entry in archive.infolist()
                       if entry.filename == f"twiggy_genie_v1/{name}.json"]
            if len(matches) != 1 or matches[0].file_size > LIMIT:
                raise Invalid("archive layout or size rejected")
            data = archive.read(matches[0])
            if hashlib.sha256(data).hexdigest().upper() != pin:
                raise Invalid("archive digest mismatch")
            files[name] = data
    return files


def main():
    phase = "URL parsing"
    try:
        url = normalize(os.environ.pop("ARCHIVE", ""))
        phase = "download"
        with build_opener(NoRedirect).open(url, timeout=60) as response:
            print(f"catalog-check HTTP {response.status}")
            if response.status != 200:
                raise Invalid("unexpected HTTP status")
            blob = response.read(LIMIT + 1)
        phase = "archive validation"
        files = validate(blob)
        phase = "private file write"
        folder = Path("data/original")
        folder.mkdir(parents=True, exist_ok=True)
        for name, data in files.items():
            (folder / (name + ".json")).write_bytes(data)
        print("catalog-check archive validation passed")
        return 0
    except Invalid as error:
        category = str(error)
    except HTTPError as error:
        category = f"HTTP {error.code}"
    except (TimeoutError, URLError):
        category = "network TLS or timeout"
    except BadZipFile:
        category = "invalid ZIP"
    except Exception:
        category = phase + " failed"
    print("::error::catalog-check " + category)
    return 1


if __name__ == "__main__":
    sys.exit(main())
