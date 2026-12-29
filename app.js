const APP_ID = "35nhdMrxlHcKh0WxS9ozd"; // We will get this number in Step 5

// 1. Send the user to Deriv's official login page when they click the button
document.getElementById("loginBtn").addEventListener("click", () => {
  window.location.href = `https://oauth.deriv.com/oauth2/authorize?app_id=${APP_ID}`;
});

// 2. Check if Deriv sent the user back with a login token in the web address
const params = new URLSearchParams(window.location.search);
const token = params.get("token1");

if (token) {
  document.getElementById("status").textContent = "Status: Connecting...";

  // 3. Connect to Deriv's live WebSocket server
  const ws = new WebSocket(`wss://ws.derivws.com/websockets/v3?app_id=${APP_ID}`);

  ws.onopen = () => {
    // Log the user in using their token
    ws.send(JSON.stringify({ authorize: token }));
  };

  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);

    if (data.error) {
      document.getElementById("status").textContent = "Error: " + data.error.message;
      return;
    }

    if (data.msg_type === "authorize") {
      document.getElementById("status").textContent =
        "Status: Logged in as " + data.authorize.loginid;
      // Ask for live balance updates
      ws.send(JSON.stringify({ balance: 1, subscribe: 1 }));
    }

    if (data.msg_type === "balance") {
      document.getElementById("balance").textContent =
        `Balance: ${data.balance.balance} ${data.balance.currency}`;
    }
  };
}
