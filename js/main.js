// ShopScout Main JavaScript
// Handles Cart, Wishlist, Compare, Theme, and App Utilities

// Manual scroll restoration avoids browser jumping to footer before dynamic products render
if (typeof history !== 'undefined' && 'scrollRestoration' in history) {
  history.scrollRestoration = 'manual';
}

const ShopScout = {
  // LocalStorage Keys
  KEYS: {
    WISHLIST: 'shopscout_wishlist',
    COMPARE: 'shopscout_compare',
    ALERTS: 'shopscout_alerts',
    THEME: 'shopscout_theme',
    CLICKS: 'shopscout_clicks',
    CUSTOM_PRODUCTS: 'shopscout_custom_products',
    DELETED_PRODUCTS: 'shopscout_deleted_products',
    USER: 'shopscout_user',
    REGISTERED_USERS: 'shopscout_registered_users'
  },

  init() {
    this.updateBadges();
    this.renderCompareDrawer();
    this.initSecretAdminShortcut();
    this.initScrollRestoreListeners();
    window.addEventListener('storage', () => this.updateBadges());
    window.addEventListener('shopscout:cart_updated', () => this.updateBadges());
    window.addEventListener('shopscout:wishlist_updated', () => this.updateBadges());
    window.addEventListener('shopscout:compare_updated', () => this.updateBadges());
  },

  // Save scroll position and clicked product id before navigating to product details
  saveScrollBeforeNavigate(productId) {
    try {
      const scrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
      sessionStorage.setItem('shopscout_last_scroll_pos', String(scrollY));
      sessionStorage.setItem('shopscout_scroll_page', window.location.pathname);
      if (productId) {
        sessionStorage.setItem('shopscout_last_product_id', String(productId));
      }
    } catch (e) {}
  },

  // Restore scroll position to clicked product card or previous scroll offset
  restoreSavedScroll() {
    try {
      const savedPage = sessionStorage.getItem('shopscout_scroll_page');
      const savedPos = sessionStorage.getItem('shopscout_last_scroll_pos');
      const savedId = sessionStorage.getItem('shopscout_last_product_id');

      if (!savedPage || savedPage !== window.location.pathname) {
        return;
      }

      // Clear so fresh navigation does not auto-scroll
      sessionStorage.removeItem('shopscout_scroll_page');
      sessionStorage.removeItem('shopscout_last_scroll_pos');
      sessionStorage.removeItem('shopscout_last_product_id');

      const numPos = savedPos ? parseInt(savedPos, 10) : 0;

      // Allow DOM to settle before positioning
      requestAnimationFrame(() => {
        if (savedId) {
          const targetCard = document.querySelector(`.product-card[data-id="${savedId}"]`);
          if (targetCard) {
            targetCard.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
            return;
          }
        }
        if (numPos > 0) {
          window.scrollTo({ top: numPos, behavior: 'instant' });
        }
      });
    } catch (e) {}
  },

  // Listen for clicks on products to save state before leaving page
  initScrollRestoreListeners() {
    document.addEventListener('click', (e) => {
      const detailsLink = e.target.closest('a[href*="product-details.html"]');
      const card = e.target.closest('.product-card');
      if (detailsLink || card) {
        let productId = card ? card.dataset.id : '';
        if (!productId && detailsLink && detailsLink.href) {
          const match = detailsLink.href.match(/[?&]id=([^&]+)/);
          if (match) productId = decodeURIComponent(match[1]);
        }
        this.saveScrollBeforeNavigate(productId);
      }
    }, true);

    window.addEventListener('pageshow', () => {
      this.restoreSavedScroll();
    });
  },

  // Secret Admin Portal Shortcut (Ctrl + Shift + A / Cmd + Shift + A)
  openAdminPortal() {
    const isInsidePages = window.location.pathname.includes('/pages/');
    const adminPath = isInsidePages ? '../admin/products.html' : 'admin/products.html';
    window.location.href = adminPath;
  },

  initSecretAdminShortcut() {
    window.addEventListener('keydown', (e) => {
      // Check for Ctrl + Shift + A or Cmd + Shift + A
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
        e.preventDefault();
        ShopScout.toast('Opening Admin Control Portal...', 'info');
        setTimeout(() => {
          ShopScout.openAdminPortal();
        }, 300);
      }
    });
  },

  // State Getters
  getWishlist() {
    try {
      return JSON.parse(localStorage.getItem(this.KEYS.WISHLIST)) || [];
    } catch {
      return [];
    }
  },

  getCompare() {
    try {
      return JSON.parse(localStorage.getItem(this.KEYS.COMPARE)) || [];
    } catch {
      return [];
    }
  },

  getAlerts() {
    try {
      return JSON.parse(localStorage.getItem(this.KEYS.ALERTS)) || {};
    } catch {
      return {};
    }
  },

  getClicks() {
    try {
      return JSON.parse(localStorage.getItem(this.KEYS.CLICKS)) || [];
    } catch {
      return [];
    }
  },

  getAffiliateConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem('shopscout_affiliate_config'));
      if (saved && saved.amazonTag) return saved;
    } catch (e) {}
    return {
      amazonTag: 'dhirajkuma05e-21'
    };
  },

  getApiBase() {
    if (typeof window !== 'undefined') {
      const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      if (isLocal) {
        return (window.location.port === '3000') ? '' : 'http://localhost:3000';
      }
    }
    return '';
  },

  async loadServerAffiliateConfig() {
    try {
      const apiBase = this.getApiBase();
      const res = await fetch(`${apiBase}/api/config/affiliate`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          const cfg = { amazonTag: data.amazonTag };
          localStorage.setItem('shopscout_affiliate_config', JSON.stringify(cfg));
          return cfg;
        }
      }
    } catch (e) {}
    return this.getAffiliateConfig();
  },

  async quickAddToCart(productId, event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    try {
      if (typeof ProductService !== 'undefined') {
        const product = await ProductService.getProductById(productId);
        if (product && typeof CartService !== 'undefined') {
          CartService.addToCart(product, 1);
          return;
        }
      }
    } catch (e) {
      console.warn('Error fetching product for cart:', e);
    }
    if (typeof CartService !== 'undefined') {
      CartService.openDrawer();
    }
  },

  // Wishlist Actions
  toggleWishlist(productId) {
    let list = this.getWishlist();
    const index = list.indexOf(productId);
    let added = false;
    if (index > -1) {
      list.splice(index, 1);
      this.toast('Removed from your Wishlist', 'info');
    } else {
      list.push(productId);
      added = true;
      this.toast('Added to your Wishlist!', 'success');
    }
    localStorage.setItem(this.KEYS.WISHLIST, JSON.stringify(list));
    this.updateBadges();
    
    // Update any heart icons on the page
    document.querySelectorAll(`[data-wishlist-id="${productId}"]`).forEach(el => {
      el.classList.toggle('active', added);
      const icon = el.querySelector('i');
      if (icon) {
        icon.className = added ? 'fa-solid fa-heart' : 'fa-regular fa-heart';
      }
    });

    // Custom event
    window.dispatchEvent(new CustomEvent('shopscout:wishlist_updated', { detail: { list } }));
    return added;
  },

  isInWishlist(productId) {
    return this.getWishlist().includes(productId);
  },

  // Compare Actions (max 4 products)
  toggleCompare(productId) {
    let list = this.getCompare();
    const index = list.indexOf(productId);
    let added = false;
    if (index > -1) {
      list.splice(index, 1);
      this.toast('Removed from Comparison', 'info');
    } else {
      if (list.length >= 4) {
        this.toast('You can compare up to 4 products at once.', 'warning');
        return false;
      }
      list.push(productId);
      added = true;
      this.toast('Added to Comparison Drawer', 'success');
    }
    localStorage.setItem(this.KEYS.COMPARE, JSON.stringify(list));
    this.updateBadges();
    this.renderCompareDrawer();

    document.querySelectorAll(`[data-compare-id="${productId}"]`).forEach(el => {
      el.classList.toggle('active', added);
    });

    window.dispatchEvent(new CustomEvent('shopscout:compare_updated', { detail: { list } }));
    return added;
  },

  isInCompare(productId) {
    return this.getCompare().includes(productId);
  },

  clearCompare() {
    localStorage.setItem(this.KEYS.COMPARE, JSON.stringify([]));
    this.updateBadges();
    this.renderCompareDrawer();
    document.querySelectorAll(`[data-compare-id]`).forEach(el => el.classList.remove('active'));
    this.toast('Comparison list cleared', 'info');
    window.dispatchEvent(new CustomEvent('shopscout:compare_updated', { detail: { list: [] } }));
  },

  // 1-Click WhatsApp Deal Share
  async shareOnWhatsApp(productId) {
    try {
      let product = null;
      if (typeof ProductService !== 'undefined') {
        product = await ProductService.getProductById(productId);
      }
      if (!product) {
        const custom = JSON.parse(localStorage.getItem(this.KEYS.CUSTOM_PRODUCTS)) || [];
        product = custom.find(p => p.id === productId);
      }
      if (!product) return;

      const origin = window.location.origin;
      const isPagesSubdir = window.location.pathname.includes('/pages/');
      const shareUrl = isPagesSubdir 
        ? `${origin}/pages/product-details.html?id=${product.id}`
        : `${origin}/pages/product-details.html?id=${product.id}`;

      const discount = product.discount ? `${product.discount}% OFF` : '';
      const text = `🔥 *Loot Deal Alert on ShopScout!* 🛍️\n\n*${product.name}*\n💰 Deal Price: ${this.formatPrice(product.price)}${product.originalPrice ? ` (MRP: ${this.formatPrice(product.originalPrice)})` : ''} ${discount}\n🛒 Store: ${product.marketplace || 'Amazon'}\n\n👉 Check Deal & Compare Live Rates:\n${shareUrl}`;

      const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
      window.open(waUrl, '_blank', 'noopener,noreferrer');
      this.toast('Opening WhatsApp to share deal...', 'success');
    } catch (e) {
      console.error('Error sharing on WhatsApp:', e);
    }
  },

  // Currency Formatter
  formatPrice(num) {
    if (isNaN(num)) return '₹0';
    return '₹' + Number(num).toLocaleString('en-IN');
  },

  // Responsive Amazon Image Optimizer
  getOptimizedThumb(url, size = 480) {
    if (!url || typeof url !== 'string') return url;
    if (url.includes('media-amazon.com/images/I/') || url.includes('images-amazon.com/images/I/')) {
      if (/\._[A-Za-z0-9_,.-]+_\.jpg$/i.test(url)) {
        return url.replace(/\._[A-Za-z0-9_,.-]+_\.jpg$/i, `._AC_UL${size}_FMwebp_QL75_.jpg`);
      } else if (/\.jpg$/i.test(url)) {
        return url.replace(/\.jpg$/i, `._AC_UL${size}_FMwebp_QL75_.jpg`);
      }
    }
    return url;
  },

  // Toast System
  toast(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = 'toast';
    
    let iconClass = 'fa-solid fa-circle-info';
    if (type === 'success') iconClass = 'fa-solid fa-circle-check';
    if (type === 'warning') iconClass = 'fa-solid fa-triangle-exclamation';
    if (type === 'danger') iconClass = 'fa-solid fa-circle-xmark';

    toast.innerHTML = `
      <i class="${iconClass} toast-icon ${type}"></i>
      <span class="toast-message">${message}</span>
    `;

    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(12px)';
      toast.style.transition = 'all 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 3200);
  },

  // Header Counters Dynamic Update (Wishlist, Compare, Cart)
  updateBadges() {
    const wishlistCount = this.getWishlist().length;
    const compareCount = this.getCompare().length;

    // Get Cart count from localStorage
    let cartCount = 0;
    try {
      const cart = JSON.parse(localStorage.getItem('shopscout_cart')) || [];
      cartCount = cart.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
    } catch (e) {
      cartCount = 0;
    }

    const animateBadge = (el, count) => {
      const prevCount = el.textContent;
      el.textContent = count;
      el.style.display = count > 0 ? 'flex' : 'none';
      if (String(prevCount) !== String(count) && count > 0) {
        el.style.transform = 'scale(1.4)';
        el.style.transition = 'transform 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
        setTimeout(() => {
          el.style.transform = 'scale(1)';
        }, 220);
      }
    };

    // 1. Wishlist Badge
    document.querySelectorAll('.wishlist-badge-count').forEach(el => animateBadge(el, wishlistCount));

    // 2. Compare Badge
    document.querySelectorAll('.compare-badge-count').forEach(el => animateBadge(el, compareCount));

    // 3. Cart Badge
    document.querySelectorAll('.cart-count-badge, .cart-badge-count').forEach(el => animateBadge(el, cartCount));
  },

  // Open Buy modal / redirect to Amazon
  async openBuyModal(productOrId) {
    let product = null;

    if (typeof productOrId === 'object' && productOrId !== null) {
      product = productOrId;
    } else if (typeof productOrId === 'string') {
      // 1. Direct localStorage check first for newly added admin products
      try {
        const custom = JSON.parse(localStorage.getItem(ShopScout.KEYS.CUSTOM_PRODUCTS)) || [];
        product = custom.find(p => String(p.id) === String(productOrId) || p.name === productOrId);
      } catch (e) {}

      // 2. ProductService lookup
      if (!product && window.ProductService) {
        if (ProductService._cache) ProductService._cache = null; // Force fresh read
        const all = await ProductService.getAllProducts();
        product = all.find(p => String(p.id) === String(productOrId) || p.name === productOrId);
      }

      // 3. Fallback: extract from DOM card
      if (!product) {
        const card = document.querySelector(`.product-card[data-id="${productOrId}"]`);
        const name = card ? card.querySelector('.product-title a')?.textContent?.trim() : decodeURIComponent(productOrId);
        const cardAffiliateUrl = card ? (card.getAttribute('data-affiliate-url') || card.querySelector('.btn-card-buy')?.getAttribute('data-affiliate-url') || '') : '';
        
        let extractedPrice = 12999;
        if (card) {
          const priceText = card.querySelector('.product-current-price')?.textContent || '';
          const num = parseInt(priceText.replace(/[^0-9]/g, ''), 10);
          if (num) extractedPrice = num;
        }

        product = {
          id: productOrId,
          name: name || decodeURIComponent(productOrId),
          price: extractedPrice,
          originalPrice: Math.round(extractedPrice * 1.35),
          image: card ? card.querySelector('.product-card-img')?.src : 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=800&auto=format&fit=crop&q=80',
          marketplace: 'Amazon',
          affiliateUrl: cardAffiliateUrl || `https://www.amazon.in/s?k=${encodeURIComponent(name || 'product')}&tag=shopscout-21`,
          stores: []
        };
      }
    }

    if (!product) return;

    const prodName = product.name || 'Product';
    const cleanEncodedName = encodeURIComponent(prodName.replace(/[()]/g, ' ').trim());

    const affConfig = this.getAffiliateConfig();
    const activeAmzTag = affConfig.amazonTag || 'dhirajkuma05e-21';

    // 0. High-priority exact ASIN override
    const EXACT_ASIN_MAP = {
      'vritraz': 'B082415P11',
      'pigeon': 'B01LWYDEQ7',
      'smashic': 'B0BSLKMG4T'
    };
    let amzUrl = '';
    const lowerTitle = (product.name || '').toLowerCase();
    for (const [kw, exactAsin] of Object.entries(EXACT_ASIN_MAP)) {
      if (lowerTitle.includes(kw)) {
        amzUrl = `https://www.amazon.in/dp/${exactAsin}?tag=${activeAmzTag}`;
        break;
      }
    }

    // 1. Direct ASIN lookup first (Fastest & 100% Direct to Product Page)
    if (!amzUrl && product.asin && /^[A-Z0-9]{10}$/i.test(product.asin)) {
      amzUrl = `https://www.amazon.in/dp/${product.asin.toUpperCase()}?tag=${activeAmzTag}`;
    }

    // 2. Direct DP URL in affiliateUrl, amazonUrl or stores
    if (!amzUrl) {
      const candidates = [
        product.amazonUrl,
        product.affiliateUrl,
        ...(Array.isArray(product.marketplacePrices) ? product.marketplacePrices.map(m => m.url) : []),
        ...(Array.isArray(product.stores) ? product.stores.map(s => s.affiliateUrl || s.url) : [])
      ].filter(Boolean);

      for (const u of candidates) {
        const m = u.match(/(?:\/dp\/|\/gp\/product\/|\/ASIN\/|link\.amazon\/)([A-Z0-9]{10})/i);
        if (m) {
          amzUrl = `https://www.amazon.in/dp/${m[1].toUpperCase()}?tag=${activeAmzTag}`;
          break;
        }
      }
    }

    // 3. If still empty or search page, query backend direct-link resolver
    if (!amzUrl || amzUrl.includes('/s?k=')) {
      try {
        const apiBase = this.getApiBase();
        const res = await fetch(`${apiBase}/api/products/direct-link?store=Amazon&query=${cleanEncodedName}`);
        if (res.ok) {
          const d = await res.json();
          if (d.directUrl && !d.directUrl.includes('/s?k=')) {
            amzUrl = d.directUrl;
          }
        }
      } catch (e) {}
    }

    // 4. Fallback search only if no direct link could be determined
    if (!amzUrl) {
      amzUrl = `https://www.amazon.in/s?k=${cleanEncodedName}&tag=${activeAmzTag}`;
    }

    // Direct One-Click Amazon Redirection
    this.triggerAffiliateRedirect(prodName, 'Amazon', amzUrl);
  },

  // Redirect to Amazon with affiliate tag
  async triggerAffiliateRedirect(productName, storeName, targetUrl) {
    const decodedName = decodeURIComponent(productName);
    const store = 'Amazon';
    let finalUrl = targetUrl;
    const cleanSearchQuery = encodeURIComponent(decodedName.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim());
    const affConfig = this.getAffiliateConfig();
    const activeAmzTag = affConfig.amazonTag || 'dhirajkuma05e-21';

    // If targetUrl contains an ASIN anywhere, ensure it's a direct /dp/ product URL
    if (finalUrl) {
      const asinMatch = finalUrl.match(/(?:\/dp\/|\/gp\/product\/|\/ASIN\/|link\.amazon\/)([A-Z0-9]{10})/i);
      if (asinMatch) {
        finalUrl = `https://www.amazon.in/dp/${asinMatch[1].toUpperCase()}?tag=${activeAmzTag}`;
      }
    }

    // Clean broken placeholders or non-amazon URLs
    if (finalUrl && (!finalUrl.includes('amazon') && !finalUrl.includes('amzn'))) {
      finalUrl = '';
    }

    // If target URL is still a search page or empty, resolve the exact direct product buy page!
    if (!finalUrl || finalUrl === '#' || finalUrl.includes('/s?k=')) {
      try {
        const apiBase = this.getApiBase();
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 2000);
        const res = await fetch(`${apiBase}/api/products/direct-link?store=Amazon&query=${cleanSearchQuery}`, {
          signal: controller.signal
        });
        clearTimeout(timeout);
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.directUrl && !data.directUrl.includes('/s?k=')) {
            finalUrl = data.directUrl;
          }
        }
      } catch (e) {}
    }

    if (!finalUrl || finalUrl === '#' || finalUrl.includes('example.com') || finalUrl.includes('ref=cs_404_link')) {
      finalUrl = `https://www.amazon.in/s?k=${cleanSearchQuery}&tag=${activeAmzTag}`;
    } else {
      // Preserve direct product URL and ensure active affiliate tag is appended or replaced
      if (!finalUrl.includes('tag=')) {
        finalUrl += (finalUrl.includes('?') ? '&' : '?') + `tag=${activeAmzTag}`;
      } else {
        finalUrl = finalUrl.replace(/tag=[^&#]+/i, `tag=${activeAmzTag}`);
      }
    }

    // Log outbound affiliate click
    const clicks = this.getClicks();
    clicks.push({
      productName: decodedName,
      marketplace: store,
      timestamp: new Date().toISOString(),
      url: finalUrl
    });
    localStorage.setItem(this.KEYS.CLICKS, JSON.stringify(clicks));

    // Open destination in a clean new tab while keeping the current ShopScout tab completely intact
    try {
      const link = document.createElement('a');
      link.href = finalUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (e) {
      window.open(finalUrl, '_blank', 'noopener,noreferrer');
    }
  },

  // Floating Compare Drawer
  renderCompareDrawer() {
    if (window.location.pathname.includes('/admin/')) {
      const existing = document.getElementById('compare-drawer');
      if (existing) existing.remove();
      return;
    }

    const compareIds = this.getCompare();
    let drawer = document.getElementById('compare-drawer');

    if (compareIds.length === 0) {
      if (drawer) {
        drawer.classList.remove('active');
        drawer.remove();
      }
      return;
    }

    if (!drawer) {
      drawer = document.createElement('div');
      drawer.id = 'compare-drawer';
      drawer.className = 'compare-drawer';
      document.body.appendChild(drawer);
    }

    // Determine correct relative path for compare.html based on location
    const isPagesSubdir = window.location.pathname.includes('/pages/');
    const compareUrl = isPagesSubdir ? 'compare.html' : 'pages/compare.html';

    drawer.innerHTML = `
      <div class="container compare-drawer-content">
        <div style="display: flex; align-items: center; gap: 0.75rem;">
          <div class="badge badge-primary">
            <i class="fa-solid fa-scale-balanced"></i> ${compareIds.length}/4 Selected
          </div>
          <span style="font-size: 0.85rem; font-weight: 600; color: var(--text);">Compare Products</span>
        </div>
        <div class="compare-slots" id="drawer-compare-slots">
          ${compareIds.map(id => `
            <div class="compare-slot">
              <span class="compare-slot-title">Item #${id}</span>
              <button type="button" class="compare-slot-remove" onclick="ShopScout.toggleCompare('${id}')" title="Remove" aria-label="Remove"><i class="fa-solid fa-xmark"></i></button>
            </div>
          `).join('')}
        </div>
        <div style="display: flex; align-items: center; gap: 0.75rem;">
          <button class="btn btn-outline btn-sm" onclick="ShopScout.clearCompare()">Clear</button>
          <a href="${compareUrl}" class="btn btn-primary btn-sm">Compare Now &rarr;</a>
        </div>
      </div>
    `;

    drawer.classList.add('active');
  },

  // Theme Management
  initTheme() {
    const saved = localStorage.getItem(this.KEYS.THEME) || 'light';
    document.documentElement.setAttribute('data-theme', saved);

    document.querySelectorAll('.theme-toggle-btn').forEach(btn => {
      btn.onclick = () => {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem(this.KEYS.THEME, next);
      };
    });
  },

  // Price Drop Alert Setter
  setPriceAlert(productId, targetPrice, email) {
    const alerts = this.getAlerts();
    alerts[productId] = {
      targetPrice: Number(targetPrice),
      email: email || 'user@example.com',
      createdAt: new Date().toISOString()
    };
    localStorage.setItem(this.KEYS.ALERTS, JSON.stringify(alerts));
    this.toast(`Price alert activated for ₹${Number(targetPrice).toLocaleString('en-IN')}!`, 'success');
  },

  // Trust Features Interactive Modals
  openTrustModal(type) {
    let modal = document.getElementById('trust-feature-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'trust-feature-modal';
      modal.className = 'modal-overlay';
      document.body.appendChild(modal);
    }

    const isPagesSubdir = window.location.pathname.includes('/pages/');
    const basePath = isPagesSubdir ? '' : 'pages/';

    let content = '';

    if (type === 'tracking') {
      content = `
        <div class="modal-card" style="max-width: 520px; text-align: left; padding: 2rem;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 1.25rem;">
            <div style="display: flex; align-items: center; gap: 0.75rem;">
              <div style="width: 44px; height: 44px; border-radius: 12px; background: rgba(37,99,235,0.12); color: #2563eb; display: flex; align-items: center; justify-content: center; font-size: 1.35rem;">
                <i class="fa-solid fa-chart-line"></i>
              </div>
              <div>
                <h3 style="margin: 0; font-size: 1.2rem; font-weight: 800;">Live Price Tracking</h3>
                <span style="font-size: 0.8rem; color: var(--muted);">Real-Time Retailer Comparison</span>
              </div>
            </div>
            <button type="button" class="btn-icon" onclick="document.getElementById('trust-feature-modal').classList.remove('active')" style="background: var(--surface-subtle); border: none; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; color: var(--muted);"><i class="fa-solid fa-xmark"></i></button>
          </div>

          <div style="font-size: 0.92rem; color: var(--text-muted); line-height: 1.6; margin-bottom: 1.25rem;">
            <p style="margin-bottom: 0.75rem;"><strong>Ye kaise kaam karta hai?</strong></p>
            <p>ShopScout har ghante <strong style="color: var(--text);">Amazon India</strong> ke live prices fetch karta hai. Jab aap koi product open karte hain, hum live pricing, lightning deals aur Prime delivery timeline verify karke aapko sabse sasti deal automatically dikhate hain!</p>
            <div style="background: var(--surface-subtle); padding: 1rem; border-radius: var(--radius-md); margin-top: 1rem; border-left: 3px solid #2563eb;">
              <div style="font-weight: 700; font-size: 0.85rem; margin-bottom: 0.25rem; color: var(--text);"><i class="fa-solid fa-bolt" style="color: #2563eb;"></i> Instant Savings</div>
              <div style="font-size: 0.82rem; color: var(--muted);">Shoppers ne average 18% se 35% tak ki bachat ki hai best verified deals choose karke!</div>
            </div>
          </div>

          <div style="display: flex; gap: 0.75rem; justify-content: flex-end;">
            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('trust-feature-modal').classList.remove('active')">Close</button>
            <a href="${basePath}deals.html" class="btn btn-primary btn-sm" style="display: flex; align-items: center; gap: 0.5rem;"><i class="fa-solid fa-bolt"></i> View Top Deals</a>
          </div>
        </div>
      `;
    } else if (type === 'retailers') {
      content = `
        <div class="modal-card" style="max-width: 520px; text-align: left; padding: 2rem;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 1.25rem;">
            <div style="display: flex; align-items: center; gap: 0.75rem;">
              <div style="width: 44px; height: 44px; border-radius: 12px; background: rgba(16,185,129,0.12); color: #10b981; display: flex; align-items: center; justify-content: center; font-size: 1.35rem;">
                <i class="fa-solid fa-shield-halved"></i>
              </div>
              <div>
                <h3 style="margin: 0; font-size: 1.2rem; font-weight: 800;">100% Genuine Retailers</h3>
                <span style="font-size: 0.8rem; color: var(--muted);">Verified &amp; Safe Checkout</span>
              </div>
            </div>
            <button type="button" class="btn-icon" onclick="document.getElementById('trust-feature-modal').classList.remove('active')" style="background: var(--surface-subtle); border: none; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; color: var(--muted);"><i class="fa-solid fa-xmark"></i></button>
          </div>

          <div style="font-size: 0.92rem; color: var(--text-muted); line-height: 1.6; margin-bottom: 1.25rem;">
            <p style="margin-bottom: 0.75rem;"><strong>Aapki Security Hamari Priority Hai:</strong></p>
            <ul style="padding-left: 1.2rem; margin: 0 0 1rem 0; font-size: 0.88rem; display: flex; flex-direction: column; gap: 0.5rem;">
              <li><strong style="color: var(--text);">Direct Store Checkout:</strong> Hum aapse payment nahi lete; payment direct Amazon India par official safe gateway se hoti hai.</li>
              <li><strong style="color: var(--text);">100% Original Brands:</strong> Apple, Samsung, Sony jaise brands ke brand warranty aur GST invoice ke sath items milte hain.</li>
              <li><strong style="color: var(--text);">Official Return Policy:</strong> 7 se 10 dino ki replacement &amp; refund policy applicable rehti hai.</li>
            </ul>
          </div>

          <div style="display: flex; gap: 0.75rem; justify-content: flex-end;">
            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('trust-feature-modal').classList.remove('active')">Got It</button>
            <a href="${basePath}affiliate-disclosure.html" class="btn btn-primary btn-sm"><i class="fa-solid fa-file-shield"></i> Read Safety Policy</a>
          </div>
        </div>
      `;
    } else if (type === 'alerts') {
      content = `
        <div class="modal-card" style="max-width: 500px; text-align: left; padding: 2rem;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 1.25rem;">
            <div style="display: flex; align-items: center; gap: 0.75rem;">
              <div style="width: 44px; height: 44px; border-radius: 12px; background: rgba(245,158,11,0.15); color: #f59e0b; display: flex; align-items: center; justify-content: center; font-size: 1.35rem;">
                <i class="fa-solid fa-bell"></i>
              </div>
              <div>
                <h3 style="margin: 0; font-size: 1.2rem; font-weight: 800;">Price Drop Alert</h3>
                <span style="font-size: 0.8rem; color: var(--muted);">Kabhi bhi mehenga mat kharido</span>
              </div>
            </div>
            <button type="button" class="btn-icon" onclick="document.getElementById('trust-feature-modal').classList.remove('active')" style="background: var(--surface-subtle); border: none; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; color: var(--muted);"><i class="fa-solid fa-xmark"></i></button>
          </div>

          <form id="global-price-alert-form" onsubmit="event.preventDefault(); ShopScout.handleGlobalPriceAlert(event);">
            <div style="margin-bottom: 1rem;">
              <label style="display: block; font-size: 0.85rem; font-weight: 700; margin-bottom: 0.4rem; color: var(--text);">Product Name / Category</label>
              <input type="text" id="alert-product-input" class="form-control" placeholder="e.g. iPhone 15, Sony Headphones, boAt Watch" required style="width: 100%; padding: 0.65rem 0.9rem; border-radius: var(--radius-md); border: 1px solid var(--border); background: var(--surface); color: var(--text);" />
            </div>

            <div style="margin-bottom: 1rem;">
              <label style="display: block; font-size: 0.85rem; font-weight: 700; margin-bottom: 0.4rem; color: var(--text);">Email or WhatsApp Number</label>
              <input type="text" id="alert-contact-input" class="form-control" placeholder="e.g. name@example.com ya 9876543210" required style="width: 100%; padding: 0.65rem 0.9rem; border-radius: var(--radius-md); border: 1px solid var(--border); background: var(--surface); color: var(--text);" />
            </div>

            <div style="margin-bottom: 1.25rem;">
              <label style="display: block; font-size: 0.85rem; font-weight: 700; margin-bottom: 0.4rem; color: var(--text);">Target Discount</label>
              <select id="alert-discount-select" class="form-control" style="width: 100%; padding: 0.65rem 0.9rem; border-radius: var(--radius-md); border: 1px solid var(--border); background: var(--surface); color: var(--text);">
                <option value="10">Jab price 10% kam ho</option>
                <option value="20" selected>Jab price 20% kam ho (Recommended)</option>
                <option value="30">Jab price 30% kam ho</option>
                <option value="50">Bumper Loot Deal (50%+ Off)</option>
              </select>
            </div>

            <div style="display: flex; gap: 0.75rem; justify-content: flex-end;">
              <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('trust-feature-modal').classList.remove('active')">Cancel</button>
              <button type="submit" class="btn btn-primary btn-sm" style="display: flex; align-items: center; gap: 0.5rem;"><i class="fa-solid fa-bell"></i> Set Price Alert</button>
            </div>
          </form>
        </div>
      `;
    } else if (type === 'markup') {
      content = `
        <div class="modal-card" style="max-width: 520px; text-align: left; padding: 2rem;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 1.25rem;">
            <div style="display: flex; align-items: center; gap: 0.75rem;">
              <div style="width: 44px; height: 44px; border-radius: 12px; background: rgba(139,92,246,0.15); color: #8b5cf6; display: flex; align-items: center; justify-content: center; font-size: 1.35rem;">
                <i class="fa-solid fa-hand-holding-dollar"></i>
              </div>
              <div>
                <h3 style="margin: 0; font-size: 1.2rem; font-weight: 800;">Zero Extra Markup</h3>
                <span style="font-size: 0.8rem; color: var(--muted);">100% Free For All Shoppers</span>
              </div>
            </div>
            <button type="button" class="btn-icon" onclick="document.getElementById('trust-feature-modal').classList.remove('active')" style="background: var(--surface-subtle); border: none; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; color: var(--muted);"><i class="fa-solid fa-xmark"></i></button>
          </div>

          <div style="font-size: 0.92rem; color: var(--text-muted); line-height: 1.6; margin-bottom: 1.25rem;">
            <p style="margin-top: 0.5rem;">Jab aap hamare link se Amazon par jaakar khareedte hain, toh retailer hume chhota sa marketing referral deta hai. <strong style="color: var(--text);">Aapke liye price bilkul wahi rehta hai, ya offers ki wajah se aur bhi kam ho jata hai!</strong></p>
          </div>

          <div style="display: flex; gap: 0.75rem; justify-content: flex-end;">
            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('trust-feature-modal').classList.remove('active')">Got It</button>
            <a href="${basePath}about.html" class="btn btn-primary btn-sm"><i class="fa-solid fa-circle-info"></i> About Us</a>
          </div>
        </div>
      `;
    }

    modal.innerHTML = content;
    modal.classList.add('active');

    // Close on background overlay click
    modal.onclick = (e) => {
      if (e.target === modal) modal.classList.remove('active');
    };
  },

  handleGlobalPriceAlert(e) {
    const product = document.getElementById('alert-product-input').value;
    const contact = document.getElementById('alert-contact-input').value;
    const discount = document.getElementById('alert-discount-select').value;
    
    // Save to alerts storage
    const alerts = this.getAlerts();
    const alertId = 'alert_' + Date.now();
    alerts[alertId] = {
      product,
      contact,
      discount: discount + '%',
      createdAt: new Date().toISOString()
    };
    localStorage.setItem(this.KEYS.ALERTS, JSON.stringify(alerts));

    const modal = document.getElementById('trust-feature-modal');
    if (modal) modal.classList.remove('active');

    this.toast(`🔔 Price Drop Alert set for "${product}"! Hum aapko notify karenge.`, 'success');
  },

  // --------------------------------------------------------------------------
  // INTELLIGENT FUZZY SEARCH & TYPO TOLERANCE ENGINE
  // --------------------------------------------------------------------------
  SEARCH_SYNONYMS: {
    // Computing, Peripherals & Gaming
    'mose': 'mouse', 'mous': 'mouse', 'muse': 'mouse', 'mowse': 'mouse', 'maus': 'mouse', 'mosue': 'mouse',
    'laptp': 'laptop', 'lapotp': 'laptop', 'lapto': 'laptop', 'leptop': 'laptop', 'labtop': 'laptop', 'leppy': 'laptop',
    'keybord': 'keyboard', 'kybord': 'keyboard', 'keybrd': 'keyboard', 'kybrd': 'keyboard',
    'moniter': 'monitor', 'monitr': 'monitor', 'scrn': 'screen',
    'gamming': 'gaming', 'gamin': 'gaming', 'gaiming': 'gaming', 'gamng': 'gaming',

    // Audio & Speakers
    'spekar': 'speaker', 'speeker': 'speaker', 'speker': 'speaker', 'spikr': 'speaker', 'spker': 'speaker', 'spkr': 'speaker', 'spikers': 'speaker',
    'headfone': 'headphone', 'hedphone': 'headphone', 'hedfone': 'headphone', 'headfones': 'headphone', 'hedphones': 'headphone',
    'earfone': 'earphone', 'erphone': 'earphone', 'earfones': 'earphone',
    'airpod': 'earbuds', 'airpods': 'earbuds', 'earbud': 'earbuds', 'earbuds': 'earbuds', 'earbad': 'earbuds', 'earbads': 'earbuds', 'tws': 'earbuds',
    'saund': 'sound', 'sond': 'sound', 'bas': 'bass', 'bazz': 'bass',
    'audeo': 'audio', 'audiyo': 'audio', 'ado': 'audio',

    // Connectivity & Power
    'wireles': 'wireless', 'wirless': 'wireless', 'wirles': 'wireless', 'wirelss': 'wireless', 'wless': 'wireless',
    'blutooth': 'bluetooth', 'blututh': 'bluetooth', 'bluetoth': 'bluetooth', 'bt': 'bluetooth', 'blutoot': 'bluetooth',
    'chager': 'charger', 'chargr': 'charger', 'cargr': 'charger', 'adpter': 'adapter',
    'cabal': 'cable', 'cabl': 'cable', 'kabal': 'cable',
    'powrbank': 'powerbank', 'powerbanck': 'powerbank', 'powrbnk': 'powerbank',

    // Wearables, Mobile & General
    'phone': 'mobile', 'phones': 'mobile', 'mobile': 'mobile', 'mobiles': 'mobile',
    'fon': 'mobile', 'fone': 'mobile', 'fones': 'mobile', 'phn': 'mobile',
    'moble': 'mobile', 'mobil': 'mobile', 'cellphone': 'mobile', 'cell': 'mobile',
    'smartfone': 'mobile', 'smartphone': 'mobile', 'smartphones': 'mobile',
    'handset': 'mobile',
    'wach': 'watch', 'wtch': 'watch', 'smartwach': 'smartwatch', 'wacth': 'watch',
    'spashproof': 'splashproof', 'waterprof': 'waterproof', 'watrproof': 'waterproof',
    'camra': 'camera', 'cam': 'camera',

    // Popular Brands & Mobile ecosystem
    'lenvo': 'lenovo', 'lenov': 'lenovo', 'linovo': 'lenovo',
    'frontch': 'frontech', 'frontec': 'frontech', 'frontek': 'frontech',
    'sounc': 'sounce', 'sounse': 'sounce', 'sounze': 'sounce', 'souncee': 'sounce',
    'snoy': 'sony', 'soni': 'sony',
    'aple': 'apple', 'appl': 'apple', 'aplle': 'apple',
    'samsng': 'samsung', 'samung': 'samsung', 'samsumg': 'samsung', 'smasung': 'samsung',
    'galaxy': 'samsung',
    'logitek': 'logitech', 'logitec': 'logitech', 'logi': 'logitech',
    'bot': 'boat', 'boatt': 'boat',
    'zebro': 'zebronics', 'zebronik': 'zebronics', 'zebronic': 'zebronics',
    'oneplus': 'oneplus', '1plus': 'oneplus', 'nord': 'oneplus',
    'relme': 'realme', 'relami': 'realme',
    'redmi': 'xiaomi', 'mi': 'xiaomi',
    'iqo': 'iqoo', 'iqoo': 'iqoo',
    'opo': 'oppo', 'oppo': 'oppo',
    'jbll': 'jbl', 'jb': 'jbl',

    // Footwear & Fashion (Hindi + English)
    'chapal': 'slipper', 'chappal': 'slipper', 'chappals': 'slipper', 'chapals': 'slipper',
    'slippers': 'slipper', 'slipers': 'slipper', 'sliper': 'slipper',
    'slide': 'slipper', 'slides': 'slipper',
    'flipflop': 'slipper', 'flipflops': 'slipper',
    'sandal': 'sandal', 'sandals': 'sandal', 'sendal': 'sandal', 'sendals': 'sandal',
    'juta': 'shoe', 'jute': 'shoe', 'joota': 'shoe', 'jootey': 'shoe', 'shoes': 'shoe', 'shoe': 'shoe'
  },

  // Damerau-Levenshtein Edit Distance (insertions, deletions, substitutions, adjacent transpositions)
  editDistance(s1, s2) {
    if (s1 === s2) return 0;
    const l1 = s1.length;
    const l2 = s2.length;
    if (l1 === 0) return l2;
    if (l2 === 0) return l1;
    if (Math.abs(l1 - l2) > 3) return 99; // Early exit on huge length differences

    const d = [];
    for (let i = 0; i <= l1; i++) {
      d[i] = [i];
    }
    for (let j = 0; j <= l2; j++) {
      d[0][j] = j;
    }

    for (let i = 1; i <= l1; i++) {
      for (let j = 1; j <= l2; j++) {
        const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
        d[i][j] = Math.min(
          d[i - 1][j] + 1,       // deletion
          d[i][j - 1] + 1,       // insertion
          d[i - 1][j - 1] + cost // substitution
        );
        // Transposition check (e.g. "teh" -> "the", "la-tp-op" -> "la-pt-op")
        if (i > 1 && j > 1 && s1[i - 1] === s2[j - 2] && s1[i - 2] === s2[j - 1]) {
          d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
      }
    }
    return d[l1][l2];
  },

  // Tokenize text into lowercase alphanumeric words
  tokenize(str) {
    if (!str || typeof str !== 'string') return [];
    return str
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(t => t.length > 0);
  },

  // Match a query token against a target word in product fields
  // Match a query token against a target word in product fields
  matchTokenAgainstWord(token, word) {
    if (!token || !word) return 0;
    if (token === word) return 100; // Exact match

    // Direct mobile/phone ecosystem equivalence
    const phoneSyns = new Set(['phone', 'phones', 'mobile', 'mobiles', 'smartphone', 'smartphones']);
    if (phoneSyns.has(token) && phoneSyns.has(word)) {
      return 95;
    }

    // Direct footwear ecosystem equivalence (Hindi & English: chapal, chappal, slipper, slippers, flip-flops, slides, sandals)
    const footwearSyns = new Set([
      'chapal', 'chapals', 'chappal', 'chappals', 'chappale', 'chappalo',
      'slipper', 'slippers', 'slipers', 'sliper',
      'slide', 'slides',
      'flipflop', 'flipflops',
      'sandal', 'sandals', 'sendal', 'sendals'
    ]);
    if (footwearSyns.has(token) && footwearSyns.has(word)) {
      return 95;
    }

    // Check synonym dictionary
    const syn = this.SEARCH_SYNONYMS[token];
    if (syn && syn === word) return 95;
    const wordSyn = this.SEARCH_SYNONYMS[word];
    if (wordSyn && wordSyn === token) return 95;

    // False positive guard: 'phone' must never match earphones, headphones, microphones
    if ((token === 'phone' || token === 'phones') && (word.includes('earphone') || word.includes('headphone') || word.includes('microphone'))) {
      return 0;
    }

    // Prefix match (e.g., "appl" -> "apple", "sams" -> "samsung", "len" -> "lenovo")
    if (token.length >= 2 && word.startsWith(token)) return 85;

    // Substring match (minimum 4 characters to prevent random 3-letter collisions)
    if (token.length >= 4 && word.includes(token)) return 70;

    // Length-adaptive Typo / Levenshtein distance (only when length difference <= 1)
    const tLen = token.length;
    const wLen = word.length;
    if (Math.abs(tLen - wLen) <= 1 && tLen >= 3) {
      const dist = this.editDistance(token, word);
      if (dist === 1) return 65;
    } else if (Math.abs(tLen - wLen) <= 2 && tLen >= 6) {
      const dist = this.editDistance(token, word);
      if (dist <= 2) return 45;
    }

    return 0;
  },

  // Score a product against query tokens with Brand & Category awareness
  scoreProduct(product, queryTokens, rawQuery, matchedBrand, isPureBrandQuery) {
    if (!product || !queryTokens || queryTokens.length === 0) return 0;

    const brand = (product.brand || '').toLowerCase().trim();
    const name = (product.name || '').toLowerCase().trim();
    const category = (product.category || '').toLowerCase().trim();
    const description = (product.description || '').toLowerCase();
    const features = Array.isArray(product.features) ? product.features.join(' ').toLowerCase() : '';
    const specs = product.specifications ? Object.values(product.specifications).join(' ').toLowerCase() : '';

    const cleanRaw = rawQuery.toLowerCase().trim();

    // If search is just a brand name (like Apple, Samsung, Sony)
    if (isPureBrandQuery && matchedBrand) {
      const brandMatch = brand === matchedBrand || (brand.length >= 4 && (brand.includes(matchedBrand) || matchedBrand.includes(brand)));
      if (!brandMatch) {
        return 0; // Strictly exclude other brands even if mentioned in title or compatibility notes!
      }
      let score = 600;
      if (name.includes(cleanRaw)) score += 150;
      return score;
    }

    const brandWords = this.tokenize(brand);
    const nameWords = this.tokenize(name);
    const catWords = this.tokenize(category);
    const otherWords = this.tokenize(`${description} ${features} ${specs}`);

    let totalScore = 0;
    let matchedTokensCount = 0;

    // Search query with brand and keyword (e.g. Samsung phone)
    if (matchedBrand) {
      const isProductBrand = brand === matchedBrand || (brand.length >= 4 && (brand.includes(matchedBrand) || matchedBrand.includes(brand)));
      if (!isProductBrand) {
        return 0; // Strictly exclude other brands (e.g. Realme phone with Sony sensor is NOT a Sony phone!)
      }
      totalScore += 350;
    }

    // Full query substring match in title or brand
    if (cleanRaw.length >= 3) {
      if (name.includes(cleanRaw)) totalScore += 240;
      else if (brand.includes(cleanRaw)) totalScore += 200;
      else if (category.includes(cleanRaw)) totalScore += 120;
    }

    // Phone / Smartphone Query Intent
    const isPhoneQuery = queryTokens.some(t => ['phone', 'phones', 'mobile', 'mobiles', 'smartphone', 'smartphones'].includes(t));
    if (isPhoneQuery) {
      const isCaseOrCover = name.includes('case') || name.includes('cover') || name.includes('protector') || name.includes('earphone') || name.includes('cable');
      if (isCaseOrCover) {
        totalScore -= 200; // Demote accessories when user is looking for a phone
      } else {
        const isHandset = ['galaxy', 'iphone', 'oppo', 'redmi', 'oneplus', 'iqoo', 'nothing phone', 'realme'].some(b => name.includes(b));
        if (isHandset) totalScore += 260;
      }
    }

    // Match each token
    queryTokens.forEach(token => {
      let bestTokenScore = 0;

      // Check Brand (Weight 3.0)
      for (const bw of brandWords) {
        const s = this.matchTokenAgainstWord(token, bw) * 3.0;
        if (s > bestTokenScore) bestTokenScore = s;
      }

      // Check Name / Title (Weight 2.5)
      for (const nw of nameWords) {
        const s = this.matchTokenAgainstWord(token, nw) * 2.5;
        if (s > bestTokenScore) bestTokenScore = s;
      }

      // Check Category (Weight 2.0)
      for (const cw of catWords) {
        const s = this.matchTokenAgainstWord(token, cw) * 2.0;
        if (s > bestTokenScore) bestTokenScore = s;
      }

      // Check Description & Features (Weight 1.0)
      if (bestTokenScore < 60) {
        for (const ow of otherWords) {
          const s = this.matchTokenAgainstWord(token, ow) * 1.0;
          if (s > bestTokenScore) bestTokenScore = s;
        }
      }

      if (bestTokenScore >= 40) {
        matchedTokensCount++;
        totalScore += bestTokenScore;
      }
    });

    const numTokens = queryTokens.length;
    if (numTokens === 1) {
      return matchedTokensCount === 1 ? totalScore : 0;
    }

    // Multi-word queries:
    if (numTokens === 2) {
      if (matchedTokensCount < 2) return 0; // Both tokens must match (e.g. "realme" AND "phone")
      totalScore += 180;
    } else {
      const minRequired = Math.ceil(numTokens * 0.7);
      if (matchedTokensCount < minRequired) return 0;
      if (matchedTokensCount === numTokens) totalScore += 180;
      else totalScore += 40 * matchedTokensCount;
    }

    return totalScore;
  },

  // Main intelligent search entry point: returns products sorted by relevance with deduplication
  fuzzySearch(products, query) {
    if (!products || !Array.isArray(products)) return [];
    if (!query || typeof query !== 'string' || !query.trim()) return products;

    const rawQuery = query.trim();
    const rawLower = rawQuery.toLowerCase();
    const allTokens = this.tokenize(rawQuery);
    if (allTokens.length === 0) return products;

    // Filter common English stop-words only if there are other tokens
    const stopWords = new Set(['in', 'on', 'at', 'with', 'for', 'of', 'and', 'the', 'a', 'an', 'is', 'to']);
    let tokens = allTokens.filter(t => !stopWords.has(t));
    if (tokens.length === 0) tokens = allTokens;

    // Identify known catalog brands + popular tech/mobile brands
    const KNOWN_BRANDS = ['realme', 'apple', 'samsung', 'nothing', 'oneplus', 'iqoo', 'oppo', 'redmi', 'xiaomi', 'sony', 'boat', 'jbl', 'lg', 'motorola', 'vivo', 'google', 'pixel', 'lenovo', 'hp', 'dell', 'asus', 'noise', 'titan', 'casio', 'desidiya', 'tied ribbons'];
    const catalogBrands = [...new Set([...products.map(p => (p.brand || '').toLowerCase().trim()), ...KNOWN_BRANDS])].filter(Boolean);
    const matchedBrand = catalogBrands.find(b => b === rawLower || (b.length >= 3 && (rawLower === b || tokens.includes(b) || b.split(/\s+/).some(bw => tokens.includes(bw)))));
    const isPureBrandQuery = matchedBrand && (rawLower === matchedBrand || (tokens.length === 1 && (tokens[0] === matchedBrand || matchedBrand.includes(tokens[0]))));

    const scoredList = [];
    for (const p of products) {
      const score = this.scoreProduct(p, tokens, rawQuery, matchedBrand, isPureBrandQuery);
      if (score > 0) {
        scoredList.push({ product: p, score });
      }
    }

    // Sort descending by relevance score
    scoredList.sort((a, b) => b.score - a.score);

    // Deduplicate products by normalized name
    const seenNames = new Set();
    const uniqueProducts = [];
    for (const item of scoredList) {
      const normKey = (item.product.name || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 42);
      if (!seenNames.has(normKey)) {
        seenNames.add(normKey);
        uniqueProducts.push(item.product);
      }
    }

    return uniqueProducts;
  },

  // Global Bootstrapper
  init() {
    try {
      const v = localStorage.getItem('shopscout_v_clean');
      if (v !== '3.1') {
        localStorage.removeItem(this.KEYS.CUSTOM_PRODUCTS);
        localStorage.removeItem(this.KEYS.COMPARE);
        localStorage.removeItem(this.KEYS.DELETED_PRODUCTS);
        localStorage.setItem('shopscout_v_clean', '3.1');
      }
    } catch (e) {}

    try {
      sessionStorage.removeItem('shopscout_cached_catalog');
    } catch (e) {}

    this.initTheme();
    this.updateBadges();
    this.renderCompareDrawer();
    this.loadServerAffiliateConfig();

    // Initialize Smart Deals Community FAB (single, non-intrusive, auto-hiding on scroll)
    try {
      if (typeof DealsCommunityFAB !== 'undefined') {
        DealsCommunityFAB.init();
      }
    } catch (e) {
      console.warn('Community FAB init error:', e);
    }

    // Native browser handles scroll position naturally without forcing jumping
  }
};

// Floating WhatsApp & Deals button
var DealsCommunityFAB = {
  container: null,
  wrapper: null,
  popover: null,
  trigger: null,
  lastScrollY: 0,

  init() {
    this.container = document.querySelector('.floating-deals-community');
    if (!this.container) return;

    const isDismissed = sessionStorage.getItem('shopscout_community_fab_dismissed') === 'true';

    this.render();
    this.bindEvents();
    this.initScrollBehavior();

    if (isDismissed) {
      this.minimizeToEdge();
    }
  },

  render() {
    const isPagesSubdir = typeof window !== 'undefined' && window.location.pathname.includes('/pages/');
    const dealsUrl = isPagesSubdir ? 'deals.html' : 'pages/deals.html';

    // Strip index.html from website URL so a clean site link is shared
    let cleanWebsiteUrl = 'https://shopscout.in';
    if (typeof window !== 'undefined' && window.location.origin) {
      const origin = window.location.origin;
      const cleanPath = window.location.pathname.replace(/\/index\.html$/i, '').replace(/\/+$/, '');
      cleanWebsiteUrl = origin + (cleanPath ? cleanPath : '');
    }

    // WhatsApp Community invite link (supports custom community URL from localStorage/admin)
    const waCommunityUrl = (typeof window !== 'undefined' && localStorage.getItem('shopscout_wa_community')) || 'https://chat.whatsapp.com/invite';

    this.container.innerHTML = `
      <div class="community-fab-wrapper" id="community-fab-wrapper">
        <!-- Expandable Popover Card -->
        <div class="community-fab-popover" id="community-fab-popover" role="dialog" aria-hidden="true">
          <div class="community-popover-header">
            <div class="popover-title-row">
              <span class="live-pulse-dot"></span>
              <strong>Live Deals &amp; Price Drops</strong>
            </div>
            <button class="popover-close-btn" id="community-popover-close" title="Close" aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <p class="community-popover-desc">Verified Amazon India discounts updated in real-time:</p>
          <div class="community-popover-channels">
            <a href="${dealsUrl}" class="channel-card loot-card">
              <div class="channel-badge loot"><i class="fa-solid fa-fire"></i></div>
              <div class="channel-text">
                <span class="channel-title">Today's 70%+ Amazon Deals</span>
                <span class="channel-sub">⚡ Live verified price drops &amp; offers</span>
              </div>
              <i class="fa-solid fa-arrow-right channel-arrow" style="color: #FF9900;"></i>
            </a>
            <a href="${waCommunityUrl}" target="_blank" rel="noopener noreferrer" class="channel-card wa-card" id="wa-community-link" title="Join WhatsApp Community">
              <div class="channel-badge wa"><i class="fa-brands fa-whatsapp"></i></div>
              <div class="channel-text">
                <span class="channel-title">Join WhatsApp Community</span>
                <span class="channel-sub">⚡ Daily verified 70%+ Amazon loot drops</span>
              </div>
              <i class="fa-solid fa-arrow-up-right-from-square channel-arrow" style="color: #25D366;"></i>
            </a>
          </div>
          <div class="community-popover-footer">
            <button class="btn-hide-fab" id="community-hide-fab-btn" title="Hide this floating button">
              <i class="fa-regular fa-eye-slash"></i> Don't show floating button
            </button>
          </div>
        </div>

        <!-- Single Smart Trigger Button -->
        <button class="community-fab-trigger" id="community-fab-trigger" aria-label="Open Deals Community" title="Explore Live Amazon Loot Deals">
          <span class="fab-icons">
            <i class="fa-solid fa-fire icon-loot" style="color: #FF9900;"></i>
            <i class="fa-brands fa-whatsapp icon-wa"></i>
          </span>
          <span class="fab-text">Live Deals</span>
          <span class="fab-badge">70% OFF</span>
        </button>

        <!-- Discreet Minimized Edge Tab (when dismissed) -->
        <button class="community-edge-tab" id="community-edge-tab" title="Open Deals Alerts" style="display: none;">
          <i class="fa-solid fa-bolt" style="font-size: 0.85rem; color: #FF9900;"></i>
          <span class="edge-dot"></span>
        </button>
      </div>
    `;

    this.wrapper = document.getElementById('community-fab-wrapper');
    this.popover = document.getElementById('community-fab-popover');
    this.trigger = document.getElementById('community-fab-trigger');
  },

  bindEvents() {
    if (!this.trigger || !this.popover) return;

    // Toggle popover
    this.trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePopover();
    });

    // Close button
    const closeBtn = document.getElementById('community-popover-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.closePopover();
      });
    }

    // Hide FAB button
    const hideBtn = document.getElementById('community-hide-fab-btn');
    if (hideBtn) {
      hideBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.closePopover();
        this.minimizeToEdge();
        sessionStorage.setItem('shopscout_community_fab_dismissed', 'true');
        if (typeof ShopScout !== 'undefined' && ShopScout.toast) {
          ShopScout.toast('Community button minimized to edge', 'info');
        }
      });
    }

    // Edge Tab restore
    const edgeTab = document.getElementById('community-edge-tab');
    if (edgeTab) {
      edgeTab.addEventListener('click', (e) => {
        e.stopPropagation();
        this.restoreFromEdge();
        sessionStorage.removeItem('shopscout_community_fab_dismissed');
      });
    }

    // Close on click outside
    document.addEventListener('click', (e) => {
      if (this.popover && this.popover.classList.contains('active')) {
        if (!this.popover.contains(e.target) && !this.trigger.contains(e.target)) {
          this.closePopover();
        }
      }
    });
  },

  togglePopover() {
    if (!this.popover) return;
    const isActive = this.popover.classList.toggle('active');
    this.popover.setAttribute('aria-hidden', !isActive);
  },

  closePopover() {
    if (!this.popover) return;
    this.popover.classList.remove('active');
    this.popover.setAttribute('aria-hidden', 'true');
  },

  minimizeToEdge() {
    if (this.trigger) this.trigger.style.display = 'none';
    const edgeTab = document.getElementById('community-edge-tab');
    if (edgeTab) edgeTab.style.display = 'flex';
  },

  restoreFromEdge() {
    if (this.trigger) this.trigger.style.display = 'inline-flex';
    const edgeTab = document.getElementById('community-edge-tab');
    if (edgeTab) edgeTab.style.display = 'none';
  },

  initScrollBehavior() {
    this.lastScrollY = window.scrollY || window.pageYOffset;
    let ticking = false;

    window.addEventListener('scroll', () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const currentScrollY = window.scrollY || window.pageYOffset;

          // Don't auto-hide if popover is actively open
          if (this.popover && this.popover.classList.contains('active')) {
            this.lastScrollY = currentScrollY;
            ticking = false;
            return;
          }

          // If scrolling down significantly (> 25px), hide FAB so reading products is 100% clean
          if (currentScrollY > this.lastScrollY + 25 && currentScrollY > 150) {
            if (this.container && !this.container.classList.contains('scrolled-down')) {
              this.container.classList.add('scrolled-down');
            }
          } else if (currentScrollY < this.lastScrollY - 15 || currentScrollY < 80) {
            // Scrolling up or near top -> gently restore
            if (this.container && this.container.classList.contains('scrolled-down')) {
              this.container.classList.remove('scrolled-down');
            }
          }

          this.lastScrollY = currentScrollY;
          ticking = false;
        });
        ticking = true;
      }
    }, { passive: true });
  }
};

document.addEventListener('DOMContentLoaded', () => {
  if (typeof ShopScout !== 'undefined' && ShopScout.init) {
    ShopScout.init();
  }

  // Footer Back To Top Smooth Scroll
  const backToTopBtn = document.getElementById('footer-back-to-top');
  if (backToTopBtn) {
    backToTopBtn.addEventListener('click', (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
});
