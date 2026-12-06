"""Self-check for the chat and file serving (no Supabase, no Google, no Shopify): python -m backend.test_main"""
import os

from fastapi.testclient import TestClient

from backend import main


def demo():
    # The page the shopper is on: origin + path only.
    assert main.page_context({"page_url": "https://s.com/products/x?email=a@b.c#top", "page_title": "Red hoodie"}) == \
        "Red hoodie (https://s.com/products/x)"
    assert main.page_context({"page_url": "javascript:alert(1)"}) == ""
    assert main.page_context({}) == ""
    assert "x@y.com" in main.unavailable_message("x@y.com") and "try again" in main.unavailable_message("")
    assert main.SESSION_RE.match("web_" + "a" * 32) and not main.SESSION_RE.match("../etc")

    client = TestClient(main.app)
    assert client.get("/health").json() == {"status": "healthy"}
    widget = client.get("/chat_widgets.js")
    assert widget.status_code == 200 and "chatWidget" in widget.text
    # Files outside widget/ and dist/ are never served.
    for path in ("/../backend/main.py", "/%2e%2e/backend/main.py", "/..%2fbackend%2fmain.py"):
        r = client.get(path)
        assert "set_tracing_disabled" not in r.text, path
    if os.path.isfile(os.path.join(main.WEB_DIST_DIR, "index.html")):
        assert "<html" in client.get("/home").text.lower()  # dashboard routes fall back to the SPA
    print("backend.test_main: all checks passed")


if __name__ == "__main__":
    demo()
