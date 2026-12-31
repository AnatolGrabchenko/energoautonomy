(() => {
  "use strict";
  const cfg = window.ENERGO_CONFIG || {};
  const API = String(cfg.apiBase || "https://energoautonomy.vercel.app").replace(/\/$/, "");
  const PAGE_SIZE = 24;
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const state = { products: [], filter: "all", query: "", sort: "default", page: 1, cart: [] };
  const grid = $("#product-grid"), status = $("#catalog-status"), empty = $("#catalog-empty");
  const money = value => {
    const n = Number(String(value ?? "").replace(/[^\d,.-]/g, "").replace(",", "."));
    return Number.isFinite(n) && n > 0 ? new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 0 }).format(n) + " ₴" : "Ціну уточнюйте";
  };
  const numericPrice = value => {
    const n = Number(String(value ?? "").replace(/[^\d,.-]/g, "").replace(",", "."));
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const first = (...values) => values.find(v => v !== undefined && v !== null && String(v).trim() !== "");
  const unwrap = (data, depth = 0) => {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== "object" || depth > 6) return [];
    for (const key of ["products", "items", "offers", "goods", "catalog", "result", "data", "rows", "list"]) {
      const found = unwrap(data[key], depth + 1);
      if (found.length) return found;
    }
    return [];
  };
  const normalize = (p, i) => {
    const image = first(p.image, p.image_url, p.picture, p.photo, p.img, p.images?.[0]?.url, p.images?.[0], p.picture_url, p.u);
    return {
      id: String(first(p.id, p.product_id, p.productId, p.sku, p.code, i)),
      name: String(first(p.name, p.title, p.product_name, p.productName, p.label, p.model, "Товар каталогу")),
      sku: String(first(p.sku, p.code, p.article, p.vendor_code, "")),
      brand: String(first(p.brand, p.manufacturer, p.vendor, "")),
      category: String(first(p.category_name, p.category, p.categoryName, p.group, "Обладнання")),
      price: first(p.price, p.price_uah, p.priceWithTax, p.price_with_tax, p.retail_price, p.retailPrice, p.cost, p.amount),
      image: typeof image === "string" ? image : "",
      stock: String(first(p.stock, p.quantity, p.availability, p.in_stock ? "В наявності" : "", "Уточнюйте наявність")),
      raw: p
    };
  };
  const validImage = url => {
    if (!url) return "";
    if (/^https?:\/\//i.test(url)) return url;
    if (url.startsWith("//")) return "https:" + url;
    if (url.startsWith("/")) return API + url;
    return "https://b2b.yugtorg.com/image/data/" + url.replace(/^.*\//, "");
  };
  const toast = message => {
    const el = $("#toast");
    if (!el) return;
    el.textContent = message; el.classList.add("show");
    clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 2300);
  };
  const categoryMatch = (product, filter) => {
    if (filter === "all") return true;
    const text = (product.category + " " + product.name + " " + product.brand).toLocaleLowerCase("uk");
    const groups = {
      batteries: ["акб", "акумулятор", "lifepo", "li-ion", "battery", "батаре"],
      inverters: ["інвертор", "inverter", "ups", "дбж", "безпереб"],
      solar: ["соняч", "панел", "фотоелект", "solar", "контролер", "фотомодул"],
      generators: ["генератор", "generator", "електростанц"],
      charging: ["зарядн", "станц", "power station", "зарядна станція"]
    };
    return (groups[filter] || []).some(word => text.includes(word));
  };
  const filtered = () => {
    let items = state.products.filter(p => {
      const q = state.query.toLocaleLowerCase("uk").trim();
      const text = [p.name, p.sku, p.brand, p.category].join(" ").toLocaleLowerCase("uk");
      return (!q || text.includes(q)) && categoryMatch(p, state.filter);
    });
    if (state.sort === "name") items.sort((a, b) => a.name.localeCompare(b.name, "uk"));
    if (state.sort === "price-asc") items.sort((a, b) => (numericPrice(a.price) ?? Infinity) - (numericPrice(b.price) ?? Infinity));
    if (state.sort === "price-desc") items.sort((a, b) => (numericPrice(b.price) ?? -1) - (numericPrice(a.price) ?? -1));
    return items;
  };
  const render = () => {
    const items = filtered();
    const visible = items.slice(0, state.page * PAGE_SIZE);
    grid.replaceChildren();
    empty.hidden = items.length !== 0;
    if (empty.hidden) {
      for (const p of visible) {
        const card = document.createElement("article"); card.className = "product-card";
        const media = document.createElement("div"); media.className = "product-image";
        const imageUrl = validImage(p.image);
        if (imageUrl) {
          const img = document.createElement("img"); img.loading = "lazy"; img.alt = p.name; img.src = imageUrl;
          img.addEventListener("error", () => { img.remove(); const placeholder = document.createElement("span"); placeholder.className = "product-placeholder"; placeholder.textContent = "EA"; media.append(placeholder); }, { once: true });
          media.append(img);
        } else {
          const placeholder = document.createElement("span"); placeholder.className = "product-placeholder"; placeholder.textContent = "EA"; media.append(placeholder);
        }
        const body = document.createElement("div"); body.className = "product-body";
        const category = document.createElement("span"); category.className = "product-category"; category.textContent = p.category;
        const name = document.createElement("h3"); name.className = "product-name"; name.textContent = p.name;
        const meta = document.createElement("div"); meta.className = "product-meta";
        const price = document.createElement("b"); price.className = "product-price"; price.textContent = money(p.price);
        const stock = document.createElement("span"); stock.className = "product-stock"; stock.textContent = p.stock;
        meta.append(price, stock);
        const add = document.createElement("button"); add.type = "button"; add.className = "product-add"; add.textContent = "До кошика +"; add.addEventListener("click", () => addToCart(p));
        body.append(category, name, meta, add); card.append(media, body); grid.append(card);
      }
    }
    status.textContent = items.length.toLocaleString("uk-UA") + " товарів знайдено · показано " + visible.length.toLocaleString("uk-UA");
    const more = $("#load-more");
    if (more) more.hidden = visible.length >= items.length;
    const count = $("#load-more-count");
    if (count) count.textContent = Math.max(0, items.length - visible.length).toLocaleString("uk-UA");
  };
  const setStatus = (message, loading = false) => {
    status.textContent = loading ? "Завантажуємо актуальний каталог постачальника…" : message;
    status.hidden = false;
  };
  async function loadCatalog() {
    setStatus("", true);
    const endpoints = [API + "/api/yugtorg-catalog", API + "/shop_data.json"];
    let lastError = "";
    for (const url of endpoints) {
      try {
        const response = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store" });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const data = await response.json();
        const rows = unwrap(data);
        if (!rows.length) throw new Error("У відповіді API немає товарів");
        state.products = rows.map(normalize).filter(p => p.name);
        $("#catalog-footnote").textContent = "Каталог синхронізується з постачальником. Наявність та фінальну ціну підтверджує менеджер.";
        render();
        return;
      } catch (error) { lastError = error.message || "Помилка завантаження"; }
    }
    setStatus("Не вдалося завантажити каталог. " + lastError);
    $("#catalog-footnote").textContent = "Каталог не замінюємо демонстраційними товарами. Перевіряємо підключення до постачальника.";
    empty.hidden = false;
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
    if (existing) existing.qty++; else state.cart.push({ id: product.id, name: product.name, price: product.price, category: product.category, qty: 1 });
    renderCart(); toast("Додано до кошика");
  }
  function renderCart() {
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
    const total = state.cart.reduce((n, p) => n + (numericPrice(p.price) || 0) * p.qty, 0);
    $("#cart-total").textContent = total ? money(total) : "За узгодженням";
    const lines = state.cart.map(p => p.name + " × " + p.qty + " — " + money(p.price)).join("\n");
    const link = $(".checkout-link");
    link.href = "https://t.me/share/url?url=" + encodeURIComponent("https://energoautonomy.ua") + "&text=" + encodeURIComponent("Запит щодо замовлення ENERGOAUTONOMY:\n" + lines + "\n\nПрошу підтвердити наявність, ціну та доставку.");
    saveCart();
  }
  function changeQty(id, delta) {
    const item = state.cart.find(p => p.id === id); if (!item) return;
    item.qty += delta; if (item.qty <= 0) state.cart = state.cart.filter(p => p.id !== id);
    renderCart();
  }
  function openCart() { $("#cart-drawer").classList.add("open"); $("#cart-backdrop").classList.add("open"); $("#cart-drawer").setAttribute("aria-hidden", "false"); document.body.style.overflow = "hidden"; }
  function closeCart() { $("#cart-drawer").classList.remove("open"); $("#cart-backdrop").classList.remove("open"); $("#cart-drawer").setAttribute("aria-hidden", "true"); document.body.style.overflow = ""; }
  $$(".cart-open").forEach(b => b.addEventListener("click", openCart));
  $$(".cart-close").forEach(b => b.addEventListener("click", closeCart));
  $("#cart-backdrop").addEventListener("click", closeCart);
  $("#product-search").addEventListener("input", e => { state.query = e.target.value; state.page = 1; render(); });
  $("#product-sort").addEventListener("change", e => { state.sort = e.target.value; state.page = 1; render(); });
  $$(".chip").forEach(b => b.addEventListener("click", () => {
    $$(".chip").forEach(x => x.classList.remove("active")); b.classList.add("active");
    state.filter = b.dataset.filter; state.page = 1; render();
  }));
  $$("[data-category]").forEach(a => a.addEventListener("click", () => {
    const label = (a.dataset.category + " " + a.textContent).toLocaleLowerCase("uk");
    state.filter = label.includes("акб") || label.includes("акумулятор") ? "batteries" : label.includes("соняч") ? "solar" : label.includes("ups") || label.includes("інвертор") ? "inverters" : "generators";
    $$(".chip").forEach(x => x.classList.toggle("active", x.dataset.filter === state.filter));
    state.page = 1; render();
  }));
  $("#reset-filters").addEventListener("click", () => {
    state.filter = "all"; state.query = ""; state.page = 1; $("#product-search").value = "";
    $$(".chip").forEach(x => x.classList.toggle("active", x.dataset.filter === "all")); render();
  });
  const more = $("#load-more"); if (more) more.addEventListener("click", () => { state.page++; render(); });
  $(".menu-toggle").addEventListener("click", () => $(".nav").classList.toggle("open"));
  $$(".nav a").forEach(a => a.addEventListener("click", () => $(".nav").classList.remove("open")));
  restoreCart(); renderCart(); loadCatalog();
})();