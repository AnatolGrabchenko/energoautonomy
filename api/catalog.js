module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.YUGTORG_API_KEY || process.env.YUGTORG_APIKEY;
  const supplierBase = (process.env.YUGTORG_API_BASE || "https://b2b.yugtorg.com/apiservices/export").replace(/\/$/, "");
  const resource = String(req.query?.resource || "products").toLowerCase();
  const market = ["products", "categories", "category", "product"].includes(resource) ? resource : "products";
  const limitRaw = Number.parseInt(req.query?.limit, 10);
  const afterId = String(req.query?.after_id || "").trim();
  const paged = Number.isFinite(limitRaw) && limitRaw > 0;
  const limit = paged ? Math.min(limitRaw, 1000) : 0;
  const headers = { Accept: "application/json", "User-Agent": "ENERGOAUTONOMY-Catalog-Sync/2.0" };


  // The standalone light-preview project has no supplier secret. It securely
  // proxies catalog requests through the main Vercel project, where the
  // Yugtorg key remains server-side. The bypass token is stored as a sensitive
  // environment variable and is never returned to the browser.
  if (!apiKey && process.env.CATALOG_UPSTREAM_URL && process.env.CATALOG_UPSTREAM_BYPASS) {
    try {
      const upstream = new URL(process.env.CATALOG_UPSTREAM_URL);
      for (const [key, value] of Object.entries(req.query || {})) {
        if (value !== undefined && value !== null && key !== "x-vercel-protection-bypass") {
          upstream.searchParams.set(key, Array.isArray(value) ? value.join(",") : String(value));
        }
      }
      upstream.searchParams.set("x-vercel-protection-bypass", process.env.CATALOG_UPSTREAM_BYPASS);
      const response = await fetch(upstream, {
        headers,
        signal: AbortSignal.timeout(14000),
        cache: "no-store"
      });
      const body = await response.text();
      if (!response.ok) throw new Error("Upstream catalog HTTP " + response.status + (body ? ": " + body.slice(0, 300) : ""));
      if (!body.trim()) throw new Error("Upstream catalog returned an empty response");
      res.setHeader("Content-Type", response.headers.get("content-type") || "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      for (const name of ["X-Catalog-Source", "X-Catalog-Paginated", "X-Catalog-Resource"]) {
        const value = response.headers.get(name);
        if (value) res.setHeader(name, value);
      }
      res.setHeader("X-Catalog-Proxy", "main-project");
      return res.status(200).send(body);
    } catch (error) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(502).json({
        error: "Не вдалося підключити каталог через основний сервер.",
        details: [String(error && error.message || "upstream request failed")]
      });
    }
  }

  if (apiKey) {
    try {
      const url = new URL(supplierBase + "/" + market);
      url.searchParams.set("apikey", apiKey);
      url.searchParams.set("lang", "ua");
      if (paged && market === "products") url.searchParams.set("limit", String(limit));
      if (afterId && market === "products") url.searchParams.set("after_id", afterId);
      if (req.query?.category) url.searchParams.set("category", String(req.query.category));
      if (req.query?.id) url.searchParams.set("id", String(req.query.id));
      if (req.query?.parent) url.searchParams.set("parent", String(req.query.parent));
      if (req.query?.level) url.searchParams.set("level", String(req.query.level));
      if (req.query?.noresize) url.searchParams.set("noresize", String(req.query.noresize));
      if (req.query?.var) url.searchParams.set("var", String(req.query.var));
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(11000), cache: "no-store" });
      if (!response.ok) throw new Error("Yugtorg HTTP " + response.status);
      const body = await response.text();
      if (!body.trim()) throw new Error("Yugtorg returned an empty feed");
      let data;
      try { data = JSON.parse(body); }
      catch (_) { throw new Error("Yugtorg returned non-JSON data (" + (response.headers.get("content-type") || "unknown content type") + ")"); }
      if (data && data.success === false) throw new Error("Yugtorg reported success=false");
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "public, s-maxage=180, stale-while-revalidate=900");
      res.setHeader("X-Catalog-Source", "yugtorg-direct");
      res.setHeader("X-Catalog-Paginated", market === "products" && paged ? "true" : "false");
      res.setHeader("X-Catalog-Resource", market);
      return res.status(200).send(JSON.stringify(data));
    } catch (error) {
      if (afterId) {
        res.setHeader("Cache-Control", "no-store");
        return res.status(502).json({ error: "Не вдалося продовжити сторінкове завантаження Yugtorg.", details: [String(error && error.message || "request failed")] });
      }
    }
  }

  // Legacy fallback is used only for the first/full request. It is never
  // repeated for later pages, which would otherwise duplicate the catalogue.
  if (afterId) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ error: "Немає прямого доступу до Yugtorg для наступної сторінки. Перевірте YUGTORG_API_KEY у Vercel." });
  }

  const failures = [];
  for (const url of ["https://energoautonomy.ua/api/yugtorg-catalog", "https://energoautonomy.ua/shop_data.json"]) {
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(7000), cache: "no-store" });
      if (!response.ok) throw new Error("Upstream HTTP " + response.status);
      const data = await response.json();
      if (data && data.success === false) throw new Error("Upstream returned success=false");
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "public, s-maxage=180, stale-while-revalidate=900");
      res.setHeader("X-Catalog-Source", url.includes("/api/") ? "production-api-fallback" : "catalog-snapshot");
      res.setHeader("X-Catalog-Paginated", "false");
      return res.status(200).json(data);
    } catch (error) {
      failures.push(url + ": " + String(error && error.message || "request failed"));
    }
  }

  res.setHeader("Cache-Control", "no-store");
  return res.status(502).json({ error: "Не вдалося отримати каталог постачальника.", details: failures });
};
