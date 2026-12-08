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

  /* ---------------- Reels: full-screen viewer, homepage row, floating bubble ---------------- */
  var saveData = !!(navigator.connection && navigator.connection.saveData);
  var reelHub = null;

  function quietPlay(v) {
    if (!v || saveData) return;
    v.muted = true;
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  }
  function pauseSmallReels() { $$('.reel__video, .reel-bubble__video').forEach(function (v) { v.pause(); }); }
  function resumeSmallReels() {
    $$('.reel__video').forEach(function (v) { if (v.__inView) quietPlay(v); });
    $$('.reel-bubble:not([hidden]) .reel-bubble__video').forEach(quietPlay);
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var t = document.createElement('textarea');
      t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      ($('dialog[open]') || document.body).appendChild(t); t.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      t.parentNode.removeChild(t);
      if (ok) resolve(); else reject();
    });
  }
  var ICON_SOUND = '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11"/></svg>';
  var ICON_MUTED = '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';

  function setupViewer(viewer, api) {
    var track = $('[data-rv-track]', viewer);
    var slides = $$('[data-rv-slide]', viewer);
    var soundBtn = $('[data-rv-sound]', viewer);
    var unmuteBtn = $('[data-rv-unmute]', viewer);
    var flash = $('[data-rv-flash]', viewer);
    var burst = $('[data-rv-burst]', viewer);
    var toastEl = $('[data-toast]');
    if (!track || !slides.length) return;

    // One shared video element moves between slides. Phones only allow sound on a video
    // started by a tap, so reusing the element keeps the sound on while scrolling.
    var vid = document.createElement('video');
    vid.className = 'rv__video';
    vid.loop = true; vid.playsInline = true; vid.preload = 'auto';
    vid.setAttribute('playsinline', ''); vid.setAttribute('webkit-playsinline', '');
    vid.disablePictureInPicture = true;
    var current = -1, muted = false;
    var order = slides.slice(); // slides in the order shown (tapped reel first)

    bindHistoryClose(viewer);

    function setMuted(m) {
      muted = m; vid.muted = m;
      if (soundBtn) soundBtn.setAttribute('aria-pressed', m ? 'false' : 'true');
      if (!m && unmuteBtn) unmuteBtn.hidden = true;
    }
    function play() {
      vid.muted = muted;
      var p = vid.play();
      if (p && p.catch) p.catch(function (err) {
        if (!muted && err && err.name === 'NotAllowedError') {
          // Browser blocked sound: play silently and offer "Tap for sound"
          setMuted(true);
          if (unmuteBtn) unmuteBtn.hidden = false;
          vid.play().catch(function () {});
        }
      });
    }
    function showFlash(isMuted) {
      if (!flash) return;
      flash.innerHTML = isMuted ? ICON_MUTED : ICON_SOUND;
      flash.classList.remove('show'); void flash.offsetWidth; flash.classList.add('show');
    }
    function toggleMute() { setMuted(!muted); if (vid.paused) play(); showFlash(muted); }

    /* --- zoom (two fingers) --- */
    var zoom = { s: 1, x: 0, y: 0 }, pinch = null, suppressTap = false;
    function applyZoom() { vid.style.transform = 'translate(' + zoom.x + 'px,' + zoom.y + 'px) scale(' + zoom.s + ')'; }
    function resetZoom(instant) {
      zoom = { s: 1, x: 0, y: 0 };
      if (instant || reduceMotion) { vid.classList.remove('is-snapping'); vid.style.transform = ''; return; }
      vid.classList.add('is-snapping'); vid.style.transform = '';
      setTimeout(function () { vid.classList.remove('is-snapping'); }, 300);
    }

    /* --- save / share state --- */
    function handlesOf(slide) { var h = slide.getAttribute('data-handles') || ''; return h ? h.split(',') : []; }
    function isSaved(slide) {
      var hs = handlesOf(slide); if (!hs.length) return false;
      var list = getWish(); return hs.every(function (h) { return list.indexOf(h) > -1; });
    }
    function syncSave(slide) { var b = $('[data-rv-save]', slide); if (b) b.setAttribute('aria-pressed', isSaved(slide) ? 'true' : 'false'); }

    function activate(i) {
      var slide = order[i]; if (!slide) return;
      var media = $('[data-rv-media]', slide);
      if (i === current && vid.parentNode === media) { if (vid.paused && !holding) play(); return; }
      current = i;
      resetZoom(true);
      vid.pause();
      vid.poster = slide.getAttribute('data-poster') || '';
      media.appendChild(vid);
      var src = slide.getAttribute('data-src') || '';
      if (vid.getAttribute('src') !== src) vid.setAttribute('src', src);
      try { vid.currentTime = 0; } catch (e) { /* not loaded yet */ }
      play();
      syncSave(slide);
    }

    on(vid, 'timeupdate', function () {
      var slide = order[current]; if (!slide || !vid.duration) return;
      var bar = $('[data-rv-progress]', slide);
      if (bar) bar.style.width = (vid.currentTime / vid.duration * 100) + '%';
    });

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        if (!viewer.open) return;
        es.forEach(function (en) {
          if (en.isIntersecting && en.intersectionRatio >= 0.6) activate(order.indexOf(en.target));
        });
      }, { root: track, threshold: [0.6] });
      slides.forEach(function (s) { io.observe(s); });
    } else {
      on(track, 'scroll', function () { activate(Math.round(track.scrollTop / Math.max(1, track.clientHeight))); }, { passive: true });
    }

    function fitHeight() {
      var h = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
      if (h) viewer.style.setProperty('--rv-h', Math.round(h) + 'px');
    }
    on(window, 'resize', function () { if (viewer.open) fitHeight(); });
    if (window.visualViewport) on(window.visualViewport, 'resize', function () { if (viewer.open) fitHeight(); });

    api.open = function (index) {
      var i = Math.max(0, Math.min(slides.length - 1, index || 0));
      // The tapped reel comes first, the rest follow in their usual order
      order = [slides[i]].concat(slides.filter(function (s, j) { return j !== i; }));
      order.forEach(function (s) { track.appendChild(s); });
      fitHeight();
      pauseSmallReels();
      if (unmuteBtn) unmuteBtn.hidden = true;
      setMuted(false); // opened by a tap, so sound is allowed
      viewer.classList.remove('is-clean');
      openWithHistory(viewer);
      if (toastEl) viewer.appendChild(toastEl); // keep messages visible above the viewer
      track.scrollTop = 0;
      current = -1;
      activate(0);
      slides.forEach(syncSave);
    };

    on(viewer, 'close', function () {
      vid.pause(); vid.removeAttribute('src');
      try { vid.load(); } catch (e) { /* ignore */ }
      if (vid.parentNode) vid.parentNode.removeChild(vid);
      current = -1; holding = false;
      viewer.classList.remove('is-clean');
      if (unmuteBtn) unmuteBtn.hidden = true;
      if (toastEl) document.body.appendChild(toastEl);
      if (!$$('dialog').some(function (x) { return x.open; })) document.body.classList.remove('has-dialog');
      resumeSmallReels();
    });

    /* --- tap = sound on/off, hold = pause and hide buttons --- */
    var press = null, holdTimer = null, holding = false, tapOk = false;
    function isUi(t) { return !!t.closest('a, button, .rv__cards'); }
    function startHold() { holding = true; vid.pause(); viewer.classList.add('is-clean'); }
    function endHold() { holding = false; viewer.classList.remove('is-clean'); play(); }
    on(track, 'pointerdown', function (e) {
      tapOk = false;
      if (press) { press.moved = true; clearTimeout(holdTimer); return; } // second finger
      if ((e.pointerType === 'mouse' && e.button !== 0) || isUi(e.target)) return;
      press = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
      clearTimeout(holdTimer);
      holdTimer = setTimeout(function () { if (press && !press.moved && !pinch) startHold(); }, 280);
    });
    on(track, 'pointermove', function (e) {
      if (!press || e.pointerId !== press.id || press.moved) return;
      if (Math.abs(e.clientX - press.x) > 10 || Math.abs(e.clientY - press.y) > 10) { press.moved = true; clearTimeout(holdTimer); }
    });
    function endPress(e, cancelled) {
      if (!press || e.pointerId !== press.id) return;
      clearTimeout(holdTimer);
      var p = press; press = null;
      if (holding) { endHold(); return; }
      tapOk = !cancelled && !p.moved && !pinch && !suppressTap;
    }
    on(track, 'pointerup', function (e) { endPress(e, false); });
    on(track, 'pointercancel', function (e) { endPress(e, true); });
    on(viewer, 'contextmenu', function (e) { e.preventDefault(); });
    on(viewer, 'gesturestart', function (e) { e.preventDefault(); }); // iOS: no page zoom

    function dist(t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); }
    function mid(t) { return { x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 }; }
    on(track, 'touchstart', function (e) {
      if (e.touches.length !== 2 || !vid.parentNode) return;
      clearTimeout(holdTimer);
      var r = vid.parentNode.getBoundingClientRect(), m = mid(e.touches);
      pinch = { d: dist(e.touches) || 1, mx: (m.x - r.left - zoom.x) / zoom.s, my: (m.y - r.top - zoom.y) / zoom.s, left: r.left, top: r.top, s0: zoom.s };
      vid.classList.remove('is-snapping');
      viewer.classList.add('is-clean');
      e.preventDefault();
    }, { passive: false });
    on(track, 'touchmove', function (e) {
      if (!pinch || e.touches.length < 2) return;
      e.preventDefault();
      var s = Math.max(1, Math.min(4, pinch.s0 * dist(e.touches) / pinch.d)), m = mid(e.touches);
      zoom.s = s;
      zoom.x = (m.x - pinch.left) - pinch.mx * s;
      zoom.y = (m.y - pinch.top) - pinch.my * s;
      applyZoom();
    }, { passive: false });
    function endPinch(e) {
      if (!pinch || e.touches.length >= 2) return;
      pinch = null; suppressTap = true;
      setTimeout(function () { suppressTap = false; }, 400);
      resetZoom(false); // springs back like Instagram
      if (!holding) viewer.classList.remove('is-clean');
    }
    on(track, 'touchend', endPinch);
    on(track, 'touchcancel', endPinch);

    /* --- buttons --- */
    on(viewer, 'click', function (e) {
      var save = e.target.closest('[data-rv-save]');
      if (save) {
        e.preventDefault();
        var sl = save.closest('[data-rv-slide]'), hs = handlesOf(sl), list = getWish(), was = isSaved(sl);
        if (was) { list = list.filter(function (h) { return hs.indexOf(h) < 0; }); toast(S.removed); }
        else { hs.slice().reverse().forEach(function (h) { if (list.indexOf(h) < 0) list.unshift(h); }); toast(S.saved); }
        setWish(list.slice(0, 60));
        syncSave(sl); syncHearts(document);
        save.classList.remove('pop'); void save.offsetWidth; save.classList.add('pop');
        if (burst && !reduceMotion) {
          burst.classList.toggle('is-off', was);
          burst.classList.remove('show'); void burst.offsetWidth; burst.classList.add('show');
        }
        return;
      }
      var share = e.target.closest('[data-rv-share]');
      if (share) {
        e.preventDefault();
        var s2 = share.closest('[data-rv-slide]');
        var url = s2.getAttribute('data-share-url'), title = s2.getAttribute('data-share-title');
        if (navigator.share) {
          navigator.share({ title: title, text: title, url: url }).catch(function () {});
        } else {
          copyText(url).then(function () { toast(S.linkCopied); }, function () { toast(url); });
        }
        return;
      }
      if (e.target.closest('[data-rv-sound]')) { e.preventDefault(); toggleMute(); return; }
      if (e.target.closest('[data-rv-unmute]')) { e.preventDefault(); setMuted(false); play(); showFlash(false); return; }
      if (tapOk && !isUi(e.target) && e.target.closest('[data-rv-slide]')) { tapOk = false; toggleMute(); }
    });

    on(viewer, 'keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      var n = order[current + (e.key === 'ArrowDown' ? 1 : -1)];
      if (n) track.scrollTo({ top: n.offsetTop, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
    on(document, 'visibilitychange', function () {
      if (!viewer.open) return;
      if (document.hidden) vid.pause(); else if (!holding) play();
    });
    on(window, 'pageshow', function (e) { if (e.persisted && viewer.open && !holding) play(); });
  }

  function setupBubble(b, api) {
    var HKEY = 'nandora:bubble-hidden', PKEY = 'nandora:bubble-pos';
    var design = api.hub.getAttribute('data-design') === 'true';
    try { if (!design && sessionStorage.getItem(HKEY) === '1') return; } catch (e) { /* ignore */ }
    var size = 54, margin = 12;
    var openBtn = $('[data-bubble-open]', b), video = $('video', b);
    // The ✕ target must sit outside the moving bubble so it stays fixed at the bottom
    var bin = $('[data-bubble-bin]', b);
    if (bin) document.body.appendChild(bin);
    var side = b.getAttribute('data-side') === 'right' ? 'right' : 'left';
    var x = 0, y = null;
    function vw() { return document.documentElement.clientWidth || window.innerWidth; }
    function bounds() { var min = 84, max = window.innerHeight - size - 24; return { min: min, max: Math.max(min, max) }; }
    function snapX() { return side === 'left' ? margin : vw() - size - margin; }
    function place() { b.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)'; }
    function settle() {
      var bd = bounds();
      if (y === null) y = bd.max - 70;
      y = Math.min(bd.max, Math.max(bd.min, y));
      x = snapX();
      b.setAttribute('data-side', side);
      place();
    }
    try {
      var saved = JSON.parse(sessionStorage.getItem(PKEY) || 'null');
      if (saved && (saved.side === 'left' || saved.side === 'right') && typeof saved.r === 'number') { side = saved.side; y = saved.r * window.innerHeight; }
    } catch (e) { /* ignore */ }

    b.classList.add('is-dragging'); b.hidden = false; settle(); void b.offsetWidth; b.classList.remove('is-dragging');
    on(window, 'resize', settle);
    // Play every reel in full, one after another, in a new random order on each visit
    var list = [];
    try { list = JSON.parse(b.getAttribute('data-previews') || '[]'); } catch (e) { list = []; }
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    }
    var at = 0;
    function showPreview(k) {
      at = k;
      video.poster = list[at].poster || '';
      video.src = list[at].src;
    }
    function nextPreview() {
      if (list.length < 2) return;
      showPreview((at + 1) % list.length);
      quietPlay(video);
    }
    if (list.length > 1) {
      video.loop = false;
      video.removeAttribute('loop');
      showPreview(0);
      on(video, 'ended', nextPreview);
      on(video, 'error', function () { setTimeout(nextPreview, 600); });
    }
    quietPlay(video);
    on(document, 'visibilitychange', function () { if (document.hidden) video.pause(); else if (!document.body.classList.contains('has-dialog')) quietPlay(video); });

    function binCenter() { var r = bin.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    function showBin(v) { if (bin) bin.classList.toggle('is-on', v); if (!v && bin) bin.classList.remove('is-hot'); b.classList.remove('is-over-bin'); }
    function overBin() {
      if (!bin || !bin.classList.contains('is-on')) return false;
      var c = binCenter();
      return Math.hypot(x + size / 2 - c.x, y + size / 2 - c.y) < 64;
    }
    function hide() {
      var c = binCenter();
      x = c.x - size / 2; y = c.y - size / 2; place();
      b.classList.add('is-leaving'); video.pause();
      setTimeout(function () { b.hidden = true; showBin(false); }, 260);
      try { sessionStorage.setItem(HKEY, '1'); } catch (err) { /* ignore */ }
    }

    var drag = null, dragged = false, held = false, holdTimer = null;
    on(openBtn, 'pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      drag = { sx: e.clientX, sy: e.clientY, x0: x, y0: y, id: e.pointerId };
      dragged = false; held = false;
      try { openBtn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      clearTimeout(holdTimer);
      holdTimer = setTimeout(function () { if (drag) { held = true; b.classList.add('is-dragging'); showBin(true); } }, 350);
    });
    on(openBtn, 'pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!dragged && Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (!dragged) { dragged = true; clearTimeout(holdTimer); b.classList.add('is-dragging'); showBin(true); }
      x = Math.min(vw() - size, Math.max(0, drag.x0 + dx));
      y = Math.min(window.innerHeight - size, Math.max(0, drag.y0 + dy));
      place();
      var hot = overBin();
      if (bin) bin.classList.toggle('is-hot', hot);
      b.classList.toggle('is-over-bin', hot);
    });
    function drop(e) {
      if (!drag || e.pointerId !== drag.id) return;
      clearTimeout(holdTimer);
      drag = null;
      if (!dragged && !held) return; // plain tap: the click handler opens the reels
      b.classList.remove('is-dragging');
      if (dragged && overBin()) { hide(); return; }
      showBin(false);
      if (dragged) {
        side = (x + size / 2) < vw() / 2 ? 'left' : 'right';
        settle();
        try { sessionStorage.setItem(PKEY, JSON.stringify({ side: side, r: y / window.innerHeight })); } catch (err) { /* ignore */ }
      }
    }
    on(openBtn, 'pointerup', drop);
    on(openBtn, 'pointercancel', drop);
    on(openBtn, 'contextmenu', function (e) { e.preventDefault(); });
    on(openBtn, 'click', function (e) {
      e.preventDefault();
      if (dragged || held) { dragged = false; held = false; return; }
      api.open(list.length ? list[at].index : 0); // open the reel showing in the bubble
    });
  }

  var rowObserver = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (en) {
      var v = en.target;
      v.__inView = en.isIntersecting && en.intersectionRatio >= 0.5;
      if (v.__inView && !document.body.classList.contains('has-dialog')) quietPlay(v); else v.pause();
    });
  }, { threshold: [0, 0.5] }) : null;

  function buildRows(root) {
    $$('[data-reels]', root).forEach(function (sec) {
      var row = $('[data-reels-row]', sec); if (!row) return;
      var note = $('[data-reels-note]', sec);
      var tpl = reelHub && reelHub.count > 0 && $('[data-reel-cards]', reelHub.hub);
      $$('video', row).forEach(function (v) { if (rowObserver) rowObserver.unobserve(v); });
      row.innerHTML = '';
      if (!tpl) {
        if (sec.getAttribute('data-design') === 'true') { if (note) note.hidden = false; }
        else sec.hidden = true;
        return;
      }
      if (note) note.hidden = true;
      sec.hidden = false;
      row.appendChild(tpl.content.cloneNode(true));
      $$('video', row).forEach(function (v) {
        v.muted = true;
        if (rowObserver) rowObserver.observe(v); else quietPlay(v);
      });
    });
  }

  function initReelHub(hub) {
    if (!hub || hub.__init) return; hub.__init = true;
    reelHub = { hub: hub, count: parseInt(hub.getAttribute('data-count'), 10) || 0, open: function () {} };
    var viewer = $('[data-reel-viewer]', hub);
    if (viewer) setupViewer(viewer, reelHub);
    var bubble = $('[data-reel-bubble]', hub);
    if (bubble) setupBubble(bubble, reelHub);
    buildRows(document);
  }
  if ($('[data-reels-hub]')) initReelHub($('[data-reels-hub]')); else buildRows(document);

  on(document, 'click', function (e) {
    var card = e.target.closest('[data-reels] [data-reel-open]');
    if (!card || !reelHub) return;
    e.preventDefault();
    reelHub.open(parseInt(card.getAttribute('data-index'), 10) || 0);
  });

  /* ---------------- Reviews: tapping the stars glides down to the reviews ---------------- */
  function glideTo(el, ms) {
    if (!el) return;
    var head = header ? header.offsetHeight + 24 : 80;
    var start = window.scrollY, end = el.getBoundingClientRect().top + start - head;
    if (reduceMotion) { window.scrollTo(0, end); return; }
    var root = document.documentElement, prev = root.style.scrollBehavior, t0 = null;
    root.style.scrollBehavior = 'auto';
    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function step(ts) {
      if (t0 === null) t0 = ts;
      var k = Math.min(1, (ts - t0) / ms);
      window.scrollTo(0, start + (end - start) * ease(k));
      if (k < 1) requestAnimationFrame(step); else root.style.scrollBehavior = prev;
    }
    requestAnimationFrame(step);
  }
  on(document, 'click', function (e) {
    var a = e.target.closest('[data-scroll-reviews]'); if (!a) return;
    var target = document.getElementById('Reviews'); if (!target) return;
    e.preventDefault();
    glideTo(target, 900);
  });

  /* ---------------- Reviews: guest box asks to sign in; signed-in box holds the open form ---------------- */
  on(document, 'click', function (e) {
    var g = e.target.closest('[data-review-guest]');
    if (!g || e.target.closest('a')) return;
    g.classList.add('is-asking');
  });
  on(document, 'keydown', function (e) {
    var g = e.target.closest && e.target.closest('[data-review-guest]');
    if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); g.classList.add('is-asking'); }
  });

  // Judge.me draws its widget after the page loads. Once it does, open its review form
  // and move it into our box so signed-in customers can start typing straight away.
  function mountReviewForm(sec) {
    var slot = $('[data-review-slot]', sec), app = $('[data-review-app]', sec);
    if (!slot || !app || slot.__mounted) return;
    var tries = 0, lastClick = 0;
    function attempt() {
      var form = $('.jdgm-form-wrapper', app) || $('.jdgm-form', app);
      if (form) {
        slot.innerHTML = '';
        slot.appendChild(form);
        form.style.display = 'block';
        slot.__mounted = true;
        return true;
      }
      var btn = $('.jdgm-write-rev-link', app);
      if (btn && Date.now() - lastClick > 1500) { lastClick = Date.now(); btn.click(); }
      return false;
    }
    if (attempt()) return;
    var mo = new MutationObserver(function () { if (attempt()) mo.disconnect(); });
    mo.observe(app, { childList: true, subtree: true });
    var t = setInterval(function () {
      tries++;
      if (slot.__mounted || attempt()) { clearInterval(t); mo.disconnect(); return; }
      if (tries > 30) { clearInterval(t); mo.disconnect(); slot.closest('[data-review-compose]').hidden = true; }
    }, 500);
  }
  $$('[data-reviews]').forEach(mountReviewForm);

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
      var st = { s: 1, x: 0, y: 0 }, pinch = null, pan = null;
      var tap = null, lastTap = null, lastTouchToggle = 0;
      function apply(anim) {
        img.style.transition = anim ? 'transform .25s ease' : 'none';
        img.style.transform = 'translate(' + st.x + 'px,' + st.y + 'px) scale(' + st.s + ')';
        var zoomed = st.s > 1.01;
        box.classList.toggle('is-zoomed', zoomed);
        slide.classList.toggle('is-zoomed', zoomed);
      }
      function clamp() {
        // Limit panning to the photo's own edges, so you can't drag it off into empty space
        var r = slide.getBoundingClientRect();
        var w = img.offsetWidth || r.width, h = img.offsetHeight || r.height;
        var maxX = Math.max(0, (w * st.s - r.width) / 2), maxY = Math.max(0, (h * st.s - r.height) / 2);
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
        if (e.touches.length === 1) {
          tap = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), ok: true };
        } else if (tap) { tap.ok = false; }
        if (e.touches.length === 2) {
          pinch = { d: dist(e.touches), s: st.s, cx: (e.touches[0].clientX + e.touches[1].clientX) / 2, cy: (e.touches[0].clientY + e.touches[1].clientY) / 2, x: st.x, y: st.y };
          pan = null;
        } else if (e.touches.length === 1 && st.s > 1.01) {
          pan = { x: e.touches[0].clientX - st.x, y: e.touches[0].clientY - st.y };
        }
      }, { passive: true });
      on(slide, 'touchmove', function (e) {
        if (tap && tap.ok && e.touches.length === 1 &&
            (Math.abs(e.touches[0].clientX - tap.x) > 10 || Math.abs(e.touches[0].clientY - tap.y) > 10)) tap.ok = false;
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
        if (e.touches.length !== 0) return;
        pan = null;
        var now = Date.now();
        // Only a quick, still, one-finger touch counts as a tap (not a swipe, pan or pinch)
        var isTap = tap && tap.ok && now - tap.t < 300;
        if (!isTap) { lastTap = null; tap = null; return; }
        if (lastTap && now - lastTap.t < 320 && Math.abs(tap.x - lastTap.x) < 40 && Math.abs(tap.y - lastTap.y) < 40) {
          e.preventDefault(); // stop the browser's own double-tap / dblclick from undoing it
          toggleZoom(tap.x, tap.y);
          lastTouchToggle = now; lastTap = null;
        } else {
          lastTap = { x: tap.x, y: tap.y, t: now };
        }
        tap = null;
      }, { passive: false });
      // Mouse: double-click to zoom, drag to move (ignored right after a touch double-tap)
      on(slide, 'dblclick', function (e) {
        if (Date.now() - lastTouchToggle < 800) return;
        toggleZoom(e.clientX, e.clientY);
      });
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
    $$('[data-reviews]', root).forEach(mountReviewForm);
    var newHub = $('[data-reels-hub]', root);
    if (newHub) initReelHub(newHub); else buildRows(root);
    $$('.reveal', root).forEach(function (r) { r.classList.add('in'); });
  });

  // Keep counts right when returning via the back button (page restored from cache)
  on(window, 'pageshow', function (e) { if (e.persisted) { refreshCart().catch(function () {}); syncHearts(document); } });
})();
