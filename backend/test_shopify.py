"""Self-check for the Shopify plumbing: python -m backend.test_shopify"""
import base64
import hashlib
import hmac
import os
import time
from datetime import datetime, timedelta, timezone

os.environ.update({"SHOPIFY_API_KEY": "key123", "SHOPIFY_API_SECRET": "secret-" + "x" * 30, "SHOPIFY_APP_URL": "https://api.example.com/"})

from backend import shopify as s  # noqa: E402

SECRET = os.environ["SHOPIFY_API_SECRET"].encode()


def signed(params: dict) -> dict:
    msg = "&".join(f"{k}={v}" for k, v in sorted(params.items()))
    return {**params, "hmac": hmac.new(SECRET, msg.encode(), hashlib.sha256).hexdigest()}


def demo():
    for raw in ("ali-shoes", "Ali-Shoes.myshopify.com", "https://ali-shoes.myshopify.com/products/x?y=1",
                "admin.shopify.com/store/ali-shoes", "https://admin.shopify.com/store/ali-shoes/orders"):
        assert s.normalize_shop(raw) == "ali-shoes.myshopify.com", raw
    for bad in ("", "alishoes.com", "evil.com/ali-shoes.myshopify.com", "ali shoes", "-x.myshopify.com",
                "ali-shoes.myshopify.com.evil.com", "a.b.myshopify.com", None):
        assert s.normalize_shop(bad) is None, bad

    assert s.redirect_uri() == "https://api.example.com/integrations/shopify/callback"
    assert "activateAppId=key123/chat-embed" in s.theme_editor_url("ali-shoes.myshopify.com")

    v_hash = s.verifier_hash("v" * 64)
    assert s.valid_hash(v_hash) and s.verifier_hash("short") is None and not s.valid_hash("x" * 64)
    state = s.sign_state("company-1", "ali-shoes.myshopify.com", v_hash)
    assert s.read_state(state) == {"c": "company-1", "s": "ali-shoes.myshopify.com", "v": v_hash, "e": s.read_state(state)["e"]}
    assert s.read_state(state, now=time.time() + 11 * 60) is None                     # expired
    payload, sig = state.split(".")
    forged = base64.urlsafe_b64encode(('{"c":"attacker","s":"ali-shoes.myshopify.com","v":"%s","e":9999999999}' % v_hash).encode()).rstrip(b"=").decode()
    assert s.read_state(f"{forged}.{sig}") is None                                    # someone else's company
    assert s.read_state(f"{payload}.{'0' * 64}") is None
    for junk in ("", "abc", ".", "a.b", None):
        assert s.read_state(junk) is None, junk

    params = signed({"code": "c1", "shop": "ali-shoes.myshopify.com", "state": state, "timestamp": str(int(time.time()))})
    assert s.valid_query_hmac(params)
    assert not s.valid_query_hmac({**params, "shop": "other.myshopify.com"})          # changed after signing
    assert not s.valid_query_hmac({**params, "hmac": "0" * 64})
    assert not s.valid_query_hmac({k: v for k, v in params.items() if k != "hmac"})
    assert s.fresh_timestamp(params["timestamp"]) and not s.fresh_timestamp(int(time.time()) - 7200) and not s.fresh_timestamp("x")

    body = b'{"shop_domain":"ali-shoes.myshopify.com"}'
    header = base64.b64encode(hmac.new(SECRET, body, hashlib.sha256).digest()).decode()
    assert s.valid_webhook_hmac(body, header)
    assert not s.valid_webhook_hmac(body + b" ", header) and not s.valid_webhook_hmac(body, None) and not s.valid_webhook_hmac(body, "")

    now = datetime(2026, 12, 3, tzinfo=timezone.utc)
    t = s.token_fields({"access_token": "a", "refresh_token": "r", "expires_in": 3600, "refresh_token_expires_in": 7776000, "scope": s.SCOPES}, now)
    assert t["access_expires_at"] == (now + timedelta(hours=1)).isoformat() and t["refresh_token"] == "r"
    assert not s.needs_refresh(t, now) and s.needs_refresh(t, now + timedelta(minutes=59, seconds=30))
    assert not s.needs_refresh({"access_token": "a"}, now)                            # non-expiring token
    assert s.missing_scopes(s.SCOPES) == [] and s.missing_scopes("write_orders,read_products,read_inventory,read_legal_policies") == []
    assert s.missing_scopes("read_products") == ["read_orders", "read_inventory", "read_legal_policies"]
    assert s.missing_scopes("read_orders,read_products,read_inventory") == ["read_legal_policies"]   # stores connected before policies

    # Orders: exact number only, and only with the buyer's email or phone.
    order = {"name": "#1052", "email": "Sara@Example.com", "phone": "+44 7700 900123", "createdAt": "2026-11-28T10:00:00Z",
             "displayFinancialStatus": "PAID", "displayFulfillmentStatus": "FULFILLED",
             "lineItems": {"nodes": [{"title": "Trail Runner", "quantity": 2}]},
             "fulfillments": [{"status": "SUCCESS", "estimatedDeliveryAt": "2026-12-05T00:00:00Z",
                               "trackingInfo": [{"company": "DHL", "number": "123456", "url": "https://dhl.example/123456"}]}]}
    near = {**order, "name": "#10521"}
    assert s.order_search(" #1052 ") == "name:'1052' OR name:'#1052'"
    assert s.order_search("1052' OR name:'*") == "name:'1052orname' OR name:'#1052orname'"   # no query injection
    assert s.order_search("###") is None
    assert s.pick_order([near, order], "1052") is order and s.pick_order([near], "#1052") is None
    assert s.contact_matches(order, " sara@example.COM ")
    assert not s.contact_matches(order, "tom@example.com") and not s.contact_matches(order, "") and not s.contact_matches({}, "sara@example.com")
    assert s.contact_matches(order, "07700 900123") and s.contact_matches(order, "+447700900123")
    assert not s.contact_matches(order, "900123") and not s.contact_matches(order, "07700 900124")
    text = s.format_order(order)
    assert "Trail Runner" in text and "DHL 123456" in text and "2026-12-05" in text
    assert "sara" not in text.lower() and "7700" not in text                          # never the buyer's details
    assert "Not shipped yet." in s.format_order({**order, "fulfillments": []})

    assert s.product_search("red trail runner, size 42!") == "status:active AND published_status:published AND (red* trail* runner* size* 42*)"
    assert s.product_search("red OR secret -status:draft NOT x") == "status:active AND published_status:published AND (red* secret* statu* draft* x*)"
    assert s.product_search("snowboards shoes glasses boxes") == "status:active AND published_status:published AND (snowboard* shoe* glass* box*)"
    assert s.product_search("!!!") is None and s.product_search("OR AND") is None
    products = s.format_products([{"title": "Secret prototype", "status": "DRAFT", "variants": {"nodes": []}},
                                  {"title": "Trail Runner", "status": "ACTIVE", "onlineStoreUrl": "https://ali.example/p", "tracksInventory": True,
                                   "variants": {"nodes": [
                                       {"title": "Red / 42", "price": "89.00", "availableForSale": True, "inventoryQuantity": 3},
                                       {"title": "Red / 43", "price": "89.00", "availableForSale": True, "inventoryQuantity": 250},
                                       {"title": "Blue / 42", "price": "89.00", "availableForSale": False, "inventoryQuantity": 0}]}}])
    assert "Red / 42: 89.00, only 3 left" in products and "Red / 43: 89.00, in stock" in products and "sold out" in products
    assert "250" not in products and "Secret" not in products
    assert s.format_products([]).startswith("NO_PRODUCTS")
    linked = s.format_products([{"title": "Cap", "handle": "red-cap", "status": "ACTIVE", "variants": {"nodes": []}}], "ali.myshopify.com")
    assert "[Cap](https://ali.myshopify.com/products/red-cap)" in linked and "[Trail Runner](https://ali.example/p)" in products

    # Policies: HTML to plain text, filtered by topic, each cut to POLICY_CHARS.
    policies = [{"type": "REFUND_POLICY", "title": "Refund policy", "url": "https://ali.example/policies/refund-policy",
                 "body": "<p>Returns within <b>30 days</b>.</p><ul><li>Unworn&nbsp;items</li><li>Tags on</li></ul><script>x</script>"},
                {"type": "SHIPPING_POLICY", "title": "Shipping policy", "url": "https://ali.example/s", "body": "<p>" + "Ships fast. " * 1000 + "</p>"},
                {"type": "PRIVACY_POLICY", "title": "Privacy", "url": "https://ali.example/p", "body": "   "}]
    refund = s.format_policies(policies, "refund")
    assert refund.startswith("## Refund policy (https://ali.example/policies/refund-policy)\nReturns within 30 days.")
    assert refund.endswith("Unworn items\nTags on") and "Shipping" not in refund and "<" not in refund
    every = s.format_policies(policies, "all")
    assert "Refund policy" in every and "Shipping policy" in every and "Privacy" not in every   # empty body skipped
    assert len(s.format_policies(policies, "shipping")) < s.POLICY_CHARS + 100
    assert s.format_policies(policies, "nonsense") == every                                  # unknown topic = all
    assert s.format_policies(policies, "privacy").startswith("NO_POLICY") and s.format_policies([], "all").startswith("NO_POLICY")
    print("shopify self-check passed")


if __name__ == "__main__":
    demo()
