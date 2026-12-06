"""Create one temporary first-run super administrator."""

import argparse
import json
import secrets
import string
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from pathlib import Path

import jwt
from dotenv import load_dotenv

load_dotenv(dotenv_path=Path(__file__).resolve().parents[2] / ".env.local", override=False)


def generate_password() -> str:
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(24))


def api_request(base_url: str, secret_key: str, method: str, path: str, payload: dict | None = None) -> dict | list:
    headers = {
        "apikey": secret_key,
        "Authorization": f"Bearer {secret_key}",
        "Accept": "application/json",
    }
    body = None
    if payload is not None:
        body = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"

    request = Request(f"{base_url.rstrip('/')}{path}", data=body, headers=headers, method=method)
    try:
        with urlopen(request, timeout=30) as response:
            response_body = response.read()
            return json.loads(response_body) if response_body else {}
    except HTTPError as error:
        detail = error.read().decode("utf-8", errors="replace")
        raise SystemExit(f"Supabase API request failed ({error.code}): {detail}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Create the temporary first super administrator")
    parser.add_argument("--email", default="bootstrap.admin@example.org")
    parser.add_argument("--password")
    parser.add_argument("--name", default="First Administrator")
    args = parser.parse_args()

    import os

    url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
    service_key = (
        os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        or os.environ.get("SERVICE_ROLE_KEY")
        or os.environ.get("SECRET_KEY")
    )
    if not url or not service_key:
        raise SystemExit("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local")
    if service_key in {"your-service-role-key", "sb_secret_placeholder"}:
        raise SystemExit("Replace the placeholder SUPABASE_SERVICE_ROLE_KEY with a real service-role or secret key")

    api_key = service_key
    if ("127.0.0.1" in url or "localhost" in url) and service_key.count(".") != 2:
        jwt_secret = os.environ.get("SUPABASE_JWT_SECRET") or "super-secret-jwt-token-with-at-least-32-characters-long"
        api_key = jwt.encode({
            "role": "service_role",
            "iss": "supabase",
            "sub": "bootstrap-admin",
            "exp": int(time.time()) + 300,
        }, jwt_secret, algorithm="HS256")

    existing = api_request(
        url,
        api_key,
        "GET",
        "/rest/v1/user_profiles?select=id&role=eq.super_admin&limit=1",
    )
    if isinstance(existing, list) and existing:
        raise SystemExit("A super administrator already exists; bootstrap is disabled")

    password = args.password or os.environ.get("BOOTSTRAP_ADMIN_PASSWORD") or generate_password()
    auth_response = api_request(url, api_key, "POST", "/auth/v1/admin/users", {
        "email": args.email,
        "password": password,
        "email_confirm": True,
        "user_metadata": {"full_name": args.name},
    })
    if not isinstance(auth_response, dict) or not auth_response.get("id"):
        raise SystemExit("Supabase did not return the bootstrap user")

    api_request(url, api_key, "POST", "/rest/v1/user_profiles", {
        "id": str(auth_response["id"]),
        "full_name": args.name,
        "role": "super_admin",
        "organization_id": None,
        "unit_id": None,
        "school_id": None,
        "is_active": True,
        "must_change_credentials": True,
    })

    print("Temporary bootstrap administrator created.")
    print(f"Email: {args.email}")
    print(f"Temporary password: {password}")
    print("Security notice: Clear shell history/logs and change both credentials immediately on first login.")


if __name__ == "__main__":
    main()
