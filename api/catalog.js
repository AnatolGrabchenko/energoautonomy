module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const failures = [];
  const headers = {
    Accept: "application/json",
    "User-Agent": "ENERGOAUTONOMY-Catalog-Sync/1.0"
  };

  // Preferred path: fetch the supplier's complete Ukrainian product feed
  // directly on the server. The API key must exist only in Vercel env vars.
  const apiKey = process.env.YUGTORG_API_KEY || process.env.YUGTORG_APIKEY;
  const supplierBase = (process.env.YUGTORG_API_BASE || "https://b2b.yugtorg.com/apiservices/export").replace(/\/$/, "");

  if (apiKey) {
    try {
      const url = new URL(supplierBase + "/products");
      url.searchParams.set("apikey", apiKey);
      url.searchParams.set("lang", "ua");
      const response = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(11000),
        cache: "no-store"
      });
      if (!response.ok) throw new Error("Yugtorg HTTP " + response.status);
      const body = await response.text();
      if (!body.trim()) throw new Error("Yugtorg returned an empty feed");
      let data;
      try { data = JSON.parse(body); }
      catch (_) { throw new Error("Yugtorg response is not JSON; received " + (response.headers.get("content-type") || "unknown content type")); }
      if (data && data.success === false) throw new Error("Yugtorg reported success=false");
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=1800");
      res.setHeader("X-Catalog-Source", "yugtorg-direct");
      return res.status(200).send(JSON.stringify(data));
    } catch (error) {
      failures.push("Direct Yugtorg API: " + String(error && error.message || "request failed"));
    }
  } else {
    failures.push("YUGTORG_API_KEY is not configured for this Vercel environment");
  }

  // Compatibility fallback to the existing production-side integration.
  for (const url of [
    "https://energoautonomy.ua/api/yugtorg-catalog",
    "https://energoautonomy.ua/shop_data.json"
  ]) {
    try {
      const response = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(7000),
        cache: "no-store"
      });
      if (!response.ok) throw new Error("Upstream HTTP " + response.status);
      const data = await response.json();
      if (data && data.success === false) throw new Error("Upstream returned success=false");
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=1800");
      res.setHeader("X-Catalog-Source", url.includes("/api/") ? "production-api-fallback" : "catalog-snapshot");
      return res.status(200).json(data);
    } catch (error) {
      failures.push(url + ": " + String(error && error.message || "request failed"));
    }
  }

  res.setHeader("Cache-Control", "no-store");
  return res.status(502).json({
    error: "Не вдалося отримати повний каталог постачальника.",
    details: failures
  });
};
