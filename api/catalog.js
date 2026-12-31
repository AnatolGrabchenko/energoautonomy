module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const upstreams = [
    "https://energoautonomy.ua/api/yugtorg-catalog",
    "https://energoautonomy.ua/shop_data.json"
  ];
  const failures = [];

  for (const url of upstreams) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "ENERGOAUTONOMY-Catalog-Proxy/1.0" },
        signal: AbortSignal.timeout(55000),
        cache: "no-store"
      });
      if (!response.ok) throw new Error("Upstream HTTP " + response.status);
      const data = await response.json();
      if (data && data.success === false) throw new Error("Supplier API returned success=false");

      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=1800");
      res.setHeader("X-Catalog-Source", url.includes("/api/") ? "supplier-api" : "catalog-snapshot");
      return res.status(200).json(data);
    } catch (error) {
      failures.push(String(error && error.message || "Upstream request failed"));
    }
  }

  res.setHeader("Cache-Control", "no-store");
  return res.status(502).json({
    error: "Не вдалося отримати каталог постачальника.",
    details: failures
  });
};