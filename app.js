(() => {
  'use strict';
  const cfg = window.STORE_CONFIG;
  const ingredientGroups = ['addOns', 'toppings', 'fruits', 'flavors', 'creamFlavors', 'bottleFlavors'];
  const defaultIngredients = Object.fromEntries(ingredientGroups.map(group => [group, [...(cfg[group] || [])]]));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const money = n => `R$ ${Number(n || 0).toFixed(2).replace('.', ',')}`;
  const safe = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fillTemplate = (id, values) => {
    const template = document.getElementById(id);
    if (!template) throw new Error(`Template da tela "${id}" não foi carregado.`);
    return Object.keys(values).reduce((html, key) => html.split(`{{${key}}}`).join(String(values[key])), template.innerHTML);
  };
  const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const getStored = (key, fallback) => { try { const value = JSON.parse(localStorage.getItem(key)); return value == null ? fallback : value; } catch (err) { return fallback; } };
  let cart = getStored('acai-cart-v1', []), category = 'Todos', modalProduct = null, editingId = null, checkoutStep = '', toastTimer;
  const delivery = getStored('acai-delivery-v1', { name: '', phone: '', street: '', number: '', neighborhood: '', reference: '', payment: 'Pix' });
  const adminSessionKey = 'acai-admin-session-v1';
  let adminAccessToken = '', ingredientsReady = false;
  const hasSharedStore = () => Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
  function supabaseHeaders(token = '') {
    const headers = { apikey: cfg.supabaseAnonKey, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }
  function applyIngredients(ingredients) { ingredientGroups.forEach(group => { if (Array.isArray(ingredients[group])) cfg[group] = ingredients[group].filter(value => typeof value === 'string'); }); }
  async function loadSharedIngredients() {
    if (!hasSharedStore()) return;
    try {
      const response = await fetch(`${cfg.supabaseUrl.replace(/\/$/, '')}/rest/v1/store_settings?select=ingredients&id=eq.1`, { headers: supabaseHeaders() });
      if (!response.ok) throw new Error('Não foi possível carregar os sabores compartilhados.');
      const rows = await response.json();
      if (!rows.length || !rows[0].ingredients) throw new Error('A tabela de sabores ainda não foi configurada.');
      applyIngredients(rows[0].ingredients); ingredientsReady = true;
    } catch (error) {
      console.error(error);
      $('#admin-error').textContent = 'Não consegui carregar os sabores compartilhados. Confira a configuração do Supabase.';
    }
  }
  function rememberAdminSession(session) {
    adminAccessToken = session.access_token;
    localStorage.setItem(adminSessionKey, JSON.stringify({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: Date.now() + Number(session.expires_in || 3600) * 1000
    }));
  }
  async function restoreAdminSession() {
    if (!ingredientsReady || !hasSharedStore()) return;
    let session = getStored(adminSessionKey, null);
    if (!session || !session.access_token || !session.refresh_token) return;
    try {
      if (!session.expires_at || session.expires_at < Date.now() + 30000) {
        const response = await fetch(`${cfg.supabaseUrl.replace(/\/$/, '')}/auth/v1/token?grant_type=refresh_token`, {
          method: 'POST', headers: supabaseHeaders(), body: JSON.stringify({ refresh_token: session.refresh_token })
        });
        const refreshed = await response.json();
        if (!response.ok || !refreshed.access_token) throw new Error('A sessão do admin expirou. Entre novamente.');
        rememberAdminSession(refreshed);
      } else adminAccessToken = session.access_token;
      $('#admin-login').hidden = true; $('#admin-panel').hidden = false; renderAdminIngredients();
    } catch (error) {
      localStorage.removeItem(adminSessionKey); adminAccessToken = '';
      $('#admin-error').textContent = error.message || 'Entre novamente no admin.';
    }
  }
  function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2800); }
  function persist() { localStorage.setItem('acai-cart-v1', JSON.stringify(cart)); renderCart(); }
  function productById(id) { return cfg.products.find(p => p.id === id); }
  function unitPrice(item) {
    const product = productById(item.productId); if (!product) return 0;
    const size = product.sizes.find(s => s.label === item.size); let price = size ? size.price : 0;
    price += (item.extraCream || 0) * cfg.extraCreamPrice;
    for (const name of [...(item.addOns || []), ...(item.fruits || [])]) if (hasOwn(cfg.additionalPrices, name)) price += Number(cfg.additionalPrices[name]) || 0;
    return price;
  }
  function subTotal() { return cart.reduce((sum, item) => sum + unitPrice(item) * item.qty, 0); }
  function paymentFee() { return delivery.payment === 'Cartão' && cart.length ? cfg.cardFee : 0; }
  function orderTotal() { return subTotal() + paymentFee() + (cfg.deliveryFee || 0); }
  function totalQty() { return cart.reduce((sum, item) => sum + item.qty, 0); }
  function renderCategories() {
    const list = ['Todos', ...new Set(cfg.products.map(p => p.category))];
    $('#category-pills').innerHTML = list.map(x => `<button class="category-pill ${x === category ? 'active' : ''}" data-category="${safe(x)}">${safe(x)}</button>`).join('');
  }
  function renderProducts() {
    const products = category === 'Todos' ? cfg.products : cfg.products.filter(p => p.category === category);
    $('#product-grid').innerHTML = products.map(p => {
      const min = Math.min(...p.sizes.map(s => s.price)), max = Math.max(...p.sizes.map(s => s.price));
      const art = p.id === 'creme' ? 'cream' : p.id === 'garrafinha' ? 'bottle' : '';
      const photo = p.id === 'acai' ? { src: 'assets/products/acai-e-creme.jpeg', alt: 'Açaí com creme, morango, banana e leite em pó' } : p.id === 'creme' ? { src: 'assets/products/so-creme.jpeg', alt: 'Pote de creme de açaí e morango' } : p.id === 'garrafinha' ? { src: 'assets/products/garrafinha.jpeg', alt: 'Garrafinha de açaí gelada' } : null;
      const artMarkup = photo ? `<img class="product-photo" src="${photo.src}" alt="${photo.alt}" />` : `<div class="product-placeholder ${art}"></div><span class="product-art-label">FOTO DO PRODUTO</span>`;
      return `<article class="product-card"><div class="product-art">${artMarkup}</div><div class="product-info"><span class="product-category">${safe(p.category.toUpperCase())}</span><h3>${safe(p.name)}</h3><p>${safe(p.description)}</p><div class="product-bottom"><span class="product-price">${min === max ? money(min) : `${money(min)} <small>— ${money(max)}</small>`}</span><button class="add-button" data-product="${safe(p.id)}">+ Personalizar</button></div></div></article>`;
    }).join('');
  }
  function renderCart() {
    $('#cart-count').textContent = totalQty(); $('#drawer-count').textContent = totalQty();
    const body = $('#cart-items'), foot = $('#drawer-footer');
    if (!cart.length) {
      body.innerHTML = `<div class="empty-cart"><div class="empty-icon">✳</div><h3>Seu pedido começa aqui</h3><p>Escolha um açaí, monte sua combinação e ele aparece por aqui.</p></div>`;
      foot.innerHTML = `<a href="#cardapio" class="button button-yellow" id="back-to-menu">Explorar cardápio <span>↗</span></a>`; return;
    }
    body.innerHTML = cart.map(item => {
      const product = productById(item.productId); if (!product) return '';
      const detail = [item.size, item.creamMode === 'plain' ? 'Só creme' : item.creamMode === 'with-addons' ? 'Só creme com adicionais' : '', item.creamFlavor ? `Sabor: ${item.creamFlavor}` : '', item.bottleFlavor ? `Sabor: ${item.bottleFlavor}` : '', item.flavors && item.flavors.length ? `Sabores: ${item.flavors.join(', ')}` : '', item.addOns && item.addOns.length ? `Adicionais: ${item.addOns.join(', ')}` : '', item.toppings && item.toppings.length ? `Calda: ${item.toppings.join(', ')}` : '', item.fruits && item.fruits.length ? `Fruta: ${item.fruits.join(', ')}` : '', item.extraCream ? `Creme adicional ×${item.extraCream} (+${money(item.extraCream * cfg.extraCreamPrice)})` : ''].filter(Boolean).join(' · ');
      return `<div class="cart-item"><div class="cart-item-top"><div><h3>${safe(product.name)}</h3><p>${safe(detail)}</p><button class="remove-item edit-cart-item" data-id="${safe(item.id)}">Editar personalização</button></div><span class="cart-item-total">${money(unitPrice(item) * item.qty)}</span></div><div class="cart-controls"><div class="qty-control"><button data-qty="-1" data-id="${safe(item.id)}" aria-label="Diminuir quantidade">−</button><span>${item.qty}</span><button data-qty="1" data-id="${safe(item.id)}" aria-label="Aumentar quantidade">+</button></div><button class="remove-item" data-remove="${safe(item.id)}">Remover</button></div></div>`;
    }).join('');
    const fee = cfg.deliveryFee == null ? `<div class="fee-note">Entrega: valor a combinar (não incluído)</div>` : `<div class="fee-note">Entrega: ${money(cfg.deliveryFee)}</div>`;
    const cardNote = delivery.payment === 'Cartão' ? `<div class="fee-note">Acréscimo do cartão: ${money(cfg.cardFee)} por pedido</div>` : '';
    const unknownAddOns = cart.some(i => [...(i.addOns||[]), ...(i.fruits||[])].some(x => !hasOwn(cfg.additionalPrices, x)));
    const extrasNote = unknownAddOns ? '<div class="fee-note">Adicionais selecionados sem preço cadastrado: valor a combinar</div>' : '';
    foot.innerHTML = `<div class="subtotal-row"><span>Subtotal</span><strong>${money(subTotal())}</strong></div>${cardNote}${extrasNote}${fee}<button class="button button-yellow" id="begin-checkout">Continuar pedido <span>↗</span></button>`;
  }
  function openCart() { $('#cart-drawer').classList.add('open'); $('#drawer-backdrop').classList.add('open'); document.body.style.overflow = 'hidden'; }
  function closeCart() { $('#cart-drawer').classList.remove('open'); $('#drawer-backdrop').classList.remove('open'); document.body.style.overflow = ''; }
  function openModal(productId, item = null) {
    modalProduct = productById(productId); editingId = item ? item.id : null; if (!modalProduct) return;
    const original = item || {};
    const sizes = modalProduct.sizes;
    let chosenSize = original.size || sizes[0].label;
    const isAcai = modalProduct.id === 'acai';
    let creamMode = original.creamMode || ((original.addOns || []).length || (original.toppings || []).length || (original.fruits || []).length ? 'with-addons' : 'plain');
    const field = (title, values, key, limit, selected) => `<label class="form-label">${title}</label><div class="choice-list" data-choice-group="${key}" data-limit="${limit}">${values.map(v => `<button type="button" class="choice-chip ${(selected || []).indexOf(v) >= 0 ? 'selected' : ''}" data-choice="${safe(v)}">${safe(v)}${hasOwn(cfg.additionalPrices, v) ? ` · ${money(cfg.additionalPrices[v])}` : ''}</button>`).join('')}</div>`;
    const creamModeMarkup = modalProduct.id === 'creme' ? `<label class="form-label">COMO VOCÊ PREFERE?</label><div class="cream-mode-options"><button type="button" class="cream-mode-option ${creamMode === 'plain' ? 'selected' : ''}" data-cream-mode="plain">Só creme</button><button type="button" class="cream-mode-option ${creamMode === 'with-addons' ? 'selected' : ''}" data-cream-mode="with-addons">Só creme com adicionais</button></div>` : '';
    const creamFlavorMarkup = ['creme', 'acai'].includes(modalProduct.id) ? field(modalProduct.id === 'creme' ? 'ESCOLHA O SABOR DO CREME' : 'SABOR DO CREME', cfg.creamFlavors || [], 'creamFlavor', 1, original.creamFlavor ? [original.creamFlavor] : []) : '';
    const bottleFlavorMarkup = modalProduct.id === 'garrafinha' ? field('ESCOLHA O SABOR', cfg.bottleFlavors || [], 'bottleFlavor', 1, original.bottleFlavor ? [original.bottleFlavor] : []) : '';
    let creamQty = original.extraCream || 0;
    const creamExtraMarkup = ['acai', 'creme'].includes(modalProduct.id) ? `<div class="cream-extra-head"><label class="form-label">CREME ADICIONAL · +${money(cfg.extraCreamPrice)} CADA</label><div class="qty-control"><button type="button" id="cream-minus" aria-label="Diminuir creme adicional">−</button><span id="cream-qty">${creamQty}</span><button type="button" id="cream-plus" aria-label="Adicionar creme extra">+</button></div></div>` : '';
    const extrasMarkup = modalProduct.id === 'garrafinha' ? '' : `${cfg.flavors.length ? `${field('SABORES', cfg.flavors, 'flavors', 2, original.flavors || [])}<div class="choice-hint">Escolha até 2 sabores.</div>` : ''}${field('ADICIONAIS', cfg.addOns, 'addOns', 4, original.addOns || [])}<div class="choice-hint">${isAcai ? 'Açaí inclui até 4 adicionais e 1 calda.' : 'Escolha até 4 adicionais.'} Itens sem preço cadastrado ficam a combinar.</div>${field('COBERTURA / CALDA', cfg.toppings, 'toppings', 1, original.toppings || [])}${field('FRUTA', cfg.fruits, 'fruits', 1, original.fruits || [])}`;
    const hideCreamExtras = modalProduct.id === 'creme' && creamMode === 'plain';
    $('#modal-content').innerHTML = `<span class="section-kicker">MONTE DO SEU JEITO</span><h2 class="modal-title" id="modal-title">${safe(modalProduct.name)}</h2><p class="modal-desc">${safe(modalProduct.description)}</p><label class="form-label">ESCOLHA O TAMANHO</label><div class="size-options">${sizes.map(s => `<button type="button" class="option-card ${s.label === chosenSize ? 'selected' : ''}" data-size="${safe(s.label)}"><b>${safe(s.label)}</b><span>${money(s.price)}</span></button>`).join('')}</div>${creamModeMarkup}${creamFlavorMarkup}${bottleFlavorMarkup}<div id="cream-extras" ${hideCreamExtras ? 'hidden' : ''}>${extrasMarkup}</div>${creamExtraMarkup}<div class="modal-bottom"><span class="modal-price" id="modal-price">${money(sizes.find(s=>s.label===chosenSize).price + creamQty * cfg.extraCreamPrice)} <small>por unidade</small></span><button type="button" class="button button-yellow" id="save-product">${editingId ? 'Salvar alterações' : 'Adicionar ao pedido'} <span>↗</span></button></div>`;
    $$('[data-cream-mode]').forEach(b => b.addEventListener('click', () => {
      creamMode = b.dataset.creamMode;
      $$('[data-cream-mode]').forEach(x => x.classList.toggle('selected', x === b));
      $('#cream-extras').hidden = creamMode === 'plain';
      if (creamMode === 'plain') refreshPrice();
    }));
    const refreshPrice = () => { const base = sizes.find(s => s.label === chosenSize).price; $('#modal-price').innerHTML = `${money(base + creamQty * cfg.extraCreamPrice)} <small>por unidade</small>`; };
    $$('.option-card').forEach(b => b.addEventListener('click', () => { chosenSize = b.dataset.size; $$('.option-card').forEach(x => x.classList.toggle('selected', x === b)); refreshPrice(); }));
    $$('.choice-chip').forEach(b => b.addEventListener('click', () => { const group = b.closest('.choice-list'), limit = Number(group.dataset.limit); if (group.dataset.choiceGroup === 'creamFlavor' || group.dataset.choiceGroup === 'bottleFlavor') { $$('.choice-chip.selected', group).forEach(x => x.classList.remove('selected')); b.classList.add('selected'); return; } if (!b.classList.contains('selected') && $$('.choice-chip.selected', group).length >= limit) return toast(`Você pode escolher até ${limit}.`); b.classList.toggle('selected'); }));
    if ($('#cream-minus')) $('#cream-minus').onclick = () => { creamQty = Math.max(0, creamQty - 1); $('#cream-qty').textContent = creamQty; refreshPrice(); };
    if ($('#cream-plus')) $('#cream-plus').onclick = () => { creamQty++; $('#cream-qty').textContent = creamQty; refreshPrice(); };
    $('#save-product').onclick = () => {
      const choices = key => $$('.choice-list', $('#modal-content')).find(x => x.dataset.choiceGroup === key) ? $$('.choice-chip.selected', $$('.choice-list', $('#modal-content')).find(x => x.dataset.choiceGroup === key)).map(x => x.dataset.choice) : [];
      const creamFlavor = choices('creamFlavor')[0] || '';
      const bottleFlavor = choices('bottleFlavor')[0] || '';
      if (productId === 'creme' && !creamFlavor) return toast('Escolha um sabor de creme para continuar.');
      if (productId === 'garrafinha' && !bottleFlavor) return toast('Escolha um sabor para a garrafinha.');
      const plainCream = productId === 'creme' && creamMode === 'plain';
      const noExtras = plainCream || productId === 'garrafinha';
      const next = { id: editingId || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, productId, size: chosenSize, creamMode: productId === 'creme' ? creamMode : undefined, creamFlavor: ['creme', 'acai'].includes(productId) ? creamFlavor : '', bottleFlavor: productId === 'garrafinha' ? bottleFlavor : '', flavors: noExtras ? [] : choices('flavors'), addOns: noExtras ? [] : choices('addOns'), toppings: noExtras ? [] : choices('toppings'), fruits: noExtras ? [] : choices('fruits'), extraCream: ['creme', 'acai'].includes(productId) ? creamQty : 0, qty: original.qty || 1 };
      if (editingId) cart = cart.map(x => x.id === editingId ? next : x); else cart.push(next);
      persist(); closeModal(); toast(editingId ? 'Personalização atualizada.' : 'Adicionado ao pedido.');
    };
    $('#modal-backdrop').classList.add('open'); document.body.style.overflow = 'hidden';
  }
  function closeModal() { $('#modal-backdrop').classList.remove('open'); document.body.style.overflow = $('#cart-drawer').classList.contains('open') ? 'hidden' : ''; }
  function formMarkup() {
    return fillTemplate('delivery-form-template', {
      DELIVERY_HINT: cfg.deliveryFee == null ? 'Taxa de entrega a combinar.' : `Taxa de entrega: ${money(cfg.deliveryFee)}.`,
      NAME: safe(delivery.name), PHONE: safe(delivery.phone), STREET: safe(delivery.street), NUMBER: safe(delivery.number),
      NEIGHBORHOOD: safe(delivery.neighborhood), REFERENCE: safe(delivery.reference),
      SELECT_CASH: delivery.payment === 'Dinheiro' ? 'selected' : '', SELECT_PIX: delivery.payment === 'Pix' ? 'selected' : '',
      SELECT_CARD: delivery.payment === 'Cartão' ? 'selected' : '', CARD_FEE: money(cfg.cardFee),
      CARD_FEE_HINT: delivery.payment === 'Cartão' ? `Acréscimo do cartão: ${money(cfg.cardFee)} por pedido.` : '',
      DELIVERY_FEE: cfg.deliveryFee == null ? 'a combinar' : money(cfg.deliveryFee)
    });
  }
  function saveDeliveryForm() {
    const form = $('.checkout-form');
    if (!form) { toast('Não encontrei os campos de entrega. Feche e abra o carrinho novamente.'); return false; }
    const controls = $$('input, select', form);
    const missing = controls.find(el => el.required && !el.value.trim());
    if (missing) { missing.focus(); missing.reportValidity(); toast('Preencha nome, telefone, rua, número e bairro para revisar o pedido.'); return false; }
    const d = {}; controls.forEach(el => { if (el.name) d[el.name] = el.value; });
    delivery.name = d.name.trim(); delivery.phone = d.phone.trim(); delivery.street = d.street.trim(); delivery.number = d.number.trim(); delivery.neighborhood = d.neighborhood.trim(); delivery.reference = d.reference.trim(); delivery.payment = d.payment;
    localStorage.setItem('acai-delivery-v1', JSON.stringify(delivery)); cart.forEach(i => i.payment = delivery.payment); persist(); return true;
  }
  function reviewMarkup() {
    const products = cart.map(i => { const product = productById(i.productId); const mode = i.creamMode === 'plain' ? 'Só creme' : i.creamMode === 'with-addons' ? 'Só creme com adicionais' : ''; return `<p><b>${i.qty}× ${safe(product ? product.name : '')} · ${safe(i.size)}</b>${mode ? `<br>${safe(mode)}` : ''}${i.creamFlavor ? `<br>Sabor: ${safe(i.creamFlavor)}` : ''}${i.bottleFlavor ? `<br>Sabor: ${safe(i.bottleFlavor)}` : ''}${i.extraCream ? `<br>Creme adicional ×${i.extraCream} (+${money(i.extraCream * cfg.extraCreamPrice)})` : ''}<br>${safe([...(i.flavors||[]), ...(i.addOns||[]), ...(i.toppings||[]), ...(i.fruits||[])].join(', ') || (mode === 'Só creme' ? 'Sem adicionais' : 'Sem complementos'))} — ${money(unitPrice(i) * i.qty)}</p>`; }).join('');
    return fillTemplate('review-template', {
      PRODUCTS: products, SUBTOTAL: money(subTotal()), DELIVERY_FEE: cfg.deliveryFee == null ? 'a combinar' : money(cfg.deliveryFee),
      CARD_FEE_LINE: delivery.payment === 'Cartão' ? ` · Acréscimo: ${money(cfg.cardFee)} por pedido` : '',
      PARTIAL_LABEL: cfg.deliveryFee == null ? ' parcial' : '', TOTAL: money(orderTotal()),
      PENDING_DELIVERY: cfg.deliveryFee == null ? ' + entrega a combinar' : '', CUSTOMER: safe(delivery.name),
      PHONE: safe(delivery.phone), STREET: safe(delivery.street), NUMBER: safe(delivery.number),
      NEIGHBORHOOD: safe(delivery.neighborhood), REFERENCE: safe(delivery.reference || 'Não informada'), PAYMENT: safe(delivery.payment)
    });
  }
  function checkoutContent(step) {
    checkoutStep = step;
    const title = step === 'delivery' ? 'Onde entregamos?' : step === 'review' ? 'Confira seu pedido' : 'Seu pedido está pronto';
    const kicker = step === 'delivery' ? 'ENTREGA & PAGAMENTO' : step === 'review' ? 'REVISÃO FINAL' : 'FINALIZAÇÃO';
    const content = step === 'delivery' ? formMarkup() : step === 'review' ? reviewMarkup() : $('#finalization-template').innerHTML;
    const buttons = step === 'delivery' ? `<button class="button button-quiet" data-step-back="cart">Voltar</button><button class="button button-yellow" id="continue-review">Revisar <span>↗</span></button>` : step === 'review' ? `<button class="button button-quiet" data-step-back="delivery">Editar entrega</button><button class="button button-yellow" id="send-whatsapp">Enviar pelo WhatsApp <span>↗</span></button>` : `<button class="button button-quiet" data-step-back="review">Voltar</button><button class="button button-yellow" id="send-whatsapp">Enviar pelo WhatsApp <span>↗</span></button>`;
    $('#cart-items').innerHTML = `<div class="section-kicker">${kicker}</div><h3 style="font:700 22px var(--display);margin:8px 0 18px">${title}</h3>${content}<div class="checkout-actions">${buttons}</div>`;
    $('#drawer-footer').innerHTML = `<div class="subtotal-row"><span>Total do pedido</span><strong>${money(orderTotal())}</strong></div>${delivery.payment === 'Cartão' ? `<div class="fee-note">Inclui acréscimo de ${money(cfg.cardFee)} do cartão</div>` : ''}${cfg.deliveryFee == null ? '<div class="fee-note">+ entrega a combinar</div>' : `<div class="fee-note">Entrega: ${money(cfg.deliveryFee)}</div>`}`;
    const reviewButton = $('#continue-review');
    if (reviewButton) reviewButton.onclick = () => { if (saveDeliveryForm()) checkoutContent('review'); };
    const whatsappButton = $('#send-whatsapp');
    if (whatsappButton) whatsappButton.onclick = sendOrderToWhatsapp;
  }
  function goCheckout() { if (!cart.length) return; delivery.payment = delivery.payment || 'Pix'; cart.forEach(i => i.payment = delivery.payment); checkoutContent('delivery'); }
  function sendOrderToWhatsapp() {
    if (!cfg.whatsapp || !/^\d{10,15}$/.test(cfg.whatsapp)) return toast('Configure o número da loja em config.js para habilitar o WhatsApp.');
    const url = `https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent(whatsappMessage())}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }
  function whatsappMessage() {
    const rows = cart.map(i => {
      const p = productById(i.productId); const details = [...(i.creamMode ? [`Opção: ${i.creamMode === 'plain' ? 'só creme' : 'só creme com adicionais'}`] : []), ...(i.creamFlavor ? [`Sabor: ${i.creamFlavor}`] : []), ...(i.bottleFlavor ? [`Sabor: ${i.bottleFlavor}`] : []), ...(i.flavors||[]).map(x=>`Sabor: ${x}`), ...(i.addOns||[]).map(x=>`Adicional: ${x}${hasOwn(cfg.additionalPrices,x)?` (${money(cfg.additionalPrices[x])})`:''}`), ...(i.toppings||[]).map(x=>`Calda: ${x}`), ...(i.fruits||[]).map(x=>`Fruta: ${x}${hasOwn(cfg.additionalPrices,x)?` (${money(cfg.additionalPrices[x])})`:''}`), ...(i.extraCream ? [`Creme adicional: ${i.extraCream} (+${money(i.extraCream*cfg.extraCreamPrice)})`] : [])];
      return `• ${i.qty}x ${p.name} (${i.size})${details.length ? `\n  ${details.join('\n  ')}` : ''}\n  ${money(unitPrice(i)*i.qty)}`;
    });
    return [`Olá! Quero fazer este pedido:`, ``, `*Cliente:* ${delivery.name}`, `*Telefone:* ${delivery.phone}`, `*Rua:* ${delivery.street}`, `*Número:* ${delivery.number}`, `*Bairro:* ${delivery.neighborhood}`, `*Referência:* ${delivery.reference || 'Não informada'}`, ``, `*Itens:*`, ...rows, ``, `*Pagamento:* ${delivery.payment}${delivery.payment==='Cartão'?` (+ ${money(cfg.cardFee)} por pedido)`:''}`, `*Subtotal:* ${money(subTotal())}`, `*Entrega:* ${cfg.deliveryFee == null ? 'a combinar' : money(cfg.deliveryFee)}`, `*Total:* ${money(orderTotal())}${cfg.deliveryFee == null ? ' + entrega a combinar' : ''}`].join('\n');
  }
  function renderAdminIngredients() {
    const group = $('#ingredient-group').value;
    $('#admin-ingredient-list').innerHTML = (cfg[group] || []).map((name, index) => `<div class="admin-ingredient"><span>${safe(name)}</span><button type="button" class="admin-remove" data-remove-ingredient="${index}" aria-label="Remover ${safe(name)}">Remover</button></div>`).join('') || '<p class="admin-empty">Nenhum ingrediente cadastrado.</p>';
  }
  async function saveIngredients(nextIngredients) {
    if (!hasSharedStore() || !ingredientsReady || !adminAccessToken) throw new Error('O banco compartilhado ainda não está conectado.');
    const response = await fetch(`${cfg.supabaseUrl.replace(/\/$/, '')}/rest/v1/store_settings?id=eq.1`, {
      method: 'PATCH', headers: { ...supabaseHeaders(adminAccessToken), Prefer: 'return=minimal' },
      body: JSON.stringify({ ingredients: nextIngredients })
    });
    if (!response.ok) throw new Error('Não foi possível salvar no banco compartilhado. Confira o login e as políticas do Supabase.');
    applyIngredients(nextIngredients); renderAdminIngredients(); renderProducts();
  }
  async function resetIngredients() {
    try {
      const defaults = Object.fromEntries(ingredientGroups.map(group => [group, [...defaultIngredients[group]]]));
      await saveIngredients(defaults); toast('Ingredientes padrão restaurados para todos os clientes.');
    } catch (error) { toast(error.message); }
  }
  function openAdmin() { $('#admin-backdrop').classList.add('open'); document.body.style.overflow = 'hidden'; if ($('#admin-panel').hidden) setTimeout(() => $('#admin-email').focus(), 50); }
  function closeAdmin() { $('#admin-backdrop').classList.remove('open'); document.body.style.overflow = ''; }
  $('#category-pills').addEventListener('click', e => { const button = e.target.closest('[data-category]'); if (button) { category = button.dataset.category; renderCategories(); renderProducts(); } });
  $('#product-grid').addEventListener('click', e => { const button = e.target.closest('[data-product]'); if (button) openModal(button.dataset.product); });
  $('#open-cart').onclick = openCart; $('#close-cart').onclick = closeCart; $('#drawer-backdrop').onclick = closeCart;
  $('#open-admin').onclick = openAdmin; $('#close-admin').onclick = closeAdmin;
  $('#admin-backdrop').addEventListener('click', e => { if (e.target === $('#admin-backdrop')) closeAdmin(); });
  async function loginAdmin() {
    const email = $('#admin-email').value.trim(), password = $('#admin-password').value;
    if (!hasSharedStore()) { $('#admin-error').textContent = 'O banco compartilhado ainda não foi configurado.'; return; }
    if (!ingredientsReady) { $('#admin-error').textContent = 'Não consegui conectar ao banco compartilhado. Confira o Supabase.'; return; }
    $('#admin-error').textContent = 'Entrando...';
    try {
      const response = await fetch(`${cfg.supabaseUrl.replace(/\/$/, '')}/auth/v1/token?grant_type=password`, { method: 'POST', headers: supabaseHeaders(), body: JSON.stringify({ email, password }) });
      const session = await response.json();
      if (!response.ok || !session.access_token) throw new Error('E-mail ou senha incorretos.');
      rememberAdminSession(session);
      $('#admin-login').hidden = true; $('#admin-panel').hidden = false; $('#admin-error').textContent = ''; renderAdminIngredients();
    } catch (error) { $('#admin-error').textContent = error.message || 'Não consegui entrar no admin.'; }
  }
  $('#admin-login-button').onclick = loginAdmin;
  $('#admin-password').addEventListener('keydown', e => { if (e.key === 'Enter') loginAdmin(); });
  $('#admin-logout').onclick = () => {
    const token = adminAccessToken;
    if (token && hasSharedStore()) fetch(`${cfg.supabaseUrl.replace(/\/$/, '')}/auth/v1/logout`, { method: 'POST', headers: supabaseHeaders(token) }).catch(() => {});
    localStorage.removeItem(adminSessionKey);
    adminAccessToken = ''; $('#admin-panel').hidden = true; $('#admin-login').hidden = false;
    $('#admin-email').value = ''; $('#admin-password').value = ''; closeAdmin();
  };
  $('#ingredient-group').addEventListener('change', renderAdminIngredients);
  $('#admin-add-form').addEventListener('submit', e => {
    e.preventDefault(); const group = $('#ingredient-group').value; const name = $('#ingredient-name').value.trim(); if (!name) return;
    const next = Object.fromEntries(ingredientGroups.map(key => [key, [...(cfg[key] || [])]]));
    if (next[group].some(value => value.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'))) { $('#ingredient-name').setCustomValidity('Esse ingrediente já existe.'); $('#ingredient-name').reportValidity(); $('#ingredient-name').setCustomValidity(''); return; }
    next[group].push(name);
    saveIngredients(next).then(() => { $('#ingredient-name').value = ''; toast('Salvo para todos os clientes.'); }).catch(error => toast(error.message));
  });
  $('#admin-ingredient-list').addEventListener('click', e => {
    const button = e.target.closest('[data-remove-ingredient]'); if (!button) return;
    const next = Object.fromEntries(ingredientGroups.map(key => [key, [...(cfg[key] || [])]]));
    next[$('#ingredient-group').value].splice(Number(button.dataset.removeIngredient), 1);
    saveIngredients(next).then(() => toast('Removido para todos os clientes.')).catch(error => toast(error.message));
  });
  $('#reset-ingredients').onclick = resetIngredients;
  $('#close-modal').onclick = closeModal; $('#modal-backdrop').addEventListener('click', e => { if (e.target === $('#modal-backdrop')) closeModal(); });
  $('#cart-items').addEventListener('click', e => {
    const edit = e.target.closest('.edit-cart-item'); if (edit) { const item = cart.find(x => x.id === edit.dataset.id); if (item) openModal(item.productId, item); return; }
    const remove = e.target.closest('[data-remove]'); if (remove) { cart = cart.filter(x => x.id !== remove.dataset.remove); persist(); toast('Item removido.'); return; }
    const qty = e.target.closest('[data-qty]'); if (qty) { const item = cart.find(x => x.id === qty.dataset.id); if (item) { item.qty = Math.max(1, item.qty + Number(qty.dataset.qty)); persist(); } return; }
    if (e.target.closest('#begin-checkout')) { goCheckout(); return; }
    if (e.target.closest('#continue-finish')) { checkoutContent('finish'); return; }
    const back = e.target.closest('[data-step-back]'); if (back) { if (back.dataset.stepBack === 'cart') renderCart(); else checkoutContent(back.dataset.stepBack); return; }
  });
  $('#cart-items').addEventListener('change', e => {
    if (!e.target.matches('.checkout-form select[name="payment"]')) return;
    delivery.payment = e.target.value;
    const card = delivery.payment === 'Cartão';
    const feeNote = $('#payment-fee-note');
    if (feeNote) feeNote.textContent = card ? `Acréscimo do cartão: ${money(cfg.cardFee)} por pedido.` : '';
    const label = $('.drawer-footer .subtotal-row span');
    const total = $('.drawer-footer .subtotal-row strong');
    if (label) label.textContent = 'Total do pedido';
    if (total) total.textContent = money(orderTotal());
  });
  $('#drawer-footer').addEventListener('click', e => { if (e.target.closest('#begin-checkout')) goCheckout(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal(); closeCart(); closeAdmin(); } });
  loadSharedIngredients().finally(async () => { await restoreAdminSession(); renderCategories(); renderProducts(); renderCart(); });
  const observer = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { $$('.desktop-nav a').forEach(a => a.classList.toggle('active', a.dataset.nav === entry.target.id)); } }), { rootMargin: '-35% 0px -55% 0px' });
  $$('.page-section[id]').forEach(section => observer.observe(section));
})();
