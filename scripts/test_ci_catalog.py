import contextlib
import io
import os
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from zipfile import ZipFile

from ci_catalog import Invalid, main, normalize, validate


class CatalogTests(unittest.TestCase):
    def test_wrappers_preserve_signed_query(self):
        url = "https://example.invalid/a.zip?sig=a%2Bb&x=1"
        for raw in [url, '  "' + url + '"\r\n', "TWIGGY_DATASET_URL=" + url, "[zip](" + url + ")"]:
            self.assertEqual(normalize(raw), url)

    def test_bad_input(self):
        for raw in ["", "http://example.invalid", "https://a b", "https://u:p@example.invalid"]:
            with self.assertRaises(Invalid):
                normalize(raw)

    def test_layout_and_digest(self):
        for filename in ["../restaurants.json", "twiggy_genie_v1/restaurants.json"]:
            buffer = io.BytesIO()
            with ZipFile(buffer, "w") as archive:
                archive.writestr(filename, "wrong")
            with self.assertRaises(Invalid):
                validate(buffer.getvalue())

    @patch("ci_catalog.build_opener")
    def test_redaction(self, opener):
        out = io.StringIO()
        url = "https://example.invalid/private"
        opener.return_value.open.side_effect = HTTPError(url, 403, "private", {}, None)
        with patch.dict(os.environ, ARCHIVE=url), contextlib.redirect_stdout(out):
            self.assertEqual(main(), 1)
        self.assertEqual(out.getvalue().strip(), "::error::catalog-check HTTP 403")


if __name__ == "__main__":
    unittest.main()
