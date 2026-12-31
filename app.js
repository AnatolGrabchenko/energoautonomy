(() => {
  const cfg = window.ENERGO_CONFIG || {};
  const API = String(cfg.apiBase || "https://energoautonomy.vercel.app").replace(/\/$/, "");
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const state = { products: [], filter: "all", query: "", sort: "default", cart: [] };
  const grid = $("#product-grid"), status = $("#catalog-status"), empty = $("#catalog-empty");
  const money = value => {
    const n = Number(String(value ?? "").replace(/[^0-9.,]/g,"").replace(",","."));
    return Number.isFinite(n) && n > 0 ? new Intl.NumberFormat("uk-UA",{maximumFractionDigits:0}).format(n) + " ₴" : "Ціну уточнюйте";
  };
  const first = (...values) => values.find(v => v !== undefined && v !== null && String(v).trim() !== "");
  const unwrap = (data, depth=0) => {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== "object" || depth > 5) return [];
    for (const key of ["products","items","offers","goods","catalog","result","data","rows","list"]) {
      const found = unwrap(data[key], depth+1);
      if (found.length) return found;
    }
    for (const value of Object.values(data)) {
      const found = unwrap(value, depth+1);
      if (found.length) return found;
    }
    return [];
  };
  const normalize = (p, i) => {
    const image = first(p.image,p.image_url,p.picture,p.photo,p.img,p.images?.[0]?.url,p.images?.[0],p.picture_url,p.u);
    const price = first(p.price,p.price_uah,p.priceWithTax,p.price_with_tax,p.retail_price,p.retailPrice,p.cost,p.amount);
    const name = first(p.name,p.title,p.product_name,p.productName,p.label,p.model, "Товар каталогу");
    return {
      id: String(first(p.id,p.product_id,p.productId,p.sku,p.code,i)),
      name: String(name),
      sku: String(first(p.sku,p.code,p.article,p.vendor_code,"")),
      brand: String(first(p.brand,p.manufacturer,p.vendor,"")),
      category: String(first(p.category_name,p.category,p.categoryName,p.group,"Обладнання")),
      price: price,
      image: typeof image === "string" ? image : "",
      stock: String(first(p.stock,p.quantity,p.availability,p.in_stock ? "В наявності" : "", "Уточнюйте наявність")),
      raw: p
    };
  };
  const validImage = url => {
    if (!url) return "";
    if (/^https?:\/\//i.test(url)) return url;
    if (url.startsWith("//")) return "https:" + url;
    if (url.startsWith("/")) return API + url;
    return "https://b2b.yugtorg.com/image/data/" + url.replace(/^.*\//,"");
  };
  const toast = message => {
    const el = $("#toast"); el.textContent = message; el.classList.add("show");
    clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 2300);
  };
  const filtered = () => {
    let items = state.products.filter(p => {
      const q = state.query.toLocaleLowerCase("uk");
      const text = [p.name,p.sku,p.brand,p.category].join(" ").toLocaleLowerCase("uk");
      const matchesQ = !q || text.includes(q);
      const matchesF = state.filter === "all" || text.includes(state.filter.toLocaleLowerCase("uk"));
      return matchesQ && matchesF;
    });
    if (state.sort === "name") items.sort((a,b)=>a.name.localeCompare(b.name,"uk"));
    if (state.sort === "price-asc") items.sort((a,b)=>(Number(a.price)||Infinity)-(Number(b.price)||Infinity));
    if (state.sort === "price-desc") items.sort((a,b)=>(Number(b.price)||0)-(Number(a.price)||0));
    return items.slice(0, 24);
  };
  const render = () => {
    const items = filtered();
    grid.innerHTML = "";
    empty.hidden = items.length !== 0;
    if (!items.length) return;
    for (const p of items) {
      const card = document.createElement("article"); card.className = "product-card";
      const img = validImage(p.image);
      const imageHTML = img ? '<img loading="lazy" alt="" src="'+img.replace(/"/g,"&quot;")+'">' : '<span class="product-placeholder">EA</span>';
      card.innerHTML = '<div class="product-image">'+imageHTML+'<span class="product-badge">ENERGO PICK</span></div><div class="product-body"><span class="product-category"></span><h3 class="product-name"></h3><div class="product-meta"><b class="product-price"></b><span class="product-stock"></span></div><button class="product-add" type="button">Додати до кошика +</button></div>';
      $(".product-category",card).textContent = p.category;
      $(".product-name",card).textContent = p.name;
      $(".product-price",card).textContent = money(p.price);
      $(".product-stock",card).textContent = p.stock;
      $(".product-add",card).addEventListener("click",()=>addToCart(p));
      const image = $("img",card); if(image) image.addEventListener("error",()=>{image.remove();$(".product-image",card).insertAdjacentHTML("beforeend",'<span class="product-placeholder">EA</span>')},{once:true});
      grid.appendChild(card);
    }
  };
  const setStatus = (message, loading=false) => {
    status.innerHTML = loading ? '<span class="loader"></span> ' + message : message;
    status.hidden = false;
  };
  async function loadCatalog() {
    setStatus("Завантажуємо актуальний каталог постачальника…", true);
    const endpoints = [API + "/api/yugtorg-catalog", API + "/shop_data.json"];
    let lastError = "";
    for (const url of endpoints) {
      try {
        const response = await fetch(url,{headers:{Accept:"application/json"},cache:"no-store"});
        if (!response.ok) throw new Error("HTTP " + response.status);
        const data = await response.json();
        const rows = unwrap(data);
        if (!rows.length) throw new Error("У відповіді API немає товарів");
        state.products = rows.map(normalize).filter(p=>p.name);
        status.textContent = state.products.length.toLocaleString("uk-UA") + " товарів у каталозі";
        render(); return;
      } catch (error) { lastError = error.message || "Помилка завантаження"; }
    }
    setStatus("Не вдалося завантажити каталог постачальника. " + lastError + " — перевіряємо API та ключ доступу.");
    $("#catalog-footnote").textContent = "Каталог не підміняємо демо-товарами. Після відновлення API тут з'являться актуальні позиції, ціни та фото.";
    empty.hidden = false;
  }
  function addToCart(product) {
    const existing = state.cart.find(x=>x.id===product.id);
    if(existing) existing.qty++; else state.cart.push({...product,qty:1});
    renderCart(); toast("Додано до кошика");
  }
  function renderCart() {
    const count = state.cart.reduce((n,p)=>n+p.qty,0);
    $$(".cart-count").forEach(el=>el.textContent=count);
    const list=$("#cart-items");
    if(!state.cart.length){list.innerHTML='<p class="cart-empty">Ваш кошик поки порожній.</p>';}
    else {
      list.innerHTML="";
      state.cart.forEach(p=>{
        const row=document.createElement("div");row.className="cart-row";
        const name=document.createElement("div");const b=document.createElement("b");b.textContent=p.name;const small=document.createElement("small");small.textContent="Кількість: "+p.qty+" · "+money(p.price);name.append(b,small);
        const remove=document.createElement("button");remove.type="button";remove.textContent="Видалити";remove.addEventListener("click",()=>{state.cart=state.cart.filter(x=>x.id!==p.id);renderCart();});
        row.append(name,remove);list.append(row);
      });
    }
    const numeric=state.cart.reduce((n,p)=>n+(Number(String(p.price??"").replace(/[^0-9.,]/g,"").replace(",","."))||0)*p.qty,0);
    $("#cart-total").textContent=numeric?money(numeric):"За узгодженням";
    const orderText=state.cart.map(p=>p.name+" × "+p.qty).join("%0A");
    $(".checkout-link").href="https://t.me/share/url?url="+encodeURIComponent("https://energoautonomy.ua")+"&text="+encodeURIComponent("Замовлення ENERGOAUTONOMY:\n"+state.cart.map(p=>p.name+" × "+p.qty).join("\n"));
  }
  function openCart(){ $("#cart-drawer").classList.add("open");$("#cart-backdrop").classList.add("open");$("#cart-drawer").setAttribute("aria-hidden","false");document.body.style.overflow="hidden"; }
  function closeCart(){ $("#cart-drawer").classList.remove("open");$("#cart-backdrop").classList.remove("open");$("#cart-drawer").setAttribute("aria-hidden","true");document.body.style.overflow=""; }
  $$(".cart-open").forEach(b=>b.addEventListener("click",openCart));
  $$(".cart-close").forEach(b=>b.addEventListener("click",closeCart));
  $("#cart-backdrop").addEventListener("click",closeCart);
  $("#product-search").addEventListener("input",e=>{state.query=e.target.value;render();});
  $("#product-sort").addEventListener("change",e=>{state.sort=e.target.value;render();});
  $$(".chip").forEach(b=>b.addEventListener("click",()=>{$$(".chip").forEach(x=>x.classList.remove("active"));b.classList.add("active");state.filter=b.dataset.filter;render();}));
  $$("[data-category]").forEach(a=>a.addEventListener("click",()=>{state.filter=a.dataset.category.includes("АКБ")?"АКБ":a.dataset.category.includes("UPS")?"інвертор":a.dataset.category.includes("Сонячна")?"соняч":"генератор";$$(".chip").forEach(x=>x.classList.toggle("active",x.dataset.filter===state.filter));}));
  $("#reset-filters").addEventListener("click",()=>{state.filter="all";state.query="";$("#product-search").value="";$$(".chip").forEach(x=>x.classList.toggle("active",x.dataset.filter==="all"));render();});
  $(".menu-toggle").addEventListener("click",()=>$(".nav").classList.toggle("open"));
  $$(".nav a").forEach(a=>a.addEventListener("click",()=>$(".nav").classList.remove("open")));
  renderCart(); loadCatalog();
})();