from test_api import client, reset_database


def setup_function() -> None:
    reset_database()
    client.headers.clear()


def test_register_success() -> None:
    response = client.post(
        "/api/auth/register",
        json={"email": "new@example.com", "password": "StrongPass123!", "display_name": "New Trader"},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["access_token"]
    assert payload["refresh_token"]
    assert payload["user"]["email"] == "new@example.com"
    assert "password_hash" not in payload["user"]


def test_duplicate_email_blocked() -> None:
    body = {"email": "dupe@example.com", "password": "StrongPass123!", "display_name": "Dupe Trader"}
    first = client.post("/api/auth/register", json=body)
    second = client.post("/api/auth/register", json=body)

    assert first.status_code == 200
    assert second.status_code == 400


def test_login_success_and_current_user() -> None:
    client.post(
        "/api/auth/register",
        json={"email": "login@example.com", "password": "StrongPass123!", "display_name": "Login Trader"},
    )
    login = client.post("/api/auth/login", json={"email": "LOGIN@example.com", "password": "StrongPass123!"})
    token = login.json()["access_token"]
    me = client.get("/api/users/me", headers={"Authorization": f"Bearer {token}"})

    assert login.status_code == 200
    assert me.status_code == 200
    assert me.json()["email"] == "login@example.com"


def test_wrong_password_blocked_with_generic_error() -> None:
    client.post(
        "/api/auth/register",
        json={"email": "wrong@example.com", "password": "StrongPass123!", "display_name": "Wrong Trader"},
    )
    response = client.post("/api/auth/login", json={"email": "wrong@example.com", "password": "bad-password"})

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid email or password"


def test_protected_endpoint_requires_auth() -> None:
    response = client.get("/api/account")

    assert response.status_code == 401


def test_refresh_and_logout_revokes_session() -> None:
    register = client.post(
        "/api/auth/register",
        json={"email": "session@example.com", "password": "StrongPass123!", "display_name": "Session Trader"},
    )
    refresh_token = register.json()["refresh_token"]

    refreshed = client.post("/api/auth/refresh", json={"refresh_token": refresh_token})
    logout_old = client.post("/api/auth/logout", json={"refresh_token": refresh_token})
    logout_new = client.post("/api/auth/logout", json={"refresh_token": refreshed.json()["refresh_token"]})

    assert refreshed.status_code == 200
    assert logout_old.status_code == 401
    assert logout_new.status_code == 200


def test_deleted_user_cannot_login() -> None:
    register = client.post(
        "/api/auth/register",
        json={"email": "delete@example.com", "password": "StrongPass123!", "display_name": "Delete Trader"},
    )
    token = register.json()["access_token"]
    delete_response = client.request(
        "DELETE",
        "/api/users/me",
        headers={"Authorization": f"Bearer {token}"},
        json={"confirmation": "DELETE"},
    )
    login = client.post("/api/auth/login", json={"email": "delete@example.com", "password": "StrongPass123!"})

    assert delete_response.status_code == 200
    assert login.status_code == 401


def test_guest_session_can_be_created() -> None:
    response = client.post("/api/auth/guest")

    assert response.status_code == 200
    assert response.json()["user"]["is_guest"] is True
