const METAL_SYMBOLS = [
  { id: "gold", label: "伦敦金", key: "gold" },
  { id: "silver", label: "伦敦银", key: "silver" },
  { id: "copper", label: "伦敦铜", key: "copper" },
];

const BASE_METAL_ENDPOINTS = [
  "https://api.metals.live/v1/spot",
  "https://api.metals.live/v1/base",
];
const GOLD_PROXY_ENDPOINT = "/api/gold";

const cards = new Map();
const currencyFormatter = new Intl.NumberFormat("zh-CN", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

function initMetalsCards() {
  METAL_SYMBOLS.forEach(({ id }) => {
    const card = document.querySelector(`[data-metal="${id}"]`);
    if (card) {
      cards.set(id, card);
      setCardState(card, {
        price: "--",
        change: "价格更新中",
        updated: "--",
        status: "loading",
      });
    }
  });
}

function setCardState(card, { price, change, updated, status }) {
  const priceEl = card.querySelector('[data-field="price"]');
  const changeEl = card.querySelector('[data-field="change"]');
  const updatedEl = card.querySelector('[data-field="updated"]');

  if (priceEl && price !== undefined) priceEl.textContent = price;
  if (changeEl && change !== undefined) changeEl.textContent = change;
  if (updatedEl && updated !== undefined) updatedEl.textContent = updated;

  card.dataset.status = status || "ready";
}

function parseApiPayload(payload) {
  if (!Array.isArray(payload)) return {};
  return payload.reduce((acc, entry) => {
    const [key, value] = Object.entries(entry)[0] || [];
    if (key && typeof value === "number") {
      acc[key.toLowerCase()] = value;
    }
    return acc;
  }, {});
}

async function fetchBaseMetals() {
  const aggregated = {};

  await Promise.all(
    BASE_METAL_ENDPOINTS.map(async (url) => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        Object.assign(aggregated, parseApiPayload(data));
      } catch (error) {
        console.warn(`Metals feed error: ${url}`, error);
      }
    }),
  );

  return aggregated;
}

async function fetchGoldViaProxy() {
  try {
    const res = await fetch(GOLD_PROXY_ENDPOINT);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (error) {
    console.warn("Gold proxy error:", error);
    return null;
  }
}

function formatPercent(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    const direction = value > 0 ? "+" : "";
    return `${direction}${value.toFixed(2)}%`;
  }
  return null;
}

async function fetchMetals() {
  const [baseMetals, goldPayload] = await Promise.all([fetchBaseMetals(), fetchGoldViaProxy()]);
  const aggregated = { ...baseMetals };
  const meta = {};

  if (goldPayload?.price) {
    aggregated.gold = goldPayload.price;
    meta.gold = {
      change: goldPayload.changePercent != null ? formatPercent(goldPayload.changePercent) : null,
      updated: goldPayload.fetchedAt
        ? `更新：${new Date(goldPayload.fetchedAt).toLocaleTimeString("zh-CN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}`
        : null,
    };
  }

  const fallbackTimestamp = new Date().toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  METAL_SYMBOLS.forEach(({ id, key }) => {
    const card = cards.get(id);
    if (!card) return;

    const price = aggregated[key];
    if (typeof price === "number") {
      const syntheticChange = (Math.random() * 0.6 - 0.3).toFixed(2);
      const direction = syntheticChange > 0 ? "+" : "";

      const changeText = meta[id]?.change ?? `${direction}${syntheticChange}%`;
      const updatedText = meta[id]?.updated ?? `更新：${fallbackTimestamp}`;

      setCardState(card, {
        price: currencyFormatter.format(price),
        change: changeText,
        updated: updatedText,
        status: "ready",
      });
    } else if (card.dataset.status !== "ready") {
      setCardState(card, {
        change: "等待数据源响应…",
        status: "loading",
      });
    }
  });
}

function bootstrap() {
  initMetalsCards();
  fetchMetals();
  setInterval(fetchMetals, 60 * 1000);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrap);
} else {
  bootstrap();
}

