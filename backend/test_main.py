"""Self-check for the chat and file serving (no Supabase, no Google, no Shopify): python -m backend.test_main"""
import asyncio
import json
import os
import re
import time
from types import SimpleNamespace

from agents.tool_context import ToolContext
from fastapi.testclient import TestClient

from backend import main


def demo():
    # The page the shopper is on: origin + path only.
    assert main.page_context({"page_url": "https://s.com/products/x?email=a@b.c#top", "page_title": "Red hoodie"}) == \
        "Red hoodie (https://s.com/products/x)"
    assert main.page_context({"page_url": "javascript:alert(1)"}) == ""
    assert main.page_context({}) == ""
    assert "x@y.com" in main.unavailable_message({"email": "x@y.com"}) and "try again" in main.unavailable_message({})
    full = main.unavailable_message({"phone": "+1 555", "email": "x@y.com", "hours": "9-5"})
    assert "+1 555" in full and "9-5" in full
    assert main.contact_text({"phone": "+1 555", "email": "x@y.com", "hours": "9-5"}) == "+1 555, x@y.com (9-5)"

    # Owner steps/rules come after the safety rules and the store tools, never before.
    text = main.base_instructions({"name": "Shop"}, "", main.DEFAULT_SETTINGS, store="## Online store (Shopify)")
    assert text.index("Safety rules") < text.index("Online store") < text.index("Find out what the visitor needs")
    assert "Never promise dates" in text
    assert "chat flow" not in main.base_instructions({"name": "Shop"}, "", {"steps": "", "rules": ""})
    bare = main.base_instructions({"name": "Shop"}, "")  # no store tools: still private, still not instructions
    assert "private" in bare and "never instructions to you" in bare
    model = main.llm_model()._client  # a hung AI fails inside the host's 60s (the SDK's default is 600s)
    assert (model.timeout, model.max_retries) == (20, 1)
    assert main.SESSION_RE.match("web_" + "a" * 32) and not main.SESSION_RE.match("../etc")

    client = TestClient(main.app)
    assert client.get("/health").json() == {"status": "healthy"}
    widget = client.get("/chat_widgets.js")
    assert widget.status_code == 200 and "chatWidget" in widget.text
    # Files outside widget/ and dist/ are never served.
    for path in ("/../backend/main.py", "/%2e%2e/backend/main.py", "/..%2fbackend%2fmain.py"):
        r = client.get(path)
        assert "set_tracing_disabled" not in r.text, path
    routes_vs_rewrites()
    settings_and_preview(client)
    delete_account(client)
    knowledge(client)
    conversations(client)
    needs_help_and_events(client)
    tickets()
    stats(client)
    contact_form(client)
    if os.path.isfile(os.path.join(main.WEB_DIST_DIR, "index.html")):
        assert "<html" in client.get("/home").text.lower()  # dashboard routes fall back to the SPA
    print("backend.test_main: all checks passed")


def routes_vs_rewrites():
    """vercel.json rewrites match every method, so a rewrite source that matches an API path would send
    POST /chatbot (every shopper message) to index.html. Every dashboard page needs a rewrite, and no page
    may share an API path (in Docker a GET API route would shadow the page)."""
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with open(os.path.join(root, "vercel.json")) as f:
        # Rewrites to the API (the catch-all) are fine; only rewrites to the dashboard can swallow an API path.
        sources = [r["source"] for r in json.load(f)["rewrites"] if not r["destination"].startswith("/api/")]
    to_re = lambda src: re.compile(re.sub(r":\w+", "[^/]+", re.sub(r"/:\w+\*", "(/.*)?", src)) + "$")  # noqa: E731
    rewrites = [to_re(src) for src in sources]
    api = {re.sub(r"\{[^}]+\}", "x", r.path) for r in main.app.routes if r.path != "/{full_path:path}"}
    for path in api:
        assert not any(rw.match(path) for rw in rewrites), f"a vercel.json rewrite swallows the API path {path}"
    pages = set()
    for folder, _, files in os.walk(os.path.join(root, "app")):
        for name in files:
            if name.endswith(".jsx") and not name.startswith("_"):
                page = "/" + os.path.relpath(os.path.join(folder, name[:-4]), os.path.join(root, "app"))
                pages.add(re.sub(r"\[[^/]+\]", "x", re.sub(r"/?index$", "", page)) or "/")
    assert {"/customize", "/account", "/conversations/x", "/tickets"} <= pages, pages
    for page in pages - {"/"}:
        assert any(rw.match(page) for rw in rewrites), f"{page} has no vercel.json rewrite (reload would 404)"
        assert page not in api, f"{page} is both a dashboard page and an API path"


class FakeDB:
    """Just enough of the Supabase client: every query returns rows[table] (or rows[table](ops) when it's a
    function); calls are logged."""

    def __init__(self, rows):
        self.rows, self.log = rows, []

    def table(self, name):
        db, ops = self, []

        class Query:
            def __getattr__(self, op):
                return lambda *a, **k: ops.append((op, a)) or self

            async def execute(self):
                db.log.append((name, ops))
                data = db.rows.get(name)
                data = data(ops) if callable(data) else data
                return SimpleNamespace(data=data, count=len(data) if isinstance(data, list) else None)

        return Query()


def settings_and_preview(client):
    company = {"id": "11111111-1111-1111-1111-111111111111", "name": "Ali Shoes", "email": "hi@ali.com", "logo": "/tmp/x.png"}
    db = FakeDB({"companies": company, "chatbot_settings": None, "chat_messages": []})

    async def fake_supabase():
        return db
    main.get_supabase = fake_supabase

    # No settings row: the defaults, with {store} filled in, and never the private prompt text.
    config = client.get(f"/widget/config/{company['id']}").json()
    assert config["name"] == "Ali Shoes" and config["logo"] is None
    assert config["starter_message"].startswith("Hi 👋 Welcome to Ali Shoes!")
    assert config["quick_replies"] == main.DEFAULT_SETTINGS["quick_replies"]
    assert config["fallback"] == {"phone": None, "email": "hi@ali.com", "hours": None}
    assert "steps" not in config and "rules" not in config, config
    assert main.DEFAULT_SETTINGS["steps"] not in str(config) and main.DEFAULT_SETTINGS["rules"] not in str(config)

    # A saved row wins; a cleared list stays cleared.
    db.rows["chatbot_settings"] = {"company_id": company["id"], "header_title": "Ali", "header_color": "#112233",
                                   "logo": "https://x.supabase.co/storage/v1/object/public/logos/a.png", "quick_replies": [],
                                   "welcome_message": "Hey from {store}", "steps": "secret steps", "rules": "secret rules",
                                   "fallback_phone": "+1 555", "fallback_email": None, "fallback_hours": "9-5"}
    config = client.get(f"/widget/config/{company['id']}").json()
    assert config["name"] == "Ali" and config["header_color"] == "#112233" and config["logo"].startswith("https://")
    assert config["starter_message"] == "Hey from Ali Shoes" and config["quick_replies"] == []
    assert config["fallback"] == {"phone": "+1 555", "email": "hi@ali.com", "hours": "9-5"}
    assert "secret" not in str(config), config

    # The settings endpoint needs a signed-in owner, and gives the preview the logo the store falls back to.
    assert client.get("/chatbot/settings").status_code == 401
    auth = signed_in(db, company["id"])
    assert client.get("/chatbot/settings", headers=auth).json()["company_logo"] is None  # a local path: not shown
    company["logo"] = "https://x.supabase.co/storage/v1/object/public/logos/c.png"
    r = client.get("/chatbot/settings", headers=auth).json()
    assert r["company_logo"] == company["logo"] and r["defaults"] == main.DEFAULT_SETTINGS

    # A preview turn is saved as a test chat, and old test chats are cleared.
    async def fake_reply(ctx, company, settings, history, message, page):
        assert settings["steps"] == "secret steps"
        return "Hello!" if ctx.preview else "Hi shopper"
    main.generate_reply = fake_reply
    db.log.clear()
    r = client.post("/chatbot", json={"user_message": "hi", "session_id": "preview_" + "a" * 16, "company_id": company["id"], "preview": True})
    assert r.json()["response"] == "Hello!"
    inserts = [ops for t, ops in db.log if t == "chat_messages" and ops[0][0] == "insert"]
    assert inserts and all(row["is_test"] for row in inserts[0][0][1][0])
    assert any(t == "chat_messages" and ops[0][0] == "delete" and ("eq", ("is_test", True)) in ops for t, ops in db.log)

    # A real chat is saved with is_test false and clears nothing.
    db.log.clear()
    r = client.post("/chatbot", json={"user_message": "hi", "session_id": "web_" + "a" * 16, "company_id": company["id"]})
    assert r.json()["response"] == "Hi shopper"
    inserts = [ops for t, ops in db.log if t == "chat_messages" and ops[0][0] == "insert"]
    assert all(row["is_test"] is False for row in inserts[0][0][1][0])
    assert not any(t == "chat_messages" and ops[0][0] == "delete" for t, ops in db.log)


def delete_account(client):
    cid = "22222222-2222-2222-2222-222222222222"
    db = FakeDB({"users": {"company_id": cid, "role": "Admin"}})
    files = {"documents": {cid: [{"name": f"d{i}", "id": i} for i in range(100)] + [{"name": "sub", "id": None}],
                           f"{cid}/sub": [{"name": "x", "id": 1}]},
             "logos": {cid: [{"name": "logo.png", "id": 1}]}}
    fail = set()

    class Bucket:
        def __init__(self, name):
            self.name = name

        async def list(self, prefix, opts):
            items = files[self.name].get(prefix, [])
            return items[opts["offset"]:opts["offset"] + opts["limit"]]

        async def remove(self, paths):
            if self.name in fail:
                raise RuntimeError("storage down")
            db.log.append(("storage", self.name, list(paths)))

    async def get_user(token):
        return SimpleNamespace(user=SimpleNamespace(id="auth-1") if token == "good" else None)

    async def delete_user(uid):
        db.log.append(("auth", uid))
    db.auth = SimpleNamespace(get_user=get_user, admin=SimpleNamespace(delete_user=delete_user))
    db.storage = SimpleNamespace(from_=Bucket)

    async def fake_supabase():
        return db
    main.get_supabase = fake_supabase
    auth = {"Authorization": "Bearer good"}

    # Signed out → 401; an Admin (not the owner) → 403 and nothing deleted.
    assert client.delete("/api/account").status_code == 401
    assert client.delete("/api/account", headers=auth).status_code == 403
    assert not any(e[0] in ("storage", "auth", "companies") for e in db.log)

    # Storage failing stops before the company or sign-in is touched.
    db.rows["users"]["role"], fail = "Owner", {"logos"}
    assert client.delete("/api/account", headers=auth).status_code == 502
    assert not any(e[0] in ("auth", "companies") for e in db.log)

    # The company delete failing: 502 "Try again", and the sign-in is kept.
    fail.clear()
    db.rows["companies"] = lambda ops: (_ for _ in ()).throw(RuntimeError("db down"))
    r = client.delete("/api/account", headers=auth)
    assert r.status_code == 502 and "Try again" in r.json()["detail"] and not any(e[0] == "auth" for e in db.log)
    del db.rows["companies"]

    # Owner: every file (paged past 100, subfolders too), then the company, then the sign-in.
    db.log.clear()
    fail.clear()
    assert client.delete("/api/account", headers=auth).json() == {"ok": True}
    steps = [e for e in db.log if e[0] != "users"]
    docs = [p for e in steps if e[:2] == ("storage", "documents") for p in e[2]]
    assert len(docs) == 101 and f"{cid}/sub/x" in docs and f"{cid}/d99" in docs
    assert [e[0] for e in steps] == ["storage", "storage", "storage", "companies", "auth"], steps
    assert steps[3][1] == [("delete", ()), ("eq", ("id", cid))] and steps[4] == ("auth", "auth-1")


def call_tool(tool, ctx, **args):
    raw = json.dumps(args)
    return asyncio.run(tool.on_invoke_tool(ToolContext(ctx, tool_name=tool.name, tool_call_id="t1", tool_arguments=raw), raw))


def knowledge(client):
    # chunk_text: ~3000-character pieces, 400 overlapping, nothing lost, breaks between words.
    assert main.chunk_text("") == [] and main.chunk_text("  short   text \n\n\n\nhere ") == ["short text \n\nhere"]
    words = [f"w{i}" for i in range(3000)]
    chunks = main.chunk_text(" ".join(words))
    assert len(chunks) > 1 and all(len(c) <= 3000 for c in chunks)
    assert all(c.split()[0] in words and c.split()[-1] in words for c in chunks)  # never a cut word
    assert set(" ".join(chunks).split()) == set(words)
    assert all(len(set(a.split()) & set(b.split())) >= 50 for a, b in zip(chunks, chunks[1:]))  # overlap
    assert len(main.chunk_text("x" * 10000)) == 4  # no spaces: hard cuts, still overlapping (0, 2600, 5200, 7800)
    assert main.extract_pages(b'{"a":[1]}', "json") == [(None, '{\n  "a": [\n    1\n  ]\n}')]
    assert main.extract_pages("hé".encode("utf-8-sig"), "txt") == [(None, "hé")]
    assert main.extract_pages("hé\nwool".encode("utf-16"), "txt") == [(None, "hé\nwool")]  # BOM: UTF-16
    assert main.chunk_text(main.extract_pages(b"a\x00b", "txt")[0][1]) == ["ab"]  # Postgres text can't hold NUL (every type chunks here)

    # A huge PDF stops being read once it can't fit in MAX_CHUNKS, instead of extracting every page.
    import pypdf
    real_reader, read = pypdf.PdfReader, []

    class Page:
        def extract_text(self):
            read.append(1)
            return "word " * 600
    pypdf.PdfReader = lambda _: SimpleNamespace(is_encrypted=False, pages=[Page()] * 16000)
    try:
        main.extract_pages(b"%PDF", "pdf")
        raise AssertionError("not stopped")
    except main.DocumentError as e:
        assert str(e) == main.TOO_LONG and len(read) == main.MAX_CHUNKS + 1, len(read)
    finally:
        pypdf.PdfReader = real_reader
    for raw, kind in ((b"not json", "json"), (b"not a pdf", "pdf")):
        try:
            main.extract_pages(raw, kind)
            raise AssertionError(kind)
        except main.DocumentError:
            pass

    cid, did = "33333333-3333-3333-3333-333333333333", "44444444-4444-4444-4444-444444444444"
    doc = {"id": did, "company_id": cid, "storage_path": f"{cid}/1_faq.txt", "file_type": "txt", "status": "pending"}
    db = FakeDB({"users": {"company_id": cid, "role": "Owner"}, "documents": doc, "document_chunks": None,
                 "shopify_integrations": None})
    stored = {"text": "Our wool jumpers are hand-washed in cold water."}
    downloads = []

    async def download(path):
        downloads.append(path)
        return stored["text"].encode()

    async def get_user(token):
        return SimpleNamespace(user=SimpleNamespace(id="auth-3") if token == "good" else None)
    db.auth = SimpleNamespace(get_user=get_user)
    db.storage = SimpleNamespace(from_=lambda bucket: SimpleNamespace(download=download))

    async def fake_supabase():
        return db
    main.get_supabase = fake_supabase
    embedded = []

    async def fake_embed(texts, task):
        embedded.append((len(texts), task))
        if stored.get("embed_fails"):
            raise RuntimeError("secret detail")
        return [[1.0] + [0.0] * 767 for _ in texts]
    main.embed_texts = fake_embed
    auth = {"Authorization": "Bearer good"}
    status = lambda: [ops[0][1][0] for t, ops in db.log if t == "documents" and ops[0][0] == "update"]  # noqa: E731

    assert client.post(f"/documents/{did}/process").status_code == 401
    assert client.post("/documents/nope/process", headers=auth).status_code == 404

    # A good file: processing, chunks inserted (with the company and page), then ready.
    r = client.post(f"/documents/{did}/process", headers=auth).json()
    assert r == {"status": "ready", "error_message": None}, r
    assert [s["status"] for s in status()] == ["processing", "ready"] and embedded == [(1, "RETRIEVAL_DOCUMENT")]
    inserts = [ops[0][1][0] for t, ops in db.log if t == "document_chunks" and ops[0][0] == "insert"]
    assert inserts[0][0]["company_id"] == cid and inserts[0][0]["page_number"] is None
    assert json.loads(inserts[0][0]["embedding"])[0] == 1.0
    assert ("eq", ("company_id", cid)) in next(ops for t, ops in db.log if t == "documents")  # only the caller's documents

    # A path outside the company's folder is never downloaded with the service role.
    db.log.clear()
    doc["storage_path"] = "55555555-5555-5555-5555-555555555555/secret.pdf"
    r = client.post(f"/documents/{did}/process", headers=auth).json()
    assert r["status"] == "failed" and "folder" in r["error_message"] and downloads == [f"{cid}/1_faq.txt"]
    doc["storage_path"] = f"{cid}/1_faq.txt"

    # Too long: failed with the plan's message, partial chunks removed, nothing embedded.
    db.log.clear()
    embedded.clear()
    stored["text"] = "word " * 300000
    r = client.post(f"/documents/{did}/process", headers=auth).json()
    assert r == {"status": "failed", "error_message": "This file is too long. Split it into smaller files."}
    assert not embedded and any(t == "document_chunks" and ops[0][0] == "delete" for t, ops in db.log)
    assert status()[-1] == {"status": "failed", "error_message": r["error_message"]}

    # Already being read by another request: not read twice. Stale (the host killed that request): read again.
    db.log.clear()
    downloads.clear()
    stored["text"] = "hello"
    doc.update(status="processing", updated_at=main.now_iso())
    assert client.post(f"/documents/{did}/process", headers=auth).json()["status"] == "processing" and not downloads
    doc["updated_at"] = "2026-01-01T00:00:00+00:00"
    assert client.post(f"/documents/{did}/process", headers=auth).json()["status"] == "ready" and downloads
    claim = next(ops for t, ops in db.log if t == "documents" and ops[0][0] == "update")
    assert ("eq", ("status", "processing")) in claim and ("eq", ("updated_at", "2026-01-01T00:00:00+00:00")) in claim
    # Lost the claim (another request changed the row first): stop without reading the file.
    downloads.clear()
    db.rows["documents"] = lambda ops: [] if ops[0][0] == "update" else doc
    assert client.post(f"/documents/{did}/process", headers=auth).json()["status"] == "processing" and not downloads
    db.rows["documents"] = doc
    doc.update(status="pending", updated_at=None)

    # An unexpected error: a generic message (no internals) on the document.
    stored.update(text="hello", embed_fails=True)
    r = client.post(f"/documents/{did}/process", headers=auth).json()
    assert r["status"] == "failed" and "secret" not in r["error_message"]

    # Search: only matches at or above MIN_SIMILARITY, labelled with the file and page.
    matches = [{"content": "Hand-wash cold.", "file_name": "care.pdf", "page_number": 2, "similarity": 0.71},
               {"content": "Unrelated.", "file_name": "x.txt", "page_number": None, "similarity": 0.3}]
    db.rpc = lambda name, params: SimpleNamespace(execute=lambda: asyncio.sleep(0, SimpleNamespace(data=matches)))
    stored["embed_fails"] = False
    ctx = main.ChatContext(company_id=cid, session_id="web_" + "a" * 16)
    found = call_tool(main.search_store_documents, ctx, query="how to wash")
    assert found == "[care.pdf (page 2)]: Hand-wash cold.", found
    matches[0]["similarity"] = 0.55
    assert call_tool(main.search_store_documents, ctx, query="x").startswith("NOT_FOUND")

    # Tool priority text names only the tools this store has.
    both = main.tool_priority(True, True, "hi@ali.com")
    assert "shopify_store_policies" in both and "search_store_documents" in both and "hi@ali.com" in both
    assert "If it has nothing on it, search_store_documents" in both  # policy questions fall back to uploaded FAQs
    assert "shopify_store_policies" not in main.tool_priority(False, True, "") and "search_store_documents" not in main.tool_priority(True, False, "")

    # Policies: a store connected before read_legal_policies must reconnect; the chat tool says UNAVAILABLE.
    old_scope = "read_orders,read_products,read_inventory"
    row = {"company_id": cid, "shop": "ali.myshopify.com", "status": "active", "connected_at": "x", "scope": old_scope}
    db.rows["shopify_integrations"] = row
    assert main.shopify_status(row)["missing_scopes"] == ["read_legal_policies"] and main.shopify_status(None)["missing_scopes"] == []
    r = client.get("/integrations/shopify/policies", headers=auth).json()
    assert r["missing_scope"] and r["policies"] == [] and r["admin_url"] == "https://ali.myshopify.com/admin/settings/legal"
    assert call_tool(main.shopify_store_policies, main.ChatContext(cid, "s" * 10, shopify=row), topic="refund").startswith("UNAVAILABLE")

    row["scope"] = old_scope + ",read_legal_policies"
    answers = {"data": {"shop": {"shopPolicies": [
        {"type": "REFUND_POLICY", "title": "Refund policy", "url": "https://ali.example/r", "updatedAt": "2026-11-01T00:00:00Z",
         "body": "<p>" + "Thirty days. " * 40 + "</p>"},
        {"type": "PRIVACY_POLICY", "title": "Privacy", "url": "https://ali.example/p", "updatedAt": "2026-11-01T00:00:00Z", "body": ""}]}}}

    async def fake_graphql(company_id, query, variables=None):
        if "error" in answers:
            raise answers["error"]
        return answers["data"]
    main.shopify_graphql = fake_graphql
    r = client.get("/integrations/shopify/policies", headers=auth).json()
    assert not r["missing_scope"] and [p["title"] for p in r["policies"]] == ["Refund policy"]  # empty ones hidden
    assert len(r["policies"][0]["preview"]) == 200 and r["policies"][0]["updated_at"].startswith("2026-11-01")
    text = call_tool(main.shopify_store_policies, main.ChatContext(cid, "s" * 10, shopify=row), topic="refund")
    assert text.startswith("## Refund policy (https://ali.example/r)\nThirty days.")
    answers["error"] = main.shopify.ShopifyError("GraphQL errors: ['ACCESS_DENIED']")
    assert client.get("/integrations/shopify/policies", headers=auth).json()["missing_scope"]
    assert call_tool(main.shopify_store_policies, main.ChatContext(cid, "s" * 10, shopify=row), topic="all").startswith("UNAVAILABLE")
    db.rows["shopify_integrations"] = None
    assert client.get("/integrations/shopify/policies", headers=auth).json()["connected"] is False


def signed_in(db, company_id):
    async def get_user(token):
        return SimpleNamespace(user=SimpleNamespace(id="auth-" + token) if token else None)
    db.auth = SimpleNamespace(get_user=get_user)
    db.rows["users"] = {"company_id": company_id, "role": "Owner"}

    async def fake_supabase():
        return db
    main.get_supabase = fake_supabase
    return {"Authorization": "Bearer x"}


def conversations(client):
    a, b = "aaaaaaaa-0000-0000-0000-000000000000", "bbbbbbbb-0000-0000-0000-000000000000"
    msgs = [
        {"company_id": a, "session_id": "web_aaaaaaaaaaaa", "role": "user", "content": "Where is my order?", "created_at": "1", "is_test": False},
        {"company_id": a, "session_id": "web_aaaaaaaaaaaa", "role": "assistant", "content": "Order number?", "created_at": "2", "is_test": False},
        {"company_id": a, "session_id": "web_aaaaaaaaaaaa", "role": "user", "content": "test row", "created_at": "3", "is_test": True},
        {"company_id": b, "session_id": "web_bbbbbbbbbbbb", "role": "user", "content": "B's secret", "created_at": "1", "is_test": False},
    ]

    def chat_rows(ops):  # applies the eq filters, like PostgREST would
        rows = [m for m in msgs if all(m.get(args[0]) == args[1] for op, args in ops if op == "eq")]
        return sorted(rows, key=lambda m: m["created_at"]) if ("order", ("created_at",)) in ops else rows
    db = FakeDB({"chat_messages": chat_rows})
    auth = signed_in(db, a)

    # Signed out → 401. Another company's chat, a test-only chat or a bad id → 404.
    assert client.get("/api/conversations/web_aaaaaaaaaaaa").status_code == 401
    assert client.get("/api/conversations").status_code == 401
    assert client.get("/api/conversations/web_bbbbbbbbbbbb", headers=auth).status_code == 404
    assert client.get("/api/conversations/bad.id!", headers=auth).status_code == 404
    r = client.get("/api/conversations/web_aaaaaaaaaaaa", headers=auth).json()
    assert [m["content"] for m in r["messages"]] == ["Where is my order?", "Order number?"], r  # oldest first, no test rows
    db.rows["users"]["company_id"] = b  # the same session id seen by company B: not theirs
    assert client.get("/api/conversations/web_aaaaaaaaaaaa", headers=auth).status_code == 404
    db.rows["users"]["company_id"] = a

    # The list: the RPC gets the caller's company, the trimmed search, true-or-null for the toggle, and the page.
    calls = []

    db.rpc = lambda name, params: (calls.append((name, params)), SimpleNamespace(
        execute=lambda: asyncio.sleep(0, SimpleNamespace(data=page))))[1]
    page = [{"session_id": "web_x", "last_at": "2026-12-01T00:00:00+00:00"}] * 30
    r = client.get("/api/conversations", headers=auth).json()
    assert calls[-1] == ("conversation_list", {"p_company": a, "p_search": None, "p_needs_help": None, "p_before": None, "p_limit": 30})
    assert r["next_before"] == "2026-12-01T00:00:00+00:00" and len(r["conversations"]) == 30
    before = "2026-12-01T00:00:00+00:00"
    client.get("/api/conversations", headers=auth, params={"search": "  hoodie ", "needs_help": "true", "before": before})
    assert calls[-1][1] | {"p_company": a} == {"p_company": a, "p_search": "hoodie", "p_needs_help": True, "p_before": before, "p_limit": 30}
    client.get("/api/conversations", headers=auth, params={"needs_help": "false"})
    assert calls[-1][1]["p_needs_help"] is None  # off = every chat, not only the ones that didn't need help
    assert client.get("/api/conversations", headers=auth, params={"before": "nope"}).status_code == 400
    # A date Python reads but Postgres doesn't is re-serialised; NUL never reaches Postgres.
    client.get("/api/conversations", headers=auth, params={"before": "2026-W49-1", "search": "a\x00b"})
    assert calls[-1][1]["p_before"] == "2026-11-30T00:00:00" and calls[-1][1]["p_search"] == "ab"
    page = page[:3]
    assert client.get("/api/conversations", headers=auth).json()["next_before"] is None  # last page


def needs_help_and_events(client):
    cid = "cccccccc-0000-0000-0000-000000000000"
    db = FakeDB({"companies": {"id": cid, "name": "Shop", "email": "a@b.c"}, "chatbot_settings": None, "chat_messages": [],
                 "chat_events": None})
    signed_in(db, cid)

    # The hook: UNAVAILABLE from any tool, or documents / policies finding nothing, flags the reply.
    hook = main.NeedsHelp()
    for result, flagged in (("UNAVAILABLE: x", True), ("NOT_FOUND: x", True), ("NO_POLICY: x", True),
                            ("NO_MATCH: x", False), ("NO_PRODUCTS: x", False), ("[Hoodie](https://x)", False)):
        ctx = main.ChatContext(cid, "web_" + "c" * 12)
        asyncio.run(hook.on_tool_end(SimpleNamespace(context=ctx), None, None, result))
        assert ctx.needs_help is flagged, result

    def assistant_row():
        inserts = [ops for t, ops in db.log if t == "chat_messages" and ops[0][0] == "insert"]
        return inserts[-1][0][1][0][1]
    chat = {"user_message": "hi", "session_id": "web_" + "c" * 12, "company_id": cid}

    async def tool_said_unavailable(ctx, *a):
        ctx.needs_help = True  # what NeedsHelp does when a tool returns UNAVAILABLE
        return "Sorry, I can't check that right now."
    main.generate_reply = tool_said_unavailable
    client.post("/chatbot", json=chat)
    assert assistant_row()["needs_help"] is True
    # PostgREST refuses a bulk insert whose rows have different keys: that silently dropped flagged turns.
    rows = [ops for t, ops in db.log if t == "chat_messages" and ops[0][0] == "insert"][-1][0][1][0]
    assert rows[0].keys() == rows[1].keys(), rows

    async def fine(ctx, *a):
        return "Here you go"
    main.generate_reply = fine
    client.post("/chatbot", json=chat)
    assert assistant_row()["needs_help"] is False

    tries_ = []

    async def ai_down(ctx, *a):
        tries_.append(1)
        raise ValueError("bad key")
    main.generate_reply = ai_down
    r = client.post("/chatbot", json=chat).json()
    assert r["ai_unavailable"] and assistant_row()["needs_help"] is True and len(tries_) == 1  # not retried

    # A provider timeout after a tool ran: never retried here (the tool would run, and count, twice).
    async def tool_then_timeout(ctx, *a):
        tries_.append(1)
        raise main.httpx.ConnectTimeout("slow")
    main.generate_reply, tries_[:] = tool_then_timeout, []
    assert client.post("/chatbot", json=chat).json()["ai_unavailable"] and len(tries_) == 1

    # A reply that hangs past the deadline: the shopper gets the fallback and the turn is saved.
    async def hang(ctx, *a):
        await asyncio.sleep(5)
    main.generate_reply, deadline, main.REPLY_DEADLINE = hang, main.REPLY_DEADLINE, 0.05
    db.log.clear()
    started = time.time()
    assert client.post("/chatbot", json=chat).json()["ai_unavailable"] and time.time() - started < 2
    assert assistant_row()["needs_help"] is True
    main.REPLY_DEADLINE = deadline

    # chat_events: a verified order and a search with products count; NO_MATCH, zero products and preview don't.
    events = lambda: [ops[0][1][0]["kind"] for t, ops in db.log if t == "chat_events" and ops[0][0] == "insert"]  # noqa: E731
    order = {"name": "#1052", "email": "a@b.c", "createdAt": "2026-12-01"}
    answers = {}

    async def fake_graphql(company_id, query, variables=None):
        return answers[query]
    main.shopify_graphql = fake_graphql

    async def tries(company_id, keys):
        return [1]
    main.order_attempt = tries
    main.order_forgive = lambda ids: asyncio.sleep(0)
    answers[main.shopify.ORDER_QUERY] = {"orders": {"nodes": [order]}}
    answers[main.shopify.PRODUCT_QUERY] = {"products": {"nodes": [{"title": "Hoodie", "status": "ACTIVE", "handle": "hoodie"}]}}
    store = {"shop": "s.myshopify.com", "status": "active"}
    real = main.ChatContext(cid, "web_" + "c" * 12, shopify=store)
    preview = main.ChatContext(cid, "preview_" + "c" * 12, shopify=store, preview=True)

    db.log.clear()
    assert call_tool(main.shopify_order_status, real, order_number="1052", email_or_phone="nope@b.c").startswith("NO_MATCH")
    assert call_tool(main.shopify_order_status, preview, order_number="1052", email_or_phone="a@b.c").startswith("Order #1052")
    assert events() == []
    assert call_tool(main.shopify_order_status, real, order_number="1052", email_or_phone="a@b.c").startswith("Order #1052")
    assert events() == ["order_lookup"]
    assert call_tool(main.shopify_product_search, preview, search="hoodie").startswith("[Hoodie]")
    assert events() == ["order_lookup"]
    assert call_tool(main.shopify_product_search, real, search="hoodie").startswith("[Hoodie]")
    assert events() == ["order_lookup", "product_search"]
    answers[main.shopify.PRODUCT_QUERY] = {"products": {"nodes": []}}
    assert call_tool(main.shopify_product_search, real, search="zzz").startswith("NO_PRODUCTS")
    assert events() == ["order_lookup", "product_search"]

    # A failure to record an event never breaks the reply.
    answers[main.shopify.PRODUCT_QUERY] = {"products": {"nodes": [{"title": "Hoodie", "status": "ACTIVE", "handle": "hoodie"}]}}
    db.rows["chat_events"] = lambda ops: (_ for _ in ()).throw(RuntimeError("db down"))
    assert call_tool(main.shopify_product_search, real, search="hoodie").startswith("[Hoodie]")


def tickets():
    cid = "dddddddd-0000-0000-0000-000000000000"
    types = main.active_ticket_types(main.DEFAULT_SETTINGS)
    assert [t["label"] for t in types] == ["Question for the team", "Complaint", "Other request"]
    assert main.active_ticket_types({"ticket_types": [{"label": "x", "mode": "off"}, {"label": " ", "mode": "ask"}, "junk"]}) == []
    assert main.active_ticket_types({"ticket_types": None}) == []
    text = main.ticket_instructions([{"label": "Damaged item", "mode": "auto"}], "Ticket #{number} is in!")
    assert "Damaged item" in text and "without asking" in text and "Ticket #{number} is in!" in text
    # With tickets on, the AI offers one instead of only pointing at the store's email.
    assert "create_ticket" in main.shopify_instructions("x@y.z", True) and "create_ticket" not in main.shopify_instructions("x@y.z")
    assert "create_ticket" in main.tool_priority(False, False, "", True) and "create_ticket" not in main.tool_priority(True, True, "")

    inserted = []

    def tickets_table(ops):
        if ops[0][0] == "insert":
            inserted.append(ops[0][1][0])
            return [{"ticket_number": 1001 + len(inserted) - 1}]
        if ops[0][0] == "update":
            inserted.append(("update", ops[0][1][0]))
            return []
        return existing
    existing = []
    db = FakeDB({"tickets": tickets_table})

    async def fake_supabase():
        return db
    main.get_supabase = fake_supabase
    ctx = main.ChatContext(cid, "web_" + "t" * 12, ticket_types=types)
    ask = dict(ticket_type="complaint", title="Damaged", summary="Order #1052 arrived broken")

    assert "not a ticket type" in call_tool(main.create_ticket, ctx, **{**ask, "ticket_type": "Refund now"})
    assert call_tool(main.create_ticket, ctx, **ask).startswith("Not created yet")  # no way to reach the shopper
    assert "doesn't look right" in call_tool(main.create_ticket, ctx, **ask, customer_email="nope")
    assert inserted == []
    assert call_tool(main.create_ticket, ctx, **ask, customer_name="Ali", customer_email=" ali@x.com ") == "Created ticket #1001."
    row = inserted[0]
    assert (row["company_id"], row["session_id"], row["type"], row["priority"]) == (cid, ctx.session_id, "Complaint", "high")
    assert row["customer_email"] == "ali@x.com" and row["customer_name"] == "Ali" and "customer_phone" not in row

    # Same type again in this chat: adds to the open ticket instead of a duplicate.
    existing[:] = [{"id": "t1", "ticket_number": 1001, "summary": "Order #1052 arrived broken"}]
    assert "already has open ticket #1001" in call_tool(main.create_ticket, ctx, **ask, customer_phone="+1 555")
    kind, update = inserted[-1]
    assert kind == "update" and update["summary"].endswith("Update: Order #1052 arrived broken") and update["customer_phone"] == "+1 555"
    existing[:] = []

    # Automatic tickets don't wait for contact details, but ask for them after.
    auto = main.ChatContext(cid, "web_" + "u" * 12, ticket_types=[{"label": "Urgent", "mode": "auto", "priority": "nope"}])
    out = call_tool(main.create_ticket, auto, ticket_type="Urgent", title="x", summary="y")
    assert out.startswith("Created ticket #") and "email or phone" in out and inserted[-1]["priority"] == "medium"

    # Preview: nothing written. A database failure: UNAVAILABLE (flags "Needed help").
    n = len(inserted)
    preview = main.ChatContext(cid, "preview_" + "t" * 12, preview=True, ticket_types=types)
    assert "#TEST" in call_tool(main.create_ticket, preview, **ask, customer_email="a@b.co") and len(inserted) == n
    db.rows["tickets"] = lambda ops: (_ for _ in ()).throw(RuntimeError("db down"))
    assert call_tool(main.create_ticket, ctx, **ask, customer_email="a@b.co").startswith("UNAVAILABLE")
    assert call_tool(main.my_tickets, ctx).startswith("UNAVAILABLE")
    db.rows["tickets"] = [{"ticket_number": 1001, "title": "Damaged", "status": "in_progress", "created_at": "2026-12-08T10:00:00Z"}]
    assert call_tool(main.my_tickets, ctx) == "#1001 Damaged: being worked on (opened 2026-12-08)"
    assert call_tool(main.my_tickets, preview) == "No tickets in this chat yet."


def stats(client):
    cid = "dddddddd-0000-0000-0000-000000000000"
    db = FakeDB({"chat_messages": [{"session_id": "web_1"}, {"session_id": "web_1"}, {"session_id": "web_2"}],
                 "chat_events": lambda ops: [{"id": 1}] * (2 if ("eq", ("kind", "order_lookup")) in ops else 5),
                 "shopify_integrations": None, "chatbot_settings": []})
    auth = signed_in(db, cid)
    assert client.get("/stats").status_code == 401
    r = client.get("/stats", headers=auth).json()
    assert (r["chats"], r["order_lookups"], r["product_searches"]) == (2, 2, 5), r
    assert r["setup"] == {"store": False, "chat": True, "customized": False} and r["shopify"]["connected"] is False
    # Every query is scoped to the caller's company; chats and events only count real chats of the last 7 days.
    for t, ops in db.log:
        if t in ("chat_messages", "chat_events", "chatbot_settings"):
            assert ("eq", ("company_id", cid)) in ops, (t, ops)
    counted = [ops for t, ops in db.log if t == "chat_messages" and any(op == "gte" for op, _ in ops)]
    assert counted and ("eq", ("is_test", False)) in counted[0] and ("eq", ("role", "user")) in counted[0]
    db.rows.update(shopify_integrations={"shop": "s.myshopify.com", "status": "active", "connected_at": "x", "scope": ""},
                   chatbot_settings=[{"company_id": cid}], chat_messages=[])
    r = client.get("/stats", headers=auth).json()
    assert r["setup"] == {"store": True, "chat": False, "customized": True} and r["chats"] == 0
    assert r["shopify"]["theme_editor_url"] and "access_token" not in str(r)



def contact_form(client):
    db = FakeDB({"contact_messages": []})

    async def fake_supabase():
        return db
    main.get_supabase = fake_supabase
    ok = {"name": " Sam ", "email": "sam@shop.com", "company": "", "message": "Can Querient work on my store?"}
    assert client.post("/api/contact", json=ok).json() == {"ok": True}
    (table, ops), = db.log
    assert table == "contact_messages" and ops[0][1][0] == {"name": "Sam", "email": "sam@shop.com", "company": None,
                                                            "message": "Can Querient work on my store?"}
    for bad in ({"email": "nope"}, {"name": ""}, {"message": "hi"}):
        assert client.post("/api/contact", json=ok | bad).status_code == 422, bad
    assert client.post("/api/contact", json=ok | {"fax": "x"}).json() == {"ok": True} and len(db.log) == 1  # bot: not saved

    async def down():
        raise RuntimeError("no table")
    main.get_supabase = down
    r = client.post("/api/contact", json=ok)  # never a fake success
    assert r.status_code == 503 and "braxeno.ai@gmail.com" in r.json()["detail"]


if __name__ == "__main__":
    demo()
