const TOKEN_ENDPOINT = "https://auth.deriv.com/oauth2/token";
const REDIRECT_URI = "https://my-deriv-site.currentgamer403.workers.dev";
const CLIENT_ID = "35nhdMrxlHcKh0WxS9ozd";

const HTML_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>My Trading Hub</title>
  <style>
    body { font-family: Arial, sans-serif; max-width: 720px; margin: 40px auto; padding: 0 20px; background: #0f172a; color: #f8fafc; }
    .card { background: #1e293b; padding: 20px; border-radius: 10px; }
    button { background: #ef4444; color: white; border: none; padding: 12px 20px; border-radius: 6px; font-size: 16px; cursor: pointer; }
    .disclaimer { font-size: 12px; color: #94a3b8; margin-top: 20px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>My Trading Hub</h1>
    <p>Powered by Deriv</p>
    <button id="loginBtn">Log in with Deriv</button>
    <p id="status">Status: Not logged in</p>
    <p id="balance">Balance: --</p>
    <p class="disclaimer">Risk Warning: Trading derivatives and options carries a high level of risk.</p>
  </div>
  <script>
    const CLIENT_ID = "${CLIENT_ID}";
    const REDIRECT_URI = "${REDIRECT_URI}";
    const SCOPES = "trade account_manage";
    const statusEl = document.getElementById("status");
    const balanceEl = document.getElementById("balance");

    function base64UrlEncode(bytes) {
      let binary = "";
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      return btoa(binary).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/, "");
    }
    function randomString(len = 64) {
      const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
      const arr = new Uint8Array(len);
      crypto.getRandomValues(arr);
      return Array.from(arr, (b) => chars[b % chars.length]).join("");
    }
    function randomHex(bytesLen = 16) {
      const arr = new Uint8Array(bytesLen);
      crypto.getRandomValues(arr);
      return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
    }
    async function codeChallengeFrom(verifier) {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
      return base64UrlEncode(new Uint8Array(digest));
    }

    document.getElementById("loginBtn").addEventListener("click", async () => {
      const verifier = randomString(64);
      const state = randomHex(16);
      const challenge = await codeChallengeFrom(verifier);
      sessionStorage.setItem("pkce_code_verifier", verifier);
      sessionStorage.setItem("oauth_state", state);

      const url = new URL("https://auth.deriv.com/oauth2/auth");
      url.searchParams.set("response_type", "code");
      url.searchParams.set("client_id", CLIENT_ID);
      url.searchParams.set("redirect_uri", REDIRECT_URI);
      url.searchParams.set("scope", SCOPES);
      url.searchParams.set("state", state);
      url.searchParams.set("code_challenge", challenge);
      url.searchParams.set("code_challenge_method", "S256");
      window.location.href = url.toString();
    });

    (async function handleCallback() {
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      const returnedState = params.get("state");
      if (!code) return;

      const expectedState = sessionStorage.getItem("oauth_state");
      const verifier = sessionStorage.getItem("pkce_code_verifier");
      sessionStorage.removeItem("oauth_state");
      sessionStorage.removeItem("pkce_code_verifier");
      window.history.replaceState({}, document.title, window.location.pathname);

      if (!expectedState || returnedState !== expectedState || !verifier) {
        statusEl.textContent = "Error: OAuth state/PKCE mismatch.";
        return;
      }

      statusEl.textContent = "Status: Exchanging code...";
      const res = await fetch("/api/oauth/exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, code_verifier: verifier, redirect_uri: REDIRECT_URI }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.access_token) {
        statusEl.textContent = "Exchange failed: " + (data.error_description || data.error || res.status);
        return;
      }

      statusEl.textContent = "Status: OAuth token received (expires in " + (data.expires_in || "?") + "s)";
      balanceEl.textContent = "Ready for authenticated Deriv API calls.";
    })();
  </script>
</body>
</html>`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname === "/api/oauth/exchange") {
      try {
        const { code, code_verifier, redirect_uri } = await request.json();
        if (!code || !code_verifier) {
          return Response.json({ error: "missing_parameters" }, { status: 400 });
        }

        const body = new URLSearchParams({
          grant_type: "authorization_code",
          code,
          client_id: CLIENT_ID,
          client_secret: env.DERIV_CLIENT_SECRET || "",
          redirect_uri: redirect_uri || REDIRECT_URI,
          code_verifier,
        });

        const derivRes = await fetch(TOKEN_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: body.toString(),
        });

        const payload = await derivRes.json().catch(() => ({}));
        return Response.json(payload, { status: derivRes.status });
      } catch {
        return Response.json({ error: "exchange_error" }, { status: 500 });
      }
    }

    return new Response(HTML_PAGE, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  },
};
