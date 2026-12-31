(() => {
  "use strict";
  const PAGE_SIZE = 24;
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const state = { products: [], filter: "all", category: "", query: "", sort: "default", page: 1, cart: [] };
  const supplierCategories = new Map();
  function indexCategories(nodes, parentPath = []) {
    for (const node of (Array.isArray(nodes) ? nodes : [])) {
      const path = [...parentPath, text(node.name)].filter(Boolean);
      supplierCategories.set(String(node.category_id), path.join(" / "));
      indexCategories(node.categories, path);
    }
  }
  async function loadSupplierCategories() {
    try {
      const response = await fetch("/api/catalog?resource=categories&level=5", { headers: { Accept: "application/json" }, cache: "no-store" });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const data = await response.json();
      indexCategories(data.categories || []);
      if (state.products.length) { state.products = state.products.map(p => normalize(p.raw, p.id)); renderCategories(); render(); }
    } catch (_) { /* Product names remain searchable even if category metadata is temporarily unavailable. */ }
  }
  const FEATURED_PRODUCTS = [
    {
      id: "featured-deye-sun-12k-sg04lp3", name: "Гібридний інвертор Deye SUN-12K-SG04LP3-EU",
      brand: "Deye", category: "Інвертори та UPS", sku: "SUN-12K-SG04LP3-EU",
      description: "12 кВт · три фази · 48 В · низьковольтна батарея. Гібридне рішення для дому та бізнесу.",
      image: "https://www.installhouse.ro/continut/produse/2678/1000/invertor-hibrid-trifazic-12kw-deye-sun-12k-sg04lp3-eu-sistem-de-monitorizare-incluse_7932.webp",
      sourceUrl: "https://deye.com/product/sun-5-6-8-10-12k-sg04lp3-eu/"
    },
    {
      id: "featured-ecoflow-delta-2-max", name: "Зарядна станція EcoFlow DELTA 2 Max",
      brand: "EcoFlow", category: "Зарядні станції", sku: "DELTA 2 Max",
      description: "2 048 Вт·год · вихід AC 2 400 Вт · акумулятор LFP · розширення до 6 кВт·год.",
      image: "https://uk.ecoflow.com/cdn/shop/files/ecoflow-delta-2-max-portable-power-station-50811973960019_1780x.png?v=1776413281",
      sourceUrl: "https://eu.ecoflow.com/products/delta-2-max"
    },
    {
      id: "featured-must-lp16-48100", name: "Акумулятор MUST LP16-48100 LiFePO₄",
      brand: "MUST", category: "LiFePO4 та літієві АКБ", sku: "LP16-48100",
      description: "51,2 В · 100 А·год · літій-залізо-фосфатна батарея для систем накопичення енергії.",
      image: "https://tools.net.ua/image/cache/catalog/easyphoto/17401/akkumulyatornaya-batareya-must-lp16-48100-51-2v-100-ah-lifepo4-2-600x600.jpg.pagespeed.ce._08GqHnUeC.jpg",
      sourceUrl: "https://tools.net.ua/akkumulyatornaya-batareya-must-lp16-48100"
    },
    {
      id: "featured-longi-x10-540", name: "Сонячна панель LONGi Hi-MO X10 540W",
      brand: "LONGi", category: "Сонячна та вітрова енергетика", sku: "LR7-60HVH-540M",
      description: "540 Вт · монокристалічний модуль · технологія HPBC 2.0. Точну комплектацію звіряйте з маркуванням панелі.",
      image: "https://panpower.eu/api/media/049fa4134bb78a622c3a7f101b5df5aaa71c7383245613074d8e13efeddc39c1?w=1080",
      sourceUrl: "https://static.longi.com/LR_7_60_HVH_535_560_M_V1_0_ee51fac8f9.pdf"
    },
    {
      id: "featured-changchai-kt6500le", name: "Дизельний генератор Changchai KT6500LE",
      brand: "Changchai", category: "Генератори", sku: "KT6500LE",
      description: "Портативний дизельний генератор у відкритій рамі. Потужність, запуск і комплектацію уточнюйте за паспортом конкретної версії.",
      image: "https://iororwxhipmkll5p.ldycdn.com/cloud/lnBpmKlmliSRmkikrjqjjq/KT6500LE.jpg",
      sourceUrl: "https://www.changchai-kaito.com/5kva-diesel-silent-generator-KT6500LE.html"
    }
  ];

  const grid = $("#product-grid"), status = $("#catalog-status"), empty = $("#catalog-empty");
  const first = (...values) => values.find(v => v !== undefined && v !== null && String(v).trim() !== "");
  const text = value => String(value ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const number = value => {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    const cleaned = String(value ?? "").replace(/\s/g, "").replace(/[^\d,.-]/g, "").replace(",", ".");
    const n = Number(cleaned);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const money = value => {
    const n = number(value);
    return n ? new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 0 }).format(n) + " ₴" : "Ціну уточнюйте";
  };
  const productLike = p => p && typeof p === "object" && !Array.isArray(p) &&
    Boolean(first(p.name_ukr, p.name, p.title, p.product_name, p.productName, p.artikul, p.sku, p.product_id));
  function extractRows(data, depth = 0, seen = new Set()) {
    if (!data || depth > 9 || typeof data !== "object" || seen.has(data)) return [];
    seen.add(data);
    if (Array.isArray(data)) {
      if (data.some(productLike)) return data.filter(productLike);
      return data.flatMap(v => extractRows(v, depth + 1, seen));
    }
    if (productLike(data)) return [data];
    const preferred = ["products", "items", "offers", "goods", "catalog", "result", "data", "rows", "list", "rests", "payload"];
    for (const key of preferred) {
      if (data[key] && typeof data[key] === "object") {
        const rows = extractRows(data[key], depth + 1, seen);
        if (rows.length) return rows;
      }
    }
    const values = Object.values(data);
    if (values.length && values.some(productLike)) return values.filter(productLike);
    for (const value of values) {
      const rows = extractRows(value, depth + 1, seen);
      if (rows.length) return rows;
    }
    return [];
  }
  function normalize(p, i) {
    const imageValue = first(p.images?.[0]?.url, p.images?.[0], p.image, p.image_url, p.picture, p.photo, p.img, p.url_image, p.photo_url,
      p.picture_url, p.imageUrl, p.u);
    const rawCategoryIds = String(first(p.categories_id, p.category_ids, p.categoryId, "")).split(",").map(x => x.trim()).filter(Boolean);
    const mappedPaths = rawCategoryIds.map(id => supplierCategories.get(id)).filter(Boolean);
    const mappedCategory = mappedPaths.sort((a, b) => b.split(" / ").length - a.split(" / ").length)[0];
    const categories = [mappedCategory, p.cat_top, p.cat_2l, p.cat, p.category_name, p.categoryName, p.category, p.group]
      .map(text).filter(Boolean);
    const category = [...new Set(categories)].join(" / ") || "Інше обладнання";
    // Yugtorg's "price" is in у.е.; "rrp" is the supplier's UAH retail price.
    // Never label the foreign-currency wholesale value as hryvnia.
    const price = first(p.rrp_uah, p.rrp, p.price_uah, p.retail_price, p.retailPrice,
      p.priceWithTax, p.price_with_tax, p.price, p.price_dealer, p.price1, p.price2, p.wholesale_price, p.cost, p.amount);
    return {
      id: String(first(p.id, p.product_id, p.productId, p.sku, p.code, p.artikul, i)),
      name: text(first(p.name_ukr, p.name, p.title, p.product_name, p.productName, p.label, p.model, p.artikul, "Товар каталогу")),
      sku: text(first(p.artikul, p.sku, p.code, p.article, p.vendor_code, "")),
      barcode: text(first(p.barcode, p.ean, "")),
      brand: text(first(p.brand, p.manufacturer, p.vendor, "")),
      category,
      categoryId: String(first(p.cat_id, p.category_id, p.categoryId, "")),
      price,
      image: typeof imageValue === "string" ? imageValue : "",
      stock: text(first(p.stock, p.rest, p.quantity, p.availability,
        p.count === "немає" ? "Немає в наявності" : (p.count ? (p.count === "+++" ? "В наявності" : p.count === "++" ? "Обмежена кількість" : p.count === "+" ? "Мала кількість" : p.count) : ""),
        p.in_stock ? "В наявності" : "", "Уточнюйте наявність")),
      description: text(first(p.description_ukr, p.description, p.short_description, p.shortDescription, "")),
      sourceUrl: text(first(p.sourceUrl, p.source_url, "")),
      raw: p
    };
  }
  const validImage = url => {
    if (!url) return "";
    if (url.startsWith("http://") || url.startsWith("https://")) return url;
    if (url.startsWith("//")) return "https:" + url;
    if (url.startsWith("/")) return "https://b2b.yugtorg.com" + url;
    return "https://b2b.yugtorg.com/image/data/" + url.split("/").pop();
  };
  const fallbackImage = product => {
    const value = (product.category + " " + product.name).toLocaleLowerCase("uk");
    if (/соняч|панел|solar/.test(value)) return "https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=900&q=82";
    if (/генератор|generator/.test(value)) return "https://images.unsplash.com/photo-1473341304170-971dccb5ac1e?auto=format&fit=crop&w=900&q=82";
    if (/акумулятор|акб|battery|lifepo/.test(value)) return "https://images.unsplash.com/photo-1497435334941-8c899ee9e8e9?auto=format&fit=crop&w=900&q=82";
    if (/зарядн|станц|power station/.test(value)) return "https://uk.ecoflow.com/cdn/shop/files/ecoflow-delta-2-max-portable-power-station-50811973960019_1780x.png?v=1776413281";
    return "https://images.unsplash.com/photo-1581092160562-40aa08e78837?auto=format&fit=crop&w=900&q=82";
  };
  const imagePlaceholder = media => {
    const ph = document.createElement("span");
    ph.className = "product-placeholder";
    ph.textContent = "EA";
    media.replaceChildren(ph);
  };
  const toast = message => {
    const el = $("#toast");
    if (!el) return;
    el.textContent = message; el.classList.add("show");
    clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 2300);
  };
  const categoryMatch = (p, filter) => {
    if (filter === "all") return true;
    const value = (p.category + " " + p.name + " " + p.brand).toLocaleLowerCase("uk");
    const groups = {
      batteries: ["акб", "акумулятор", "lifepo", "li-ion", "battery", "батаре"],
      inverters: ["інвертор", "inverter", "ups", "дбж", "безпереб"],
      solar: ["соняч", "панел", "фотоелект", "solar", "контролер", "фотомодул"],
      generators: ["генератор", "generator", "електростанц"],
      charging: ["зарядн", "станц", "power station", "зарядна станція"]
    };
    return (groups[filter] || []).some(word => value.includes(word));
  };
  const filtered = () => {
    let items = state.products.filter(p => {
      const q = state.query.toLocaleLowerCase("uk").trim();
      const searchable = [p.name, p.sku, p.barcode, p.brand, p.category, p.description].join(" ").toLocaleLowerCase("uk");
      const categoryOk = !state.category || p.category === state.category || p.category.startsWith(state.category + " / ");
      return (!q || searchable.includes(q)) && categoryOk && categoryMatch(p, state.filter);
    });
    if (state.sort === "name") items.sort((a, b) => a.name.localeCompare(b.name, "uk"));
    if (state.sort === "price-asc") items.sort((a, b) => (number(a.price) ?? Infinity) - (number(b.price) ?? Infinity));
    if (state.sort === "price-desc") items.sort((a, b) => (number(b.price) ?? -1) - (number(a.price) ?? -1));
    return items;
  };
  function renderCategories() {
    const select = $("#category-select");
    if (!select) return;
    const counts = new Map();
    for (const p of state.products) {
      const parts = p.category.split(" / ");
      for (let i = 0; i < parts.length; i++) {
        const path = parts.slice(0, i + 1).join(" / ");
        counts.set(path, (counts.get(path) || 0) + 1);
      }
    }
    const current = state.category;
    select.replaceChildren(new Option("Усі категорії (" + state.products.length.toLocaleString("uk-UA") + ")", ""));
    [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0], "uk")).forEach(([path, count]) => {
      const depth = path.split(" / ").length - 1;
      select.add(new Option((depth ? "— ".repeat(depth) : "") + path.split(" / ").at(-1) + " (" + count.toLocaleString("uk-UA") + ")", path));
    });
    select.value = current;
  }
  function render() {
    const items = filtered();
    const visible = items.slice(0, state.page * PAGE_SIZE);
    grid.replaceChildren();
    empty.hidden = items.length !== 0;
    if (empty.hidden) {
      for (const p of visible) {
        const card = document.createElement("article"); card.className = "product-card";
        const media = document.createElement("div"); media.className = "product-image";
        const imageUrl = validImage(p.image) || fallbackImage(p);
        const img = document.createElement("img");
        img.loading = "lazy"; img.decoding = "async"; img.alt = p.name; img.src = imageUrl;
        img.addEventListener("error", () => {
          if (img.dataset.fallbackApplied !== "true") {
            img.dataset.fallbackApplied = "true";
            img.src = fallbackImage(p);
          } else imagePlaceholder(media);
        });
        media.append(img);
        const body = document.createElement("div"); body.className = "product-body";
        const category = document.createElement("span"); category.className = "product-category"; category.textContent = p.category;
        const name = document.createElement("h3"); name.className = "product-name"; name.textContent = p.name;
        const brand = document.createElement("small"); brand.className = "product-brand"; brand.textContent = [p.brand, p.sku ? "Артикул: " + p.sku : ""].filter(Boolean).join(" · ");
        const description = document.createElement("p"); description.className = "product-description"; description.textContent = p.description || "Характеристики та комплектацію уточнюйте у менеджера.";
        const source = document.createElement("a"); source.className = "product-source"; source.href = p.sourceUrl || "#contacts"; source.target = p.sourceUrl ? "_blank" : "_self"; source.rel = "noopener noreferrer"; source.textContent = p.sourceUrl ? "Характеристики виробника ↗" : "Дізнатись більше";
        const meta = document.createElement("div"); meta.className = "product-meta";
        const price = document.createElement("b"); price.className = "product-price"; price.textContent = money(p.price);
        const stock = document.createElement("span"); stock.className = "product-stock"; stock.textContent = p.stock;
        meta.append(price, stock);
        const add = document.createElement("button"); add.type = "button"; add.className = "product-add"; add.textContent = "До кошика +"; add.addEventListener("click", () => addToCart(p));
        body.append(category, name, brand, description, source, meta, add); card.append(media, body); grid.append(card);
      }
    }
    status.textContent = items.length.toLocaleString("uk-UA") + " товарів знайдено · показано " + visible.length.toLocaleString("uk-UA") + " · категорій: " + new Set(state.products.map(p => p.category)).size.toLocaleString("uk-UA");
    const more = $("#load-more"); if (more) more.hidden = visible.length >= items.length;
    const count = $("#load-more-count"); if (count) count.textContent = Math.max(0, items.length - visible.length).toLocaleString("uk-UA");
  }
  const setStatus = (message, loading = false) => {
    status.textContent = loading ? "Завантажуємо повний каталог постачальника…" : message;
    status.hidden = false;
  };
  async function fetchCatalogPage(url, options) {
    let lastError;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch(url, options);
        if (response.ok) return response;
        let detail = "HTTP " + response.status;
        try {
          const error = await response.clone().json();
          if (error.details?.length) detail += " — " + error.details.join("; ");
        } catch (_) {}
        lastError = new Error(detail);
        if (response.status < 500 || attempt === 2) throw lastError;
      } catch (error) {
        lastError = error;
        if (attempt === 2) throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 700 * (attempt + 1)));
    }
    throw lastError || new Error("Не вдалося завантажити сторінку каталогу");
  }
  async function loadCatalog() {
    const PAGE_LIMIT = 250;
    const MAX_PAGES = 1000;
    const byId = new Map();
    let afterId = "";
    let page = 0;
    let directPaged = false;
    setStatus("", true);
    state.products = [];
    try {
      while (page < MAX_PAGES) {
        const params = new URLSearchParams();
        params.set("limit", String(PAGE_LIMIT));
        params.set("noresize", "1");
        if (afterId) params.set("after_id", afterId);
        const response = await fetchCatalogPage("/api/catalog?" + params.toString(), {
          headers: { Accept: "application/json" },
          cache: "no-store"
        });
        if (!response.ok) {
          let detail = "HTTP " + response.status;
          try { const error = await response.json(); if (error.details?.length) detail += " — " + error.details.join("; "); } catch (_) {}
          throw new Error(detail);
        }
        const data = await response.json();
        const rows = extractRows(data);
        if (!rows.length) {
          if (page === 0) throw new Error("API відповів, але список товарів не розпізнано");
          break;
        }
        directPaged = response.headers.get("X-Catalog-Paginated") === "true";
        const normalized = rows.map(normalize).filter(p => p.name);
        for (const product of normalized) byId.set(product.id, product);
        state.products = [...byId.values()];
        page++;
        renderCategories();
        render();
        setStatus("Завантажено " + state.products.length.toLocaleString("uk-UA") + " товарів" +
          (directPaged ? " · сторінка " + page + " · триває синхронізація…" : " · резервний каталог"), true);

        // A legacy snapshot is already a complete response; never page it again.
        if (!directPaged || rows.length < PAGE_LIMIT) break;
        const last = rows[rows.length - 1];
        const nextAfterId = String(first(last.product_id, last.productId, last.id, last.ID, last.product?.id, last.product?.product_id));
        if (!nextAfterId || nextAfterId === "undefined" || nextAfterId === afterId) {
          throw new Error("Не вдалося визначити product_id для наступної сторінки Yugtorg");
        }
        afterId = nextAfterId;
      }
      if (page >= MAX_PAGES) throw new Error("Досягнуто захисний ліміт сторінок; перевірте параметри пагінації Yugtorg");
      if (!state.products.length) throw new Error("Постачальник не повернув жодного товару");
      status.textContent = "Каталог завантажено: " + state.products.length.toLocaleString("uk-UA") + " товарів";
      $("#catalog-footnote").textContent = "Дані отримано з " + (directPaged ? "Yugtorg API" : "резервного каталогу") +
        ". Перед оплатою менеджер підтвердить актуальну ціну та наявність.";
      renderCategories();
      render();
    } catch (error) {
      if (state.products.length) {
        status.textContent = "Завантажено " + state.products.length.toLocaleString("uk-UA") +
          " товарів; повна синхронізація перервана: " + (error.message || "помилка");
        $("#catalog-footnote").textContent = "Показана частина каталогу. Перевірте API-ключ, ліміти та пагінацію постачальника.";
        renderCategories();
        render();
      } else {
        state.products = FEATURED_PRODUCTS.map(normalize);
        renderCategories();
        render();
        status.textContent = "Показано " + state.products.length + " перевірених зразків обладнання · каталог постачальника тимчасово недоступний";
        $("#catalog-footnote").textContent = "Це довідкові позиції за даними виробників, а не підтверджений залишок Yugtorg. Ціну, наявність і точну комплектацію підтверджує менеджер.";
        empty.hidden = true;
      }
    }
  }
  function saveCart() {
    try { localStorage.setItem("ea-cart", JSON.stringify(state.cart.map(({ id, name, price, category, qty }) => ({ id, name, price, category, qty })))); } catch (_) {}
  }
  function restoreCart() {
    try {
      const items = JSON.parse(localStorage.getItem("ea-cart") || "[]");
      if (Array.isArray(items)) state.cart = items.filter(p => p && p.id && p.name && Number(p.qty) > 0).slice(0, 100);
    } catch (_) { state.cart = []; }
  }
  function addToCart(product) {
    const existing = state.cart.find(x => x.id === product.id);
    if (existing) existing.qty++; else state.cart.push({ id: product.id, name: product.name, sku: product.sku, price: product.price, category: product.category, qty: 1 });
    renderCart(); toast("Додано до кошика");
  }
  function renderCart() {
    const checkout = $("#checkout-form"); if (checkout) checkout.hidden = state.cart.length === 0;
    const count = state.cart.reduce((n, p) => n + p.qty, 0);
    $$(".cart-count").forEach(el => el.textContent = count);
    const list = $("#cart-items"); list.replaceChildren();
    if (!state.cart.length) {
      const msg = document.createElement("p"); msg.className = "cart-empty"; msg.textContent = "Ваш кошик поки порожній."; list.append(msg);
    } else {
      state.cart.forEach(p => {
        const row = document.createElement("div"); row.className = "cart-row";
        const info = document.createElement("div"); const name = document.createElement("b"); name.textContent = p.name;
        const small = document.createElement("small"); small.textContent = p.qty + " × " + money(p.price); info.append(name, small);
        const controls = document.createElement("div"); controls.className = "cart-quantity";
        const minus = document.createElement("button"); minus.type = "button"; minus.textContent = "−"; minus.setAttribute("aria-label", "Зменшити кількість"); minus.addEventListener("click", () => changeQty(p.id, -1));
        const qty = document.createElement("span"); qty.textContent = p.qty;
        const plus = document.createElement("button"); plus.type = "button"; plus.textContent = "+"; plus.setAttribute("aria-label", "Збільшити кількість"); plus.addEventListener("click", () => changeQty(p.id, 1));
        controls.append(minus, qty, plus); row.append(info, controls); list.append(row);
      });
    }
    const allPricesKnown = state.cart.length > 0 && state.cart.every(p => number(p.price) !== null);
    const total = state.cart.reduce((n, p) => n + (number(p.price) || 0) * p.qty, 0);
    $("#cart-total").textContent = allPricesKnown ? money(total) : (state.cart.length ? "Уточнимо ціну" : "0 ₴");
    saveCart();
  }
  function changeQty(id, delta) {
    const item = state.cart.find(p => p.id === id); if (!item) return;
    item.qty += delta; if (item.qty <= 0) state.cart = state.cart.filter(p => p.id !== id);
    renderCart();
  }
  const checkoutForm = $("#checkout-form");
  if (checkoutForm) checkoutForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!state.cart.length) return toast("Кошик порожній");
    const button = checkoutForm.querySelector('button[type="submit"]');
    const payload = {
      customer: {
        name: $("#checkout-name").value.trim(),
        phone: $("#checkout-phone").value.trim(),
        city: $("#checkout-city").value.trim(),
        delivery: $("#checkout-delivery").value,
        deliveryDetails: $("#checkout-delivery-details").value.trim(),
        website: $("#checkout-website").value.trim(),
        comment: $("#checkout-comment").value.trim()
      },
      items: state.cart.map(p => ({ id: p.id, name: p.name, sku: p.sku || "", quantity: p.qty, displayedPrice: number(p.price) }))
    };
    if (!payload.customer.name || !payload.customer.phone || !payload.customer.city) {
      toast("Заповніть ім’я, телефон і місто"); return;
    }
    button.disabled = true; button.textContent = "Надсилаємо…";
    try {
      const response = await fetch("/api/order", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "Не вдалося надіслати замовлення");
      state.cart = []; renderCart(); checkoutForm.reset();
      const confirmation = $("#checkout-result");
      confirmation.textContent = "Заявку " + result.orderId + " прийнято. Менеджер зв’яжеться для підтвердження ціни, наявності та доставки.";
      confirmation.hidden = false;
      toast("Заявку надіслано");
    } catch (error) {
      toast(error.message || "Помилка оформлення");
    } finally {
      button.disabled = false; button.textContent = "Надіслати заявку";
    }
  });
  function openCart() { $("#cart-drawer").classList.add("open"); $("#cart-backdrop").classList.add("open"); $("#cart-drawer").setAttribute("aria-hidden", "false"); document.body.style.overflow = "hidden"; }
  function closeCart() { $("#cart-drawer").classList.remove("open"); $("#cart-backdrop").classList.remove("open"); $("#cart-drawer").setAttribute("aria-hidden", "true"); document.body.style.overflow = ""; }
  $$(".cart-open").forEach(b => b.addEventListener("click", openCart));
  $$(".cart-close").forEach(b => b.addEventListener("click", closeCart));
  $("#cart-backdrop").addEventListener("click", closeCart);
  $("#product-search").addEventListener("input", e => { state.query = e.target.value; state.page = 1; render(); });
  $("#product-sort").addEventListener("change", e => { state.sort = e.target.value; state.page = 1; render(); });
  const catSelect = $("#category-select");
  if (catSelect) catSelect.addEventListener("change", e => { state.category = e.target.value; state.filter = "all"; $(".chip").forEach(x => x.classList.toggle("active", x.dataset.filter === "all")); state.page = 1; render(); });
  $$("[data-category]").forEach(card => card.addEventListener("click", () => {
    const label = (card.dataset.category + " " + card.textContent).toLocaleLowerCase("uk");
    state.category = ""; state.page = 1;
    state.filter = label.includes("соняч") ? "solar" : label.includes("акб") || label.includes("акумулятор") ? "batteries" : label.includes("ups") || label.includes("інвертор") ? "inverters" : "generators";
    if (catSelect) catSelect.value = "";
    $(".chip").forEach(x => x.classList.toggle("active", x.dataset.filter === state.filter));
    render();
  }));
  $$(".chip").forEach(b => b.addEventListener("click", () => {
    $$(".chip").forEach(x => x.classList.remove("active")); b.classList.add("active");
    state.filter = b.dataset.filter; state.page = 1; render();
  }));
  $$("#reset-filters").forEach(b => b.addEventListener("click", () => {
    state.filter = "all"; state.category = ""; state.query = ""; state.page = 1;
    $("#product-search").value = ""; if (catSelect) catSelect.value = "";
    $$(".chip").forEach(x => x.classList.toggle("active", x.dataset.filter === "all")); render();
  }));
  const more = $("#load-more"); if (more) more.addEventListener("click", () => { state.page++; render(); });
  $(".menu-toggle").addEventListener("click", () => $(".nav").classList.toggle("open"));
  $$(".nav a").forEach(a => a.addEventListener("click", () => $(".nav").classList.remove("open")));
  // Render curated products immediately; supplier sync replaces them when its feed responds.
  state.products = FEATURED_PRODUCTS.map(normalize);
  renderCategories();
  render();
  restoreCart(); renderCart(); loadSupplierCategories(); loadCatalog();
})();