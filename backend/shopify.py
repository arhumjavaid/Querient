"""Shopify app plumbing: OAuth (authorization code grant, expiring offline tokens), HMAC checks, Admin
GraphQL calls and the text the AI gets back. No FastAPI or Supabase here: main.py owns the routes,
the database and the AI tools. The whole flow and setup: README.md."""
import base64
import hashlib
import hmac
import json
import os
import re
import time
from html.parser import HTMLParser
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx

SCOPES = "read_orders,read_products,read_inventory,read_legal_policies"
EMBED_HANDLE = "chat-embed"  # shopify/extensions/chat-embed/blocks/chat-embed.liquid
# Avoid namespaces that start with "shopify" — Shopify treats those as reserved and metafieldsSet fails.
METAFIELD_NAMESPACE, METAFIELD_KEY = "querient", "company_id"
STATE_MINUTES = 10
TIMEOUT = 15
LOW_STOCK = 5
SHOP_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$")


class ShopifyError(Exception):
    """Shopify didn't answer usefully (down, busy, unexpected reply)."""


class ShopifyAuthError(ShopifyError):
    """Shopify refused our token or refresh token: the store must reconnect."""


# Read at call time: main.py loads .env after its imports.
def api_key() -> str:
    return os.environ.get("SHOPIFY_API_KEY", "")


def _secret() -> bytes:
    return os.environ.get("SHOPIFY_API_SECRET", "").encode()


def api_version() -> str:
    return os.environ.get("SHOPIFY_API_VERSION", "2026-10")


def app_url() -> str:
    return os.environ.get("SHOPIFY_APP_URL", "").rstrip("/")


def configured() -> bool:
    return bool(api_key() and _secret() and app_url())


def redirect_uri() -> str:
    return f"{app_url()}/integrations/shopify/callback"


def normalize_shop(raw) -> str | None:
    """"ali-shoes", "ali-shoes.myshopify.com", a store link or an admin link -> "ali-shoes.myshopify.com", else None."""
    s = str(raw or "").strip().lower()
    s = re.sub(r"^https?://", "", s)
    admin = re.match(r"^admin\.shopify\.com/store/([a-z0-9][a-z0-9-]*)", s)
    s = f"{admin.group(1)}.myshopify.com" if admin else re.split(r"[/?#]", s, maxsplit=1)[0]
    if s and "." not in s:
        s += ".myshopify.com"
    return s if SHOP_RE.match(s) else None


def theme_editor_url(shop: str) -> str:
    return f"https://{shop}/admin/themes/current/editor?context=apps&activateAppId={api_key()}/{EMBED_HANDLE}"


# ---------------------------------------------------------------------------
# OAuth
# ---------------------------------------------------------------------------

def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _sign(text: str) -> str:
    return hmac.new(_secret(), text.encode(), hashlib.sha256).hexdigest()


def verifier_hash(verifier: str) -> str | None:
    """The dashboard keeps a random verifier in the browser that started the connection and sends only its hash
    to /start; /finish must show the verifier itself, so a leaked finish link is useless anywhere else."""
    v = str(verifier or "")
    return hashlib.sha256(v.encode()).hexdigest() if 32 <= len(v) <= 128 else None


def valid_hash(value) -> bool:
    return isinstance(value, str) and bool(re.fullmatch(r"[0-9a-f]{64}", value))


def sign_state(company_id: str, shop: str, v_hash: str, now: float | None = None) -> str:
    """The OAuth state: which company started it, for which store, from which browser (verifier hash), until
    when. Signed with the app secret."""
    payload = _b64(json.dumps({"c": company_id, "s": shop, "v": v_hash, "e": int((now or time.time()) + STATE_MINUTES * 60)},
                              separators=(",", ":")).encode())
    return f"{payload}.{_sign(payload)}"


def read_state(state: str, now: float | None = None) -> dict | None:
    """{"c": company_id, "s": shop, "v": verifier hash} for a state we signed that hasn't expired, else None."""
    payload, _, sig = str(state or "").partition(".")
    if not payload or not sig or not hmac.compare_digest(_sign(payload), sig):
        return None
    try:
        data = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    except ValueError:
        return None
    if not isinstance(data, dict) or not isinstance(data.get("e"), int) or data["e"] < (now or time.time()):
        return None
    if not isinstance(data.get("c"), str) or not isinstance(data.get("s"), str) or not valid_hash(data.get("v")):
        return None
    return data


def authorize_url(shop: str, state: str) -> str:
    query = urlencode({"client_id": api_key(), "scope": SCOPES, "redirect_uri": redirect_uri(), "state": state})
    return f"https://{shop}/admin/oauth/authorize?{query}"


def valid_query_hmac(params: dict) -> bool:
    """Shopify signs the query of every redirect to us: all parameters but hmac, sorted, as k=v joined by &."""
    given = params.get("hmac") or ""
    if not given or not _secret():
        return False
    message = "&".join(f"{k}={v}" for k, v in sorted(params.items()) if k not in ("hmac", "signature"))
    return hmac.compare_digest(_sign(message), given)


def valid_webhook_hmac(raw_body: bytes, header: str | None) -> bool:
    if not header or not _secret():
        return False
    digest = base64.b64encode(hmac.new(_secret(), raw_body, hashlib.sha256).digest()).decode()
    return hmac.compare_digest(digest, header)


def fresh_timestamp(value, now: float | None = None, max_age: int = 3600) -> bool:
    try:
        return abs((now or time.time()) - int(value)) <= max_age
    except (TypeError, ValueError):
        return False


def token_fields(data: dict, now: datetime | None = None) -> dict:
    """The columns we store from a token response (exchange or refresh)."""
    now = now or datetime.now(timezone.utc)

    def at(seconds):
        return (now + timedelta(seconds=int(seconds))).isoformat() if seconds else None

    if not data.get("access_token"):
        raise ShopifyError("no access token in Shopify's answer")
    return {
        "access_token": data["access_token"],
        "refresh_token": data.get("refresh_token"),
        "access_expires_at": at(data.get("expires_in")),
        "refresh_expires_at": at(data.get("refresh_token_expires_in")),
        "scope": data.get("scope", ""),
    }


def missing_scopes(granted: str) -> list[str]:
    have = set(filter(None, (granted or "").split(",")))
    return [s for s in SCOPES.split(",") if s not in have and not (s.startswith("read_") and f"write_{s[5:]}" in have)]


async def _token_request(shop: str, form: dict) -> dict:
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            r = await client.post(f"https://{shop}/admin/oauth/access_token",
                                  data={"client_id": api_key(), "client_secret": _secret().decode(), **form},
                                  headers={"Accept": "application/json"})
    except httpx.HTTPError as e:
        raise ShopifyError(f"token request failed: {type(e).__name__}") from e
    if r.status_code in (400, 401, 403):
        raise ShopifyAuthError(f"Shopify refused the token request ({r.status_code})")
    if r.status_code != 200:
        raise ShopifyError(f"token request returned {r.status_code}")
    try:
        return token_fields(r.json())
    except ValueError as e:
        raise ShopifyError("token response wasn't JSON") from e


async def exchange_code(shop: str, code: str) -> dict:
    tokens = await _token_request(shop, {"code": code, "expiring": "1"})
    missing = missing_scopes(tokens["scope"])
    if missing:
        raise ShopifyAuthError(f"missing scopes: {', '.join(missing)}")
    return tokens


async def refresh(shop: str, refresh_token: str) -> dict:
    """A new token pair. Every refresh rotates the refresh token: store both."""
    return await _token_request(shop, {"grant_type": "refresh_token", "refresh_token": refresh_token})


def needs_refresh(row: dict, now: datetime | None = None) -> bool:
    exp = row.get("access_expires_at")
    if not exp:
        return False  # a non-expiring token (custom apps made before December 2026)
    return datetime.fromisoformat(str(exp).replace("Z", "+00:00")) <= (now or datetime.now(timezone.utc)) + timedelta(seconds=60)


# ---------------------------------------------------------------------------
# Admin GraphQL
# ---------------------------------------------------------------------------

async def graphql(shop: str, token: str, query: str, variables: dict | None = None) -> dict:
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            r = await client.post(f"https://{shop}/admin/api/{api_version()}/graphql.json",
                                  json={"query": query, "variables": variables or {}},
                                  headers={"X-Shopify-Access-Token": token, "Accept": "application/json"})
    except httpx.HTTPError as e:
        raise ShopifyError(f"GraphQL request failed: {type(e).__name__}") from e
    if r.status_code in (401, 403):
        raise ShopifyAuthError(f"Shopify refused the token ({r.status_code})")
    if r.status_code != 200:
        raise ShopifyError(f"GraphQL returned {r.status_code}")
    try:
        body = r.json()
    except ValueError as e:
        raise ShopifyError("GraphQL response wasn't JSON") from e
    errors = body.get("errors") or []
    if errors:
        # Not a reconnect: ACCESS_DENIED here usually means one field (e.g. order email before protected
        # customer data access is approved). Keep messages so finish/logs show the real Shopify reason.
        bits = []
        for e in errors:
            if not isinstance(e, dict):
                continue
            code = (e.get("extensions") or {}).get("code")
            msg = e.get("message") or ""
            bits.append(f"{code}: {msg}" if code else msg)
        raise ShopifyError(f"GraphQL errors: {bits or errors}")
    return body.get("data") or {}


async def set_company_metafield(shop: str, token: str, company_id: str) -> None:
    """Saves the company id in an app-data metafield, which only our app can write. The chat embed reads it,
    so the store owner never copies an id into their theme."""
    data = await graphql(shop, token, "{ currentAppInstallation { id } }")
    owner = ((data.get("currentAppInstallation") or {}).get("id"))
    if not owner:
        raise ShopifyError("no app installation id")
    result = await graphql(shop, token, """
        mutation($m: [MetafieldsSetInput!]!) {
          metafieldsSet(metafields: $m) { metafields { id namespace key } userErrors { field message code } }
        }""",
        {"m": [{"ownerId": owner, "namespace": METAFIELD_NAMESPACE, "key": METAFIELD_KEY,
                "type": "single_line_text_field", "value": str(company_id)}]})
    payload = result.get("metafieldsSet") or {}
    errors = payload.get("userErrors") or []
    if errors:
        raise ShopifyError(f"metafieldsSet: {errors}")
    if not payload.get("metafields"):
        raise ShopifyError("metafieldsSet returned no metafield")


async def uninstall(shop: str, token: str) -> None:
    """Removes our app from the store (Disconnect in the dashboard). Shopify then sends app/uninstalled."""
    result = await graphql(shop, token, "mutation { appUninstall { userErrors { field message } } }")
    errors = (result.get("appUninstall") or {}).get("userErrors")
    if errors:
        raise ShopifyError(f"appUninstall: {errors}")


# ---------------------------------------------------------------------------
# Orders and products, as the AI sees them
# ---------------------------------------------------------------------------

ORDER_QUERY = """
query($q: String!) {
  orders(first: 10, query: $q, sortKey: CREATED_AT, reverse: true) {
    nodes {
      name email phone createdAt cancelledAt displayFinancialStatus displayFulfillmentStatus
      lineItems(first: 20) { nodes { title variantTitle quantity } }
      fulfillments(first: 5) { status estimatedDeliveryAt trackingInfo(first: 3) { company number url } }
    }
  }
}"""

PRODUCT_QUERY = """
query($q: String!) {
  products(first: 10, query: $q) {
    nodes {
      title handle status onlineStoreUrl tracksInventory
      variants(first: 25) { nodes { title price availableForSale inventoryQuantity } }
    }
  }
}"""


def order_key(order_number: str) -> str:
    """"#1052", " 1052 ", "AS-1052" -> "1052", "1052", "as-1052": how two order numbers compare."""
    return re.sub(r"[^a-z0-9-]", "", str(order_number or "").lower())[:30]


def order_search(order_number: str) -> str | None:
    key = order_key(order_number)
    return f"name:'{key}' OR name:'#{key}'" if key else None


def pick_order(nodes: list, order_number: str) -> dict | None:
    """The order whose number is exactly the one asked for (Shopify's search also returns near matches)."""
    key = order_key(order_number)
    return next((o for o in nodes or [] if isinstance(o, dict) and key and order_key(o.get("name")) == key), None)


def _digits(value) -> str:
    return re.sub(r"\D", "", str(value or ""))


def contact_matches(order: dict, contact: str) -> bool:
    """The email (exact, any case) or phone number (last 7 to 9 digits) used for the order."""
    given = str(contact or "").strip().lower()
    if "@" in given:
        email = str(order.get("email") or "").strip().lower()
        return bool(email) and hmac.compare_digest(email, given)
    a, b = _digits(given), _digits(order.get("phone"))
    n = min(len(a), len(b), 9)
    return n >= 7 and hmac.compare_digest(a[-n:], b[-n:])


def _label(value) -> str:
    return str(value or "").replace("_", " ").lower()


def format_order(o: dict) -> str:
    """What the AI may tell the shopper: never the email, phone or address."""
    lines = [f"Order {o.get('name')} placed {str(o.get('createdAt') or '')[:10]}"]
    if o.get("cancelledAt"):
        lines.append(f"Cancelled on {str(o['cancelledAt'])[:10]}")
    lines.append(f"Payment: {_label(o.get('displayFinancialStatus'))}. Fulfillment: {_label(o.get('displayFulfillmentStatus'))}.")
    items = [f"{i.get('quantity')} x {i.get('title')}" + (f" ({i['variantTitle']})" if i.get("variantTitle") else "")
             for i in ((o.get("lineItems") or {}).get("nodes") or [])]
    if items:
        lines.append("Items: " + "; ".join(items))
    for f in o.get("fulfillments") or []:
        part = f"Shipment: {_label(f.get('status'))}"
        if f.get("estimatedDeliveryAt"):
            part += f", estimated delivery {str(f['estimatedDeliveryAt'])[:10]}"
        for t in f.get("trackingInfo") or []:
            part += f", tracking {t.get('company') or ''} {t.get('number') or ''} {t.get('url') or ''}".rstrip()
        lines.append(part)
    if not o.get("fulfillments"):
        lines.append("Not shipped yet.")
    return "\n".join(lines)


BROWSE = "status:active AND published_status:published"  # what shoppers may see


def product_search(text: str) -> str | None:
    """Plain words only: no OR/AND/NOT or -word, which could escape the filter. Only active products published to a
    sales channel (an active but unpublished product is one the merchant is hiding)."""
    words = [w.strip("-") for w in re.sub(r"[^\w\s-]", " ", str(text or ""))[:80].split()]
    words = [_stem(w) + "*" for w in words if w and w.upper() not in ("OR", "AND", "NOT")]
    return f"{BROWSE} AND ({' '.join(words)})" if words else None


def _stem(word: str) -> str:
    """Shopify search has no plurals: "snowboards" finds nothing, "snowboard*" finds snowboards. So singular prefix."""
    w = word.lower()
    if len(w) > 4 and re.search(r"(ss|x|ch|sh)es$", w):
        return w[:-2]
    if len(w) > 3 and w.endswith("s") and not w.endswith("ss"):
        return w[:-1]
    return w


def _stock(v: dict, tracked: bool) -> str:
    if not v.get("availableForSale"):
        return "sold out"
    qty = v.get("inventoryQuantity")
    if tracked and isinstance(qty, int) and 0 < qty <= LOW_STOCK:
        return f"only {qty} left"
    return "in stock"


def format_products(nodes: list, shop: str | None = None) -> str:
    """Prices and stock, but never exact stock counts above LOW_STOCK. Active products only (drafts stay secret).
    The link is Shopify's when it gives one, else the store's /products/<handle> page (search only returns
    products published to a sales channel)."""
    nodes = [p for p in nodes or [] if isinstance(p, dict) and p.get("status") == "ACTIVE"]
    if not nodes:
        return "NO_PRODUCTS: nothing in the store matches that."
    out = []
    for p in nodes:
        variants = (p.get("variants") or {}).get("nodes") or []
        title = re.sub(r"[\[\]()]", "", p.get("title") or "Product")  # no brackets: they'd break the link
        url = p.get("onlineStoreUrl") or (f"https://{shop}/products/{p['handle']}" if shop and p.get("handle") else "")
        line = f"[{title}]({url})" if url else title
        parts = [f"{v.get('title')}: {v.get('price')}, {_stock(v, bool(p.get('tracksInventory')))}" for v in variants]
        out.append(line + ("\n  " + "\n  ".join(parts) if parts else ""))
    return "\n".join(out)


# ---------------------------------------------------------------------------
# Store policies (read live: small, rarely changed, so no stored copy)
# ---------------------------------------------------------------------------

# Shop.shopPolicies is a plain list (Admin API 2026-10); body is HTML. Needs read_legal_policies.
POLICIES_QUERY = "{ shop { shopPolicies { type title body url updatedAt } } }"
POLICY_TOPICS = {
    "refund": {"REFUND_POLICY"},
    "shipping": {"SHIPPING_POLICY"},
    "privacy": {"PRIVACY_POLICY"},
    "terms": {"TERMS_OF_SERVICE", "TERMS_OF_SALE", "SUBSCRIPTION_POLICY", "LEGAL_NOTICE"},
    "contact": {"CONTACT_INFORMATION"},
}
POLICY_CHARS = 6000


class _Text(HTMLParser):
    BLOCKS = {"p", "div", "br", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "table"}

    def __init__(self):
        super().__init__()
        self.out, self.skip = [], 0

    def handle_starttag(self, tag, attrs):
        self.skip += tag in ("script", "style")
        if tag in self.BLOCKS:
            self.out.append("\n")

    def handle_endtag(self, tag):
        self.skip -= tag in ("script", "style") and self.skip > 0
        if tag in self.BLOCKS:
            self.out.append("\n")

    def handle_data(self, data):
        if not self.skip:
            self.out.append(data)


def html_text(html: str) -> str:
    p = _Text()
    p.feed(str(html or ""))
    p.close()
    lines = (re.sub(r"\s+", " ", line).strip() for line in "".join(p.out).splitlines())
    return "\n".join(line for line in lines if line)


def format_policies(nodes: list, wanted: str = "all") -> str:
    """The store's policies as plain text for the AI, each cut to POLICY_CHARS. wanted: a POLICY_TOPICS key or "all"."""
    types = POLICY_TOPICS.get(str(wanted or "").strip().lower())  # None = all
    out = []
    for p in nodes or []:
        if not isinstance(p, dict) or (types and p.get("type") not in types):
            continue
        text = html_text(p.get("body"))
        if text:
            out.append(f"## {p.get('title') or p.get('type')} ({p.get('url') or ''})\n{text[:POLICY_CHARS]}")
    return "\n\n".join(out) or "NO_POLICY: the store hasn't published a policy about that."
