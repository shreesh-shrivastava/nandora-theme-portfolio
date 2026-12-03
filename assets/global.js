/* Nandora theme — behaviour.
   Progressive enhancement: without JavaScript, links and forms still work
   (add to bag posts the form, the bag icon opens the bag page). */
(function () {
  'use strict';

  var theme = window.theme || { routes: {}, strings: {} };
  var S = theme.strings || {};
  var R = theme.routes || {};

  /* ---------------- Helpers ---------------- */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function on(el, ev, fn, opts) { if (el) el.addEventListener(ev, fn, opts); }
  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function moneyFormatString() {
    var f = theme.moneyFormat || '₹{{amount}}';
    var t = document.createElement('textarea');
    t.innerHTML = String(f).replace(/<[^>]*>/g, '');
    return t.value;
  }
  function formatMoney(cents) {
    var format = moneyFormatString();
    var value = Number(cents || 0) / 100;
    function delim(num, decimals, thousands, decimal) {
      var parts = num.toFixed(decimals).split('.');
      var intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
      return parts[1] ? intPart + decimal + parts[1] : intPart;
    }
    return format.replace(/\{\{\s*(\w+)\s*\}\}/, function (_, key) {
      switch (key) {
        case 'amount_no_decimals': return delim(value, 0, ',', '.');
        case 'amount_with_comma_separator': return delim(value, 2, '.', ',');
        case 'amount_no_decimals_with_comma_separator': return delim(value, 0, '.', ',');
        case 'amount_with_apostrophe_separator': return delim(value, 2, "'", '.');
        default: return delim(value, 2, ',', '.');
      }
    });
  }

  function safeUrl(u) {
    try {
      var url = new URL(u, window.location.origin);
      return (url.protocol === 'https:' || url.protocol === 'http:') ? url.toString() : '';
    } catch (e) { return ''; }
  }
  function sizedImage(src, width) {
    var u = safeUrl(src);
    if (!u) return '';
    try { var url = new URL(u); url.searchParams.set('width', String(width)); return url.toString(); } catch (e) { return u; }
  }

  var toastTimer;
  function toast(msg) {
    var t = $('[data-toast]'); if (!t) return;
    $('[data-toast-text]', t).textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2000);
  }

  function shake(el) {
    if (!el) return;
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
  }

  /* ---------------- Header: follow announcement bar, hide on scroll down ---------------- */
  var header = $('[data-header]');
  var announcement = $('.announcement');
  var lastY = window.scrollY;
  function placeHeader() {
    if (!header) return;
    var y = window.scrollY;
    if (announcement) {
      var bottom = announcement.getBoundingClientRect().bottom;
      header.style.top = Math.max(10, bottom + 8) + 'px';
    }
    var hide = y > lastY && y > 160 && !document.body.classList.contains('has-dialog');
    header.classList.toggle('is-hidden', hide);
    var back = $('[data-back]');
    if (back) back.classList.toggle('is-hidden', hide);
    lastY = y;
  }
  on(window, 'scroll', placeHeader, { passive: true });
  placeHeader();

  /* ---------------- Dialogs (menu, bag, search, sheets) ---------------- */
  function openDialog(d) {
    if (!d || d.open) return;
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    document.body.classList.add('has-dialog');
    var focusTarget = $('input[type="search"]', d);
    if (focusTarget) setTimeout(function () { focusTarget.focus(); }, 60);
  }
  function closeDialog(d) {
    if (!d) return;
    if (typeof d.close === 'function' && d.open) d.close(); else d.removeAttribute('open');
  }
  $$('dialog').forEach(function (d) {
    on(d, 'close', function () {
      if (!$$('dialog').some(function (x) { return x.open; })) document.body.classList.remove('has-dialog');
    });
    // Tap on the dark backdrop closes it
    on(d, 'click', function (e) {
      if (e.target !== d) return;
      var r = d.getBoundingClientRect();
      var inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside) closeDialog(d);
    });
  });
  on(document, 'click', function (e) {
    var opener = e.target.closest('[data-open-dialog]');
    if (opener) {
      var d = document.getElementById(opener.getAttribute('data-open-dialog'));
      if (d) { e.preventDefault(); openDialog(d); }
      return;
    }
    var closer = e.target.closest('[data-close-dialog]');
    if (closer) { closeDialog(closer.closest('dialog')); return; }
    // Following a link inside the menu closes it (same-page anchors)
    var menuLink = e.target.closest('#MenuDrawer a[href^="#"]');
    if (menuLink) closeDialog($('#MenuDrawer'));
  });

  /* ---------------- Swipe galleries: dots follow the scroll ---------------- */
  function bindSlides(root) {
    $$('[data-slides]', root).forEach(function (slides) {
      if (slides.__bound) return; slides.__bound = true;
      var dots = slides.parentNode && $('[data-dots]', slides.parentNode);
      if (!dots) return;
      var raf;
      on(slides, 'scroll', function () {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(function () {
          var i = Math.round(slides.scrollLeft / Math.max(1, slides.clientWidth));
          $$('i', dots).forEach(function (d, j) { d.classList.toggle('on', j === i); });
        });
      }, { passive: true });
    });
  }
  bindSlides(document);

  /* ---------------- Wishlist (saved on this device) ---------------- */
  var WKEY = 'nandora:wishlist';
  function getWish() {
    try { var v = JSON.parse(localStorage.getItem(WKEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function setWish(list) { try { localStorage.setItem(WKEY, JSON.stringify(list)); } catch (e) { /* private mode */ } }
  function syncHearts(root) {
    var list = getWish();
    $$('[data-wishlist]', root).forEach(function (b) {
      b.setAttribute('aria-pressed', list.indexOf(b.getAttribute('data-wishlist')) > -1 ? 'true' : 'false');
    });
  }
  syncHearts(document);
  on(document, 'click', function (e) {
    var b = e.target.closest('[data-wishlist]'); if (!b) return;
    e.preventDefault();
    var h = b.getAttribute('data-wishlist'); var list = getWish(); var i = list.indexOf(h);
    if (i > -1) { list.splice(i, 1); toast(S.removed); } else { list.unshift(h); toast(S.saved); }
    setWish(list.slice(0, 60));
    syncHearts(document);
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    if (b.hasAttribute('data-wishlist-remove')) renderWishlistPage();
  });

  function renderWishlistPage() {
    var grid = $('[data-wishlist-grid]'); if (!grid) return;
    var empty = $('[data-wishlist-empty]');
    var list = getWish();
    if (!list.length) { grid.innerHTML = ''; if (empty) empty.hidden = false; return; }
    if (empty) empty.hidden = true;
    Promise.all(list.map(function (handle) {
      return fetch((R.root || '/') + 'products/' + encodeURIComponent(handle) + '.js', { headers: { Accept: 'application/json' } })
        .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    })).then(function (products) {
      var html = products.filter(Boolean).map(function (p) {
        var img = p.featured_image ? sizedImage(p.featured_image, 600) : '';
        var url = safeUrl(p.url) || '#';
        var sale = p.compare_at_price && p.compare_at_price > p.price;
        return '<article class="card">' +
          '<div class="card__media"><a class="slides" href="' + esc(url) + '" aria-label="' + esc(p.title) + '">' +
          (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '') + '</a>' +
          '<button type="button" class="heart" data-wishlist="' + esc(p.handle) + '" data-wishlist-remove aria-pressed="true" aria-label="' + esc(S.removed) + '">' +
          '<svg class="icon icon-heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/></svg></button></div>' +
          '<div class="card__info"><h3 class="card__title"><a href="' + esc(url) + '">' + esc(p.title) + '</a></h3>' +
          '<div class="price">' + (sale ? '<span class="price__sale">' + esc(formatMoney(p.price)) + '</span> <s class="price__compare">' + esc(formatMoney(p.compare_at_price)) + '</s>' : '<span>' + esc(formatMoney(p.price)) + '</span>') + '</div>' +
          (p.available ? '' : '<p class="cart-line__meta">' + esc(S.soldOut) + '</p>') +
          '</div></article>';
      }).join('');
      grid.innerHTML = html;
      if (!html && empty) empty.hidden = false;
    });
  }
  renderWishlistPage();

  /* ---------------- Cart ---------------- */
  var drawer = $('[data-cart-drawer]');

  function updateCounts(count) {
    $$('[data-cart-count]').forEach(function (el) { el.textContent = count; el.hidden = count === 0; });
    var dc = $('[data-cart-drawer-count]'); if (dc) dc.textContent = count ? '(' + count + ')' : '';
  }

  function renderDrawer(cart) {
    if (!drawer) return;
    updateCounts(cart.item_count);
    var body = $('[data-cart-items]', drawer);
    var foot = $('[data-cart-foot]', drawer);
    if (!cart.item_count) {
      var tmpl = $('[data-cart-empty-template]');
      body.innerHTML = tmpl ? tmpl.innerHTML : '';
      if (foot) foot.hidden = true;
      return;
    }
    var html = '<ul class="cart-lines" role="list">' + cart.items.map(function (item) {
      var img = item.image ? sizedImage(item.image, 300) : '';
      var url = safeUrl(item.url) || '#';
      var variant = item.variant_title && !item.product_has_only_default_variant ? '<p class="cart-line__meta">' + esc(item.variant_title) + '</p>' : '';
      var was = item.original_line_price > item.final_line_price ? '<s>' + esc(formatMoney(item.original_line_price)) + '</s>' : '';
      return '<li class="cart-line" data-key="' + esc(item.key) + '">' +
        '<a class="cart-line__img" href="' + esc(url) + '">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '') + '</a>' +
        '<div class="cart-line__info">' +
          '<a class="cart-line__title" href="' + esc(url) + '">' + esc(item.product_title) + '</a>' + variant +
          '<p class="cart-line__price">' + was + esc(formatMoney(item.final_line_price)) + '</p>' +
          '<div class="cart-line__row">' +
            '<div class="qty">' +
              '<button type="button" class="qty__btn" data-line-step="-1" aria-label="' + esc(S.decrease) + '"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg></button>' +
              '<span class="qty__val" aria-live="polite">' + item.quantity + '</span>' +
              '<button type="button" class="qty__btn" data-line-step="1" aria-label="' + esc(S.increase) + '"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg></button>' +
            '</div>' +
            '<button type="button" class="link" data-line-remove>' + esc(S.remove) + '</button>' +
          '</div>' +
        '</div></li>';
    }).join('') + '</ul>';
    body.innerHTML = html;
    if (foot) {
      foot.hidden = false;
      var sub = $('[data-cart-subtotal]', foot); if (sub) sub.textContent = formatMoney(cart.total_price);
    }
  }

  function fetchCart() {
    return fetch(R.cartJs || '/cart.js', { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
      .then(function (r) { return r.json(); });
  }
  function refreshCart() { return fetchCart().then(function (c) { renderDrawer(c); return c; }); }

  function changeLine(key, quantity, lineEl) {
    if (lineEl) lineEl.classList.add('is-loading');
    return fetch(R.cartChange || '/cart/change.js', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ id: key, quantity: quantity })
    }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error((res.body && (res.body.description || res.body.message)) || S.addError);
        renderDrawer(res.body);
      })
      .catch(function (err) { toast(err.message || S.addError); refreshCart(); });
  }

  if (drawer) {
    on(drawer, 'click', function (e) {
      var line = e.target.closest('[data-key]'); if (!line) return;
      var key = line.getAttribute('data-key');
      var step = e.target.closest('[data-line-step]');
      if (step) {
        var current = parseInt($('.qty__val', line).textContent, 10) || 0;
        changeLine(key, Math.max(0, current + parseInt(step.getAttribute('data-line-step'), 10)), line);
      } else if (e.target.closest('[data-line-remove]')) {
        changeLine(key, 0, line);
      }
    });
  }

  function openCart() {
    if (theme.cartType === 'page' || !drawer) { window.location.href = R.cart || '/cart'; return; }
    refreshCart().catch(function () {});
    openDialog(drawer);
  }
  on(document, 'click', function (e) {
    var a = e.target.closest('[data-open-cart]'); if (!a) return;
    if (theme.cartType === 'page' || !drawer) return;
    e.preventDefault(); openCart();
  });

  function addToCart(payload, isJson) {
    return fetch(R.cartAdd || '/cart/add.js', {
      method: 'POST', credentials: 'same-origin',
      headers: isJson ? { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' }
                      : { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: isJson ? JSON.stringify(payload) : payload
    }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error((res.body && (res.body.description || res.body.message)) || S.addError);
        toast(S.added);
        return refreshCart().then(function () { if (theme.cartType === 'page') window.location.href = R.cart || '/cart'; else openDialog(drawer); });
      });
  }

  // Quick add (+) on single-variant product cards
  on(document, 'click', function (e) {
    var b = e.target.closest('[data-quick-add]'); if (!b) return;
    e.preventDefault();
    b.classList.add('is-loading');
    addToCart({ items: [{ id: Number(b.getAttribute('data-quick-add')), quantity: 1 }] }, true)
      .catch(function (err) { toast(err.message || S.addError); })
      .then(function () { b.classList.remove('is-loading'); });
  });

  /* ---------------- Product page ---------------- */
  $$('[data-product]').forEach(function (section) {
    var jsonEl = $('[data-product-json]', section); if (!jsonEl) return;
    var data; try { data = JSON.parse(jsonEl.textContent); } catch (e) { return; }
    var variants = data.variants || [];
    var sizeIndex = typeof data.sizeIndex === 'number' ? data.sizeIndex : -1;
    var form = $('[data-product-form]', section);
    var idInput = $('[data-variant-id]', section);
    var dynamicWrap = $('[data-dynamic-checkout]', section);
    var dynamicId = $('[data-variant-id-dynamic]', section);
    var addBtn = $('[data-add-button]', section);
    var addText = $('[data-add-text]', section);
    var errorEl = $('[data-form-error]', section);
    var priceWrap = $('[data-pdp-price]', section);
    var gallery = $('[data-gallery]', section);
    var productUrl = section.getAttribute('data-product-url');
    var fieldsets = $$('[data-option-fieldset]', section);

    function selected() {
      return fieldsets.map(function (fs) { var c = $('input:checked', fs); return c ? c.value : null; });
    }
    function find(opts) {
      for (var i = 0; i < variants.length; i++) {
        var v = variants[i], ok = true;
        for (var j = 0; j < opts.length; j++) { if (opts[j] !== null && v.options[j] !== opts[j]) { ok = false; break; } }
        if (ok && opts.indexOf(null) === -1) return v;
      }
      return null;
    }
    function markAvailability(opts) {
      fieldsets.forEach(function (fs, i) {
        $$('input', fs).forEach(function (input) {
          var test = opts.slice(); test[i] = input.value;
          var any = variants.some(function (v) {
            for (var j = 0; j < test.length; j++) { if (test[j] !== null && v.options[j] !== test[j]) return false; }
            return v.available;
          });
          input.classList.toggle('is-unavailable', !any);
        });
      });
    }
    function setButton(state) {
      if (!addBtn) return;
      addBtn.disabled = state === 'sold' || state === 'unavailable';
      addText.textContent = state === 'choose' ? (S.selectSize || S.pickSize) : state === 'sold' ? S.soldOut : state === 'unavailable' ? S.unavailable : S.addToCart;
    }
    function renderPrice(v) {
      if (!priceWrap || !v) return;
      var sale = v.compare_at_price && v.compare_at_price > v.price;
      priceWrap.innerHTML = '<div class="price' + (sale ? ' price--on-sale' : '') + '">' +
        (sale ? '<span class="price__sale">' + esc(formatMoney(v.price)) + '</span> <s class="price__compare">' + esc(formatMoney(v.compare_at_price)) + '</s>'
              : '<span class="price__regular">' + esc(formatMoney(v.price)) + '</span>') + '</div>';
    }
    function showMedia(v) {
      if (!gallery || !v || !v.featured_media) return;
      var slide = $('[data-media-id="' + v.featured_media.id + '"]', gallery); if (!slide) return;
      if (window.matchMedia('(min-width: 990px)').matches) { gallery.prepend(slide); }
      else { gallery.scrollTo({ left: slide.offsetLeft, behavior: 'smooth' }); }
    }
    function update(fromUser) {
      var opts = selected();
      markAvailability(opts);
      if (errorEl) errorEl.hidden = true;
      var missing = opts.indexOf(null) > -1;
      var v = missing ? null : find(opts);
      if (idInput) idInput.value = v ? v.id : '';
      if (dynamicId && v) dynamicId.value = v.id;
      if (dynamicWrap) dynamicWrap.classList.toggle('is-blocked', !v || !v.available);
      if (missing) { setButton('choose'); if (addBtn) addBtn.disabled = false; return; }
      if (!v) { setButton('unavailable'); return; }
      setButton(v.available ? 'add' : 'sold');
      renderPrice(v);
      if (fromUser) {
        showMedia(v);
        if (productUrl && window.history.replaceState) {
          try { window.history.replaceState({}, '', productUrl + '?variant=' + encodeURIComponent(v.id)); } catch (err) { /* ignore */ }
        }
      }
    }
    fieldsets.forEach(function (fs, i) {
      $$('input', fs).forEach(function (input) {
        on(input, 'change', function () {
          var label = $('[data-option-value="' + i + '"]', section); if (label) label.textContent = input.value;
          update(true);
        });
      });
    });
    if (fieldsets.length) update(false);

    // Quantity stepper
    var qtyInput = $('[data-qty-input]', section);
    $$('[data-qty-step]', section).forEach(function (b) {
      on(b, 'click', function () {
        var n = (parseInt(qtyInput.value, 10) || 1) + parseInt(b.getAttribute('data-qty-step'), 10);
        qtyInput.value = Math.min(20, Math.max(1, n));
      });
    });

    if (form) {
      on(form, 'submit', function (e) {
        if (!idInput || !idInput.value) {
          e.preventDefault();
          var row = sizeIndex > -1 && fieldsets[sizeIndex] ? $('[data-option-row]', fieldsets[sizeIndex]) : $('[data-option-row]', section);
          shake(row); toast(S.pickSize);
          if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        var qtyHidden = $('[data-qty-hidden]', form);
        if (qtyHidden) qtyHidden.value = qtyInput ? Math.min(20, Math.max(1, parseInt(qtyInput.value, 10) || 1)) : 1;
        if (!window.fetch) return; // falls back to a normal form post
        e.preventDefault();
        if (addBtn) addBtn.classList.add('is-loading');
        addToCart(new FormData(form), false)
          .catch(function (err) { if (errorEl) { errorEl.textContent = err.message || S.addError; errorEl.hidden = false; } else { toast(err.message || S.addError); } })
          .then(function () { if (addBtn) addBtn.classList.remove('is-loading'); });
      });
    }

    // Back pill: go back if they came from this store, else to the shop
    var back = $('[data-back]', section);
    on(back, 'click', function (e) {
      try {
        if (document.referrer && new URL(document.referrer).origin === window.location.origin && window.history.length > 1) {
          e.preventDefault(); window.history.back();
        }
      } catch (err) { /* follow the link */ }
    });
  });

  /* ---------------- Related products (loaded when near) ---------------- */
  $$('[data-recommendations]').forEach(function (el) {
    var url = el.getAttribute('data-url');
    if (!url || !window.fetch || el.children.length) return;
    function load() {
      fetch(url).then(function (r) { return r.text(); }).then(function (html) {
        var tmp = document.createElement('div'); tmp.innerHTML = html;
        var fresh = tmp.querySelector('[data-recommendations]');
        if (fresh && fresh.innerHTML.trim()) {
          el.innerHTML = fresh.innerHTML; bindSlides(el); syncHearts(el); revealAll(el);
        }
      }).catch(function () {});
    }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); load(); } }, { rootMargin: '600px 0px' });
      io.observe(el);
    } else { load(); }
  });

  /* ---------------- Collection: sort auto-submit, clean empty price fields ---------------- */
  $$('[data-filter-form]').forEach(function (f) {
    $$('[data-auto-submit]', f).forEach(function (input) { on(input, 'change', function () { f.requestSubmit ? f.requestSubmit() : f.submit(); }); });
    on(f, 'submit', function () { $$('input[type="number"]', f).forEach(function (n) { if (n.value === '') n.disabled = true; }); });
  });

  /* ---------------- Bag page: update quantities automatically ---------------- */
  var cartPage = $('[data-cart-page]');
  if (cartPage) {
    var cpTimer;
    $$('[data-cart-qty]', cartPage).forEach(function (input) {
      on(input, 'change', function () {
        clearTimeout(cpTimer);
        cpTimer = setTimeout(function () {
          var h = document.createElement('input'); h.type = 'hidden'; h.name = 'update'; h.value = '1';
          cartPage.appendChild(h); cartPage.submit();
        }, 400);
      });
    });
  }

  /* ---------------- Reveal on scroll ---------------- */
  var revealIO = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); revealIO.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px' }) : null;
  function revealAll(root) {
    $$('.reveal:not(.in)', root).forEach(function (r) { if (revealIO) revealIO.observe(r); else r.classList.add('in'); });
  }
  revealAll(document);

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- Back gesture closes full-screen viewers ---------------- */
  var historyDialog = null;
  function openWithHistory(d) {
    openDialog(d);
    try { window.history.pushState({ nandoraViewer: true }, ''); historyDialog = d; } catch (e) { historyDialog = null; }
  }
  on(window, 'popstate', function () {
    if (historyDialog && historyDialog.open) { var d = historyDialog; historyDialog = null; closeDialog(d); }
  });
  function bindHistoryClose(d) {
    on(d, 'close', function () {
      if (historyDialog === d) {
        historyDialog = null;
        try { if (window.history.state && window.history.state.nandoraViewer) window.history.back(); } catch (e) { /* ignore */ }
      }
    });
  }

  /* ---------------- Mood card swipers (stacked cards) ---------------- */
  function initStack(el) {
    if (el.__stack) return; el.__stack = true;
    var cards = $$('[data-stack-card]', el);
    if (el.hasAttribute('data-shuffle')) {
      for (var s = cards.length - 1; s > 0; s--) { var r = Math.floor(Math.random() * (s + 1)); var t = cards[s]; cards[s] = cards[r]; cards[r] = t; }
      cards.forEach(function (c) { el.appendChild(c); });
    }
    var n = cards.length; if (!n) return;
    var i = 0, delay = parseFloat(el.getAttribute('data-autoplay')) || 0, timer = null, resumeTimer = null, visible = false;
    var drag = null, dragged = false;

    function rel(k) { var d = ((k - i) % n + n) % n; if (n > 2 && d > n / 2) d -= n; return d; }
    function layout() {
      cards.forEach(function (c, k) {
        var d = rel(k);
        c.setAttribute('data-pos', d === 0 ? '0' : d === 1 ? 'next' : d === -1 || (n === 2 && d === 1) ? 'prev' : 'hidden');
        c.style.transform = ''; c.style.transition = '';
        c.setAttribute('aria-hidden', d === 0 ? 'false' : 'true');
        c.tabIndex = d === 0 ? 0 : -1;
        if (Math.abs(d) <= 1) { var img = $('img', c); if (img && img.loading === 'lazy') img.loading = 'eager'; }
      });
    }
    function go(step) { i = (i + step + n) % n; layout(); }
    function play() { stop(); if (delay > 0 && n > 1 && visible && !reduceMotion) timer = setInterval(function () { go(1); }, delay); }
    function stop() { clearInterval(timer); timer = null; }
    function pauseThenResume() { stop(); clearTimeout(resumeTimer); resumeTimer = setTimeout(play, 4000); }

    on(el, 'pointerdown', function (e) {
      var front = e.target.closest('[data-stack-card][data-pos="0"]'); if (!front) return;
      drag = { x: e.clientX, y: e.clientY, card: front, id: e.pointerId, dx: 0 }; dragged = false;
      pauseThenResume();
    });
    on(el, 'pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!dragged && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { dragged = true; try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
      if (!dragged) return;
      drag.dx = dx;
      drag.card.style.transition = 'none';
      drag.card.style.transform = 'translateX(' + dx + 'px) rotate(' + (dx / 18) + 'deg)';
    });
    function endDrag() {
      if (!drag) return;
      var dx = drag.dx; drag = null;
      if (!dragged) return;
      if (dx > 60) go(1); else if (dx < -60) go(-1); else layout();
    }
    on(el, 'pointerup', endDrag); on(el, 'pointercancel', endDrag);
    // A drag must not open the product; a tap should
    on(el, 'click', function (e) {
      if (dragged) { e.preventDefault(); dragged = false; return; }
      var card = e.target.closest('[data-stack-card]');
      if (card && card.getAttribute('data-pos') !== '0') { e.preventDefault(); go(card.getAttribute('data-pos') === 'next' ? 1 : -1); pauseThenResume(); }
    }, true);
    on(el, 'keydown', function (e) {
      if (e.key === 'ArrowRight') { go(1); pauseThenResume(); }
      if (e.key === 'ArrowLeft') { go(-1); pauseThenResume(); }
    });
    on(el, 'dragstart', function (e) { e.preventDefault(); });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) play(); else stop(); }, { threshold: 0.4 }).observe(el);
    } else { visible = true; play(); }
    on(document, 'visibilitychange', function () { if (document.hidden) stop(); else play(); });
    layout();
  }
  function initStacks(root) { $$('[data-stack]', root).forEach(initStack); }
  initStacks(document);

  /* ---------------- Reels ---------------- */
  var SKEY = 'nandora:sound';
  function soundOn() { try { return sessionStorage.getItem(SKEY) === '1'; } catch (e) { return false; } }
  function setSound(v) { try { sessionStorage.setItem(SKEY, v ? '1' : '0'); } catch (e) { /* ignore */ } }
  function prepVideo(v) {
    v.muted = true; v.loop = true; v.playsInline = true;
    v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.removeAttribute('controls');
  }
  function safePlay(v, withSound) {
    v.muted = !withSound;
    var p = v.play();
    if (p && p.catch) p.catch(function () { v.muted = true; v.play().catch(function () {}); });
  }

  function initReels(section) {
    if (section.__reels) return; section.__reels = true;
    var reels = $$('[data-reel]', section);
    var viewer = $('[data-reel-viewer]', section);
    var track = viewer && $('[data-reel-track]', viewer);
    var inView = [];
    function syncSoundButtons() {
      $$('[data-reel-sound]', section).forEach(function (b) { b.setAttribute('aria-pressed', soundOn() ? 'true' : 'false'); });
    }
    reels.forEach(function (reel) {
      var v = $('video', reel); if (!v) return; prepVideo(v);
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (es) {
          es.forEach(function (en) {
            var idx = inView.indexOf(v);
            if (en.isIntersecting && en.intersectionRatio >= 0.6) {
              if (idx < 0) inView.push(v);
              if (!(viewer && viewer.open)) safePlay(v, soundOn() && inView[0] === v);
            } else {
              if (idx > -1) inView.splice(idx, 1);
              v.pause(); v.muted = true;
            }
          });
        }, { threshold: [0, 0.6] }).observe(reel);
      }
    });
    on(section, 'click', function (e) {
      var sb = e.target.closest('[data-reel-sound]');
      if (sb) {
        e.preventDefault(); e.stopPropagation();
        setSound(!soundOn()); syncSoundButtons();
        var v = $('video', sb.closest('[data-reel]'));
        reels.forEach(function (r) { var o = $('video', r); if (o && o !== v) o.muted = true; });
        if (v) safePlay(v, soundOn());
        return;
      }
      var open = e.target.closest('[data-reel-open]');
      if (open && viewer && track) { e.preventDefault(); openViewer(parseInt(open.closest('[data-reel]').getAttribute('data-index'), 10) || 0); }
    });
    syncSoundButtons();

    if (!viewer) return;
    bindHistoryClose(viewer);
    var viewerSound = true;
    function syncViewerSound() { var b = $('[data-viewer-sound]', viewer); if (b) b.setAttribute('aria-pressed', viewerSound ? 'true' : 'false'); }
    function openViewer(startIndex) {
      reels.forEach(function (r) { var v = $('video', r); if (v) { v.pause(); v.muted = true; } });
      track.innerHTML = '';
      var startSlide = null;
      reels.forEach(function (r) {
        var src = $('video', r); if (!src) return;
        var slide = document.createElement('div'); slide.className = 'reel-viewer__slide';
        var v = src.cloneNode(true); prepVideo(v); v.removeAttribute('class'); v.className = 'reel-viewer__video';
        slide.appendChild(v);
        var meta = $('[data-reel-meta]', r);
        if (meta) { var m = document.createElement('div'); m.className = 'reel-viewer__meta'; m.appendChild(meta.content.cloneNode(true)); slide.appendChild(m); }
        track.appendChild(slide);
        if (String(r.getAttribute('data-index')) === String(startIndex)) startSlide = slide;
      });
      viewerSound = true; syncViewerSound();
      openWithHistory(viewer);
      if (startSlide) { track.scrollTop = startSlide.offsetTop; var sv = $('video', startSlide); if (sv) safePlay(sv, true); }
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (es) {
          es.forEach(function (en) {
            var v = $('video', en.target);
            if (en.isIntersecting) { safePlay(v, viewerSound); } else { v.pause(); }
          });
        }, { root: track, threshold: 0.7 });
        $$('.reel-viewer__slide', track).forEach(function (sl) { io.observe(sl); });
        viewer.__io = io;
      }
    }
    on($('[data-viewer-sound]', viewer), 'click', function () {
      viewerSound = !viewerSound; syncViewerSound();
      $$('video', track).forEach(function (v) { if (!v.paused) v.muted = !viewerSound; });
    });
    on(viewer, 'close', function () {
      if (viewer.__io) { viewer.__io.disconnect(); viewer.__io = null; }
      $$('video', track).forEach(function (v) { v.pause(); v.removeAttribute('src'); });
      track.innerHTML = '';
      inView.slice(0, 1).forEach(function (v) { safePlay(v, false); });
    });
  }
  $$('[data-reels]').forEach(initReels);

  /* ---------------- Product photo viewer: tap to open, pinch / double-tap to zoom ---------------- */
  function initLightbox(section) {
    var box = $('[data-lightbox]', section);
    var items = $$('[data-zoom-src]', section);
    if (!box || !items.length || box.__bound) return; box.__bound = true;
    var track = $('[data-lightbox-track]', box), count = $('[data-lightbox-count]', box);
    bindHistoryClose(box);

    function updateCount() {
      var idx = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
      count.textContent = (idx + 1) + ' / ' + items.length;
    }
    function build(start) {
      track.innerHTML = '';
      items.forEach(function (it) {
        var slide = document.createElement('div'); slide.className = 'lightbox__slide';
        var img = document.createElement('img');
        img.src = safeUrl(it.getAttribute('data-zoom-src')); img.alt = it.getAttribute('data-zoom-alt') || ''; img.draggable = false;
        slide.appendChild(img); track.appendChild(slide); zoomable(slide, img);
      });
      openWithHistory(box);
      track.scrollLeft = start * track.clientWidth;
      updateCount();
    }
    on(track, 'scroll', function () { requestAnimationFrame(updateCount); }, { passive: true });
    items.forEach(function (it, idx) {
      on(it, 'click', function () { build(idx); });
      on(it, 'keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); build(idx); } });
    });
    on(box, 'close', function () { track.innerHTML = ''; box.classList.remove('is-zoomed'); });

    function zoomable(slide, img) {
      var st = { s: 1, x: 0, y: 0 }, pinch = null, pan = null, lastTap = 0;
      function apply(anim) {
        img.style.transition = anim ? 'transform .25s ease' : 'none';
        img.style.transform = 'translate(' + st.x + 'px,' + st.y + 'px) scale(' + st.s + ')';
        var zoomed = st.s > 1.01;
        box.classList.toggle('is-zoomed', zoomed);
        slide.classList.toggle('is-zoomed', zoomed);
      }
      function clamp() {
        var r = slide.getBoundingClientRect();
        var maxX = (r.width * (st.s - 1)) / 2, maxY = (r.height * (st.s - 1)) / 2;
        st.x = Math.max(-maxX, Math.min(maxX, st.x)); st.y = Math.max(-maxY, Math.min(maxY, st.y));
        if (st.s <= 1) { st.s = 1; st.x = 0; st.y = 0; }
      }
      function zoomAt(cx, cy, to) {
        var r = slide.getBoundingClientRect();
        var px = cx - r.left - r.width / 2, py = cy - r.top - r.height / 2;
        var k = to / st.s;
        st.x = px - (px - st.x) * k; st.y = py - (py - st.y) * k; st.s = to;
        clamp(); apply(true);
      }
      function toggleZoom(cx, cy) { if (st.s > 1.01) { st.s = 1; clamp(); apply(true); } else zoomAt(cx, cy, 2.5); }
      function dist(t) { var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx * dx + dy * dy); }

      on(slide, 'touchstart', function (e) {
        if (e.touches.length === 2) {
          pinch = { d: dist(e.touches), s: st.s, cx: (e.touches[0].clientX + e.touches[1].clientX) / 2, cy: (e.touches[0].clientY + e.touches[1].clientY) / 2, x: st.x, y: st.y };
          pan = null;
        } else if (e.touches.length === 1 && st.s > 1.01) {
          pan = { x: e.touches[0].clientX - st.x, y: e.touches[0].clientY - st.y };
        }
      }, { passive: true });
      on(slide, 'touchmove', function (e) {
        if (pinch && e.touches.length === 2) {
          e.preventDefault();
          var ns = Math.max(1, Math.min(4, pinch.s * dist(e.touches) / pinch.d));
          var r = slide.getBoundingClientRect();
          var px = pinch.cx - r.left - r.width / 2, py = pinch.cy - r.top - r.height / 2, k = ns / pinch.s;
          st.s = ns; st.x = px - (px - pinch.x) * k; st.y = py - (py - pinch.y) * k;
          clamp(); apply(false);
        } else if (pan && e.touches.length === 1 && st.s > 1.01) {
          e.preventDefault();
          st.x = e.touches[0].clientX - pan.x; st.y = e.touches[0].clientY - pan.y;
          clamp(); apply(false);
        }
      }, { passive: false });
      on(slide, 'touchend', function (e) {
        if (e.touches.length < 2) pinch = null;
        if (e.touches.length === 0) {
          pan = null;
          var now = Date.now(), t = e.changedTouches[0];
          if (now - lastTap < 300) { toggleZoom(t.clientX, t.clientY); lastTap = 0; } else { lastTap = now; }
        }
      });
      // Mouse: double-click to zoom, drag to move
      on(slide, 'dblclick', function (e) { toggleZoom(e.clientX, e.clientY); });
      var mouse = null;
      on(slide, 'mousedown', function (e) { if (st.s > 1.01) { mouse = { x: e.clientX - st.x, y: e.clientY - st.y }; e.preventDefault(); } });
      on(slide, 'mousemove', function (e) { if (mouse) { st.x = e.clientX - mouse.x; st.y = e.clientY - mouse.y; clamp(); apply(false); } });
      on(slide, 'mouseup', function () { mouse = null; });
      on(slide, 'mouseleave', function () { mouse = null; });
      on(slide, 'wheel', function (e) {
        if (!e.ctrlKey && Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
        e.preventDefault();
        zoomAt(e.clientX, e.clientY, Math.max(1, Math.min(4, st.s * (e.deltaY < 0 ? 1.15 : 0.87))));
      }, { passive: false });
    }
  }
  $$('[data-product]').forEach(initLightbox);

  // Theme editor: re-run setup when a section is re-rendered
  on(document, 'shopify:section:load', function (e) {
    var root = e.target || document;
    bindSlides(root); syncHearts(root); revealAll(root); initStacks(root);
    $$('[data-reels]', root).forEach(initReels);
    if (root.matches && root.matches('[data-reels]')) initReels(root);
    $$('.reveal', root).forEach(function (r) { r.classList.add('in'); });
  });

  // Keep counts right when returning via the back button (page restored from cache)
  on(window, 'pageshow', function (e) { if (e.persisted) { refreshCart().catch(function () {}); syncHearts(document); } });
})();
