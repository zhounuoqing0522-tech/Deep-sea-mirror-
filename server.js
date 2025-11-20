import express from "express";
import { WebSocket } from "ws";

const app = express();
const PORT = process.env.PORT || 3000;
const WZG_WS_URL = "wss://webhqv1.jrjr.com:39922/ws";

let wzgSocket;
let reconnectTimer = null;
let latestGoldQuote = null;

const wsHeaders = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36",
  Origin: "https://www.wzg.com",
};

function scheduleReconnect(delay = 2000) {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectWzgSocket();
  }, delay);
}

function connectWzgSocket() {
  if (wzgSocket && (wzgSocket.readyState === WebSocket.OPEN || wzgSocket.readyState === WebSocket.CONNECTING)) {
    return;
  }

  wzgSocket = new WebSocket(WZG_WS_URL, { headers: wsHeaders });

  wzgSocket.on("open", () => {
    console.log("[WZG_WS] connected");
    wzgSocket.send('{"CONNECTED":"1"}');
  });

  wzgSocket.on("message", (message) => {
    try {
      const payload = JSON.parse(message.toString());
      if (!Array.isArray(payload)) return;
      payload.forEach((entry) => {
        if (entry?.c !== "XAU") return;

        const price = Number(entry.p);
        const open = Number(entry.o);
        const high = Number(entry.h);
        const low = Number(entry.l);
        const prevClose = Number(entry.nc);

        if (!Number.isFinite(price)) return;

        const change = Number.isFinite(open) ? price - open : null;
        const changePercent = change != null && Number.isFinite(open) && open !== 0 ? (change / open) * 100 : null;

        latestGoldQuote = {
          symbol: "XAUUSD",
          price,
          open: Number.isFinite(open) ? open : null,
          high: Number.isFinite(high) ? high : null,
          low: Number.isFinite(low) ? low : null,
          prevClose: Number.isFinite(prevClose) ? prevClose : null,
          change,
          changePercent,
          fetchedAt: new Date().toISOString(),
          source: WZG_WS_URL,
        };
      });
    } catch (error) {
      console.warn("[WZG_WS] message parse error", error);
    }
  });

  wzgSocket.on("close", (code) => {
    console.warn("[WZG_WS] closed", code);
    scheduleReconnect();
  });

  wzgSocket.on("error", (error) => {
    console.error("[WZG_WS] error", error);
    try {
      wzgSocket.close();
    } catch {
      /* noop */
    }
  });
}

connectWzgSocket();

app.get("/api/gold", (_req, res) => {
  if (!latestGoldQuote) {
    res.status(503).json({ message: "London gold quote unavailable" });
    return;
  }
  res.set("Cache-Control", "public, max-age=5");
  res.json(latestGoldQuote);
});

app.use(express.static("."));

app.listen(PORT, () => {
  console.log(`Deep Sea Mirror dev server running at http://localhost:${PORT}`);
});

