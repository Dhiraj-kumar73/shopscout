// Product data service - loads products and creates product cards
const ProductService = {
  _cache: null,

  async getAllProducts() {
    const deletedIds = JSON.parse(localStorage.getItem(ShopScout?.KEYS?.DELETED_PRODUCTS || 'shopscout_deleted_products')) || [];
    const customKey = (typeof ShopScout !== 'undefined' && ShopScout?.KEYS?.CUSTOM_PRODUCTS) ? ShopScout.KEYS.CUSTOM_PRODUCTS : 'shopscout_custom_products';

    // 1. In-memory fast cache
    if (this._cache && this._cache.length > 0) {
      const custom = JSON.parse(localStorage.getItem(customKey)) || [];
      if (custom.length > 0) {
        const customMap = new Map(custom.map(p => [String(p.id).trim(), p]));
        this._cache = this._cache.map(p => customMap.has(String(p.id).trim()) ? customMap.get(String(p.id).trim()) : p);
        custom.forEach(cp => {
          if (!this._cache.some(bp => String(bp.id).trim() === String(cp.id).trim())) {
            this._cache.unshift(cp);
          }
        });
      }
      return this._cache.filter(p => !deletedIds.includes(String(p.id)));
    }

    // 2. Check sessionStorage to avoid re-fetching data on page change
    try {
      const sessionData = sessionStorage.getItem('shopscout_cached_catalog');
      if (sessionData) {
        const parsed = JSON.parse(sessionData);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this._cache = parsed;
          const custom = JSON.parse(localStorage.getItem(customKey)) || [];
          if (custom.length > 0) {
            const customMap = new Map(custom.map(p => [String(p.id).trim(), p]));
            this._cache = this._cache.map(p => customMap.has(String(p.id).trim()) ? customMap.get(String(p.id).trim()) : p);
            custom.forEach(cp => {
              if (!this._cache.some(bp => String(bp.id).trim() === String(cp.id).trim())) {
                this._cache.unshift(cp);
              }
            });
          }
          return this._cache.filter(p => !deletedIds.includes(String(p.id)));
        }
      }
    } catch (e) {}

    // 3. Determine correct paths to local data/products.json with multi-level fallbacks
    const isPagesSubdir = window.location.pathname.includes('/pages/') || window.location.pathname.includes('/pages');
    const isAdminSubdir = window.location.pathname.includes('/admin/') || window.location.pathname.includes('/admin');
    const relativeDataUrl = (isPagesSubdir || isAdminSubdir) ? '../data/products.json' : 'data/products.json';
    const absoluteDataUrl = '/data/products.json';

    let baseProducts = [];

    const tryFetch = async (url) => {
      try {
        const res = await fetch(url);
        if (res.ok) return await res.json();
      } catch (e) {}
      return null;
    };

    // Try absolute path first (standard on web hosts like Vercel and localhost), then relative
    let fileProducts = await tryFetch(absoluteDataUrl);
    if (!Array.isArray(fileProducts) || fileProducts.length === 0) {
      fileProducts = await tryFetch(relativeDataUrl);
    }
    if (!Array.isArray(fileProducts) || fileProducts.length === 0) {
      fileProducts = await tryFetch('data/products.json');
    }

    // Fallback: If local file fetch fails (e.g. file:// protocol or offline or fetch blocked), pull from FakeStoreAPI
    if (!Array.isArray(fileProducts) || fileProducts.length === 0) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4000);
        const fakeRes = await fetch('https://fakestoreapi.com/products?limit=12', { signal: controller.signal });
        clearTimeout(timeoutId);
        if (fakeRes.ok) {
          const fakeData = await fakeRes.json();
          if (Array.isArray(fakeData) && fakeData.length > 0) {
            fileProducts = fakeData.map((item, idx) => {
              const inrPrice = Math.round(Number(item.price || 20) * 85);
              const origPrice = Math.round(inrPrice * 1.35);
              const discount = Math.round(((origPrice - inrPrice) / origPrice) * 100);
              return {
                id: `prod-fake-${item.id}`,
                name: item.title,
                category: item.category ? (item.category.charAt(0).toUpperCase() + item.category.slice(1)) : 'Gadgets',
                brand: 'Amazon Featured',
                price: inrPrice,
                originalPrice: origPrice,
                discount: Math.max(15, discount),
                image: item.image || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500',
                rating: item.rating?.rate || 4.5,
                reviewsCount: item.rating?.count || 140,
                marketplace: 'Amazon',
                affiliateUrl: `https://www.amazon.in/s?k=${encodeURIComponent(item.title)}&tag=dhirajkuma05e-21`,
                amazonPrice: inrPrice,
                amazonUrl: `https://www.amazon.in/s?k=${encodeURIComponent(item.title)}&tag=dhirajkuma05e-21`,
                isDeal: idx % 2 === 0,
                isTrending: true,
                badge: idx % 2 === 0 ? 'Hot Deal' : 'Trending',
                status: 'Active'
              };
            });
          }
        }
      } catch (fakeErr) {
        console.warn('[ProductService] FakeStoreAPI fallback notice:', fakeErr.message);
      }
    }

    if (!Array.isArray(fileProducts)) fileProducts = [];

    const fileMap = new Map(fileProducts.map(p => [String(p.id).trim(), p]));
    baseProducts = fileProducts;

    // Check for any admin added / updated products in localStorage & merge
    const custom = JSON.parse(localStorage.getItem(customKey)) || [];
    if (custom.length > 0) {
      const customMap = new Map(custom.map(p => [String(p.id).trim(), p]));
      baseProducts = baseProducts.map(p => {
        const id = String(p.id).trim();
        if (customMap.has(id)) {
          const cp = customMap.get(id);
          if (fileMap.has(id) && fileMap.get(id).gallery && fileMap.get(id).gallery.length > 0) {
            return { ...cp, gallery: fileMap.get(id).gallery, image: fileMap.get(id).image || cp.image };
          }
          return cp;
        }
        return p;
      });
      custom.forEach(cp => {
        if (!baseProducts.some(bp => String(bp.id).trim() === String(cp.id).trim())) {
          baseProducts.unshift(cp);
        }
      });
    }

    baseProducts = baseProducts.filter(p => !deletedIds.includes(String(p.id))).map(p => this._sanitize(p));
    this._cache = baseProducts;

    // Cache to sessionStorage for subsequent page loads
    try {
      sessionStorage.setItem('shopscout_cached_catalog', JSON.stringify(baseProducts));
    } catch (e) {}

    // 4. Background Non-Blocking Firestore Sync (Does NOT block page rendering!)
    if (typeof ShopScoutFirebase !== 'undefined' && ShopScoutFirebase.isReady()) {
      setTimeout(async () => {
        try {
          const cloudProducts = await ShopScoutFirebase.getAllProducts();
          if (Array.isArray(cloudProducts) && cloudProducts.length > 0) {
            const currentIds = new Set(this._cache.map(p => String(p.id).trim()));
            let hasNew = false;
            cloudProducts.forEach(cp => {
              const id = String(cp.id).trim();
              if (!currentIds.has(id)) {
                this._cache.unshift(this._sanitize(cp));
                hasNew = true;
              }
            });
            if (hasNew) {
              try {
                sessionStorage.setItem('shopscout_cached_catalog', JSON.stringify(this._cache));
              } catch (e) {}
              // Dispatch event to inform any active view to refresh seamlessly
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('shopscout:catalog-updated', { detail: { products: this._cache } }));
              }
            }
          }
        } catch (err) {}
      }, 500);
    }

    return baseProducts;
  },

  _sanitize(p) {
    if (!p) return p;
    // Enforce pure Amazon marketplace and affiliate URLs
    if (!p.marketplace || !p.marketplace.toLowerCase().includes('amazon')) {
      p.marketplace = 'Amazon';
    }
    const affTag = (typeof ShopScout !== 'undefined' && ShopScout.getAffiliateConfig) 
      ? (ShopScout.getAffiliateConfig().amazonTag || 'dhirajkuma05e-21') 
      : 'dhirajkuma05e-21';

    const isAmzLink = (url) => url && (url.includes('amazon') || url.includes('amzn'));

    if (!isAmzLink(p.amazonUrl)) {
      p.amazonUrl = `https://www.amazon.in/s?k=${encodeURIComponent(p.name || 'product')}&tag=${affTag}`;
    }
    if (!isAmzLink(p.affiliateUrl)) {
      p.affiliateUrl = p.amazonUrl;
    }
    if (Array.isArray(p.marketplacePrices)) {
      p.marketplacePrices.forEach(m => {
        if (!m.store || !m.store.toLowerCase().includes('amazon')) {
          m.store = 'Amazon Prime';
        }
        if (!isAmzLink(m.url)) {
          m.url = p.amazonUrl;
        }
      });
    }
    return p;
  },

  findProductInList(products, id) {
    if (!products || products.length === 0) return null;
    if (!id) return this._sanitize(products[0]);

    const targetId = String(id).trim().toLowerCase();
    let prod = products.find(p => String(p.id).trim().toLowerCase() === targetId);

    // Partial or fuzzy fallback match
    if (!prod) {
      prod = products.find(p => {
        const pid = String(p.id).trim().toLowerCase();
        return pid.includes(targetId) || targetId.includes(pid);
      });
    }

    // Name slug fallback match
    if (!prod && targetId.length > 3) {
      prod = products.find(p => p.name && p.name.toLowerCase().includes(targetId));
    }

    return prod ? this._sanitize(prod) : null;
  },

  async getProductById(id) {
    if (!id) return null;
    const cleanId = String(id).trim();

    // 1. Check in-memory cache first if available
    if (this._cache && this._cache.length > 0) {
      const foundInCache = this.findProductInList(this._cache, cleanId);
      if (foundInCache) return foundInCache;
    }

    // 2. Check localStorage custom products
    try {
      const customKey = (typeof ShopScout !== 'undefined' && ShopScout?.KEYS?.CUSTOM_PRODUCTS) ? ShopScout.KEYS.CUSTOM_PRODUCTS : 'shopscout_custom_products';
      const custom = JSON.parse(localStorage.getItem(customKey)) || [];
      const foundInCustom = this.findProductInList(custom, cleanId);
      if (foundInCustom) return this._sanitize(foundInCustom);
    } catch (e) {}

    // 3. Load catalog products
    const products = await this.getAllProducts();
    let found = this.findProductInList(products, cleanId);
    if (found) return found;

    // 4. Fetch directly from Cloud Firestore
    if (typeof ShopScoutFirebase !== 'undefined') {
      try {
        const cloudProd = await ShopScoutFirebase.getProductById(cleanId);
        if (cloudProd) {
          found = this._sanitize(cloudProd);
          if (this._cache) this._cache.unshift(found);
          return found;
        }
      } catch (e) {}
    }

    // 5. Check local server API if running
    try {
      const apiRes = await fetch(`/api/products/${encodeURIComponent(cleanId)}`);
      if (apiRes.ok) {
        const serverProd = await apiRes.json();
        if (serverProd && serverProd.id) {
          found = this._sanitize(serverProd);
          if (this._cache) this._cache.unshift(found);
          return found;
        }
      }
    } catch (e) {}

    return null;
  },

  async getTrendingProducts(limit = 8) {
    const products = await this.getAllProducts();
    return products.filter(p => p.isTrending).slice(0, limit);
  },

  async getDeals(limit) {
    const products = await this.getAllProducts();
    const deals = products.filter(p => p.isDeal || p.discount >= 15);
    return limit ? deals.slice(0, limit) : deals;
  },

  async getByCategory(category) {
    const products = await this.getAllProducts();
    return products.filter(p => p.category && p.category.toLowerCase() === category.toLowerCase());
  }
};

/**
 * Helper to convert Amazon high-res images to ultra-fast mobile thumbnails
 */
function getOptimizedThumbnail(url, size = 480) {
  if (!url || typeof url !== 'string') return url;
  if (url.includes('media-amazon.com/images/I/') || url.includes('images-amazon.com/images/I/')) {
    if (/\._[A-Za-z0-9_,.-]+_\.jpg$/i.test(url)) {
      return url.replace(/\._[A-Za-z0-9_,.-]+_\.jpg$/i, `._AC_UL${size}_FMwebp_QL75_.jpg`);
    } else if (/\.jpg$/i.test(url)) {
      return url.replace(/\.jpg$/i, `._AC_UL${size}_FMwebp_QL75_.jpg`);
    }
  }
  return url;
}

/**
 * REUSABLE PRODUCT CARD GENERATOR
 * Used across Home, Products, Deals, Search, Categories, Wishlist
 */
function renderProductCard(product) {
  const isWishlisted = ShopScout.isInWishlist(product.id);
  const isInCompare = ShopScout.isInCompare(product.id);

  const isPagesSubdir = window.location.pathname.includes('/pages/');
  const isAdminSubdir = window.location.pathname.includes('/admin/');
  let detailsUrl = `pages/product-details.html?id=${encodeURIComponent(product.id)}`;
  if (isPagesSubdir) {
    detailsUrl = `product-details.html?id=${encodeURIComponent(product.id)}`;
  } else if (isAdminSubdir) {
    detailsUrl = `../pages/product-details.html?id=${encodeURIComponent(product.id)}`;
  }

  const storeLower = 'amazon';
  const storeIcon = 'fa-brands fa-amazon';

  const discountVal = product.discount || (product.originalPrice && product.originalPrice > product.price ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100) : 0);
  const discountBadge = discountVal > 0 ? `<span class="card-badge-discount"><i class="fa-solid fa-bolt"></i> ${discountVal}% OFF</span>` : '';
  const isNewlyAdded = Boolean(product.isUserCreated || (product.id && (String(product.id).startsWith('prod-179552') || String(product.id).startsWith('prod-179124'))));
  let hotBadge = '';
  if (isNewlyAdded) {
    hotBadge = `<span class="card-badge-hot" style="background: linear-gradient(135deg, #10B981, #059669); color: #fff; font-weight: 700; box-shadow: 0 2px 8px rgba(16,185,129,0.3);"><i class="fa-solid fa-sparkles"></i> New</span>`;
  } else if (product.badge) {
    hotBadge = `<span class="card-badge-hot">${product.badge}</span>`;
  }
  const savingsNum = product.originalPrice && product.originalPrice > product.price ? (product.originalPrice - product.price) : 0;
  const savingsBadge = savingsNum > 0 ? `<span class="product-savings-pill">Save ${ShopScout.formatPrice(savingsNum)}</span>` : (discountVal > 0 ? `<span class="product-savings-pill">${discountVal}% Off</span>` : '');

  // Generate 5 stars
  const ratingNum = Number(product.rating || 4.5);
  let starsHtml = '';
  for (let i = 1; i <= 5; i++) {
    if (i <= Math.floor(ratingNum)) {
      starsHtml += '<i class="fa-solid fa-star"></i>';
    } else if (i === Math.ceil(ratingNum) && ratingNum % 1 !== 0) {
      starsHtml += '<i class="fa-solid fa-star-half-stroke"></i>';
    } else {
      starsHtml += '<i class="fa-regular fa-star"></i>';
    }
  }

  // Clean and validate card image
  let cardImg = product.image;
  if (!cardImg || cardImg.includes('images-na.ssl-images-amazon.com') || cardImg.startsWith('data:')) {
    if (product.gallery && product.gallery.length > 0) {
      const gMatch = product.gallery.find(g => {
        const u = typeof g === 'string' ? g : g.url;
        return u && !u.includes('images-na.ssl-images-amazon.com') && !u.startsWith('data:');
      });
      if (gMatch) cardImg = typeof gMatch === 'string' ? gMatch : gMatch.url;
    }
  }
  if (!cardImg || cardImg.includes('images-na.ssl-images-amazon.com') || cardImg.startsWith('data:')) {
    cardImg = 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&auto=format&fit=crop&q=80';
  } else if (!cardImg.startsWith('http') && !cardImg.startsWith('data:')) {
    const cleanImg = cardImg.replace(/^(\.\.\/|\.\/|\/)/, '');
    cardImg = (isPagesSubdir || isAdminSubdir) ? ('../' + cleanImg) : cleanImg;
  }

  const cardImgRaw = cardImg;
  const optimizedImg = getOptimizedThumbnail(cardImg, 480);

  return `
    <article class="product-card" data-id="${product.id}" data-affiliate-url="${product.affiliateUrl || ''}">
      
      <!-- LAYER 1: Compact Visual Image & Floating Badges -->
      <div class="product-card-img-wrap">
        <a href="${detailsUrl}">
          <img src="${optimizedImg}" data-raw-src="${cardImgRaw}" alt="${product.name}" class="product-card-img" loading="lazy" decoding="async"
               onload="if(this.naturalWidth<=1){this.src='https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&auto=format&fit=crop&q=80';}"
               onerror="if(this.dataset.fallbackApplied!=='1'){this.dataset.fallbackApplied='1';this.src='${cardImgRaw}';}else{this.src='https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&auto=format&fit=crop&q=80';}">
        </a>
        <div class="product-card-badges">
          ${discountBadge}
          ${hotBadge}
        </div>
        <div class="product-card-actions">
          <button class="card-action-btn" onclick="ShopScout.quickAddToCart('${product.id}', event)" title="Add to Cart" aria-label="Add to Cart">
            <i class="fa-solid fa-cart-plus"></i>
          </button>
          <button class="card-action-btn ${isWishlisted ? 'active' : ''}" data-wishlist-id="${product.id}" onclick="ShopScout.toggleWishlist('${product.id}')" title="Save to Wishlist" aria-label="Save to Wishlist">
            <i class="${isWishlisted ? 'fa-solid' : 'fa-regular'} fa-heart"></i>
          </button>
          <button class="card-action-btn compare-btn ${isInCompare ? 'active' : ''}" data-compare-id="${product.id}" onclick="ShopScout.toggleCompare('${product.id}')" title="Compare Product" aria-label="Compare Product">
            <i class="fa-solid fa-scale-balanced"></i>
          </button>
        </div>
      </div>

      <!-- LAYER 2-5: Structured Compact Body -->
      <div class="product-card-body">
        
        <!-- Layer 2: Meta (Brand & Store Pill) -->
        <div class="product-meta-row">
          <span class="product-brand-tag"><i class="fa-solid fa-tag" style="font-size: 0.65rem; opacity: 0.7;"></i> ${product.brand || 'ShopScout'}</span>
          <span class="store-pill ${storeLower}">
            <i class="${storeIcon}"></i> ${product.marketplace || 'Amazon'}
          </span>
        </div>

        <!-- Layer 3: Title -->
        <h3 class="product-title">
          <a href="${detailsUrl}" title="${product.name}">${product.name}</a>
        </h3>

        <!-- Layer 4: Rating Strip -->
        <div class="product-rating-row">
          <span class="rating-badge-pill"><i class="fa-solid fa-star"></i> ${ratingNum}</span>
          <div class="star-rating-stars">${starsHtml}</div>
          <span class="star-rating-count">(${Number(product.reviewsCount || 100).toLocaleString('en-IN')})</span>
        </div>

        <!-- Layer 5: Price, Savings & Prime Delivery -->
        <div class="product-price-row">
          <span class="product-current-price">${ShopScout.formatPrice(product.price)}</span>
          ${product.originalPrice ? `<span class="product-original-price">${ShopScout.formatPrice(product.originalPrice)}</span>` : ''}
          ${savingsBadge}
          <span class="prime-mini-badge" title="Amazon Prime Delivery"><i class="fa-brands fa-amazon"></i> Prime</span>
        </div>

        <div class="product-card-delivery-text">
          <i class="fa-solid fa-truck-fast"></i> <span>FREE Delivery by Tomorrow</span>
        </div>

      </div>

      <!-- LAYER 6: Dual Action Footer (Cart + Amazon Buy) -->
      <div class="product-card-footer">
        <button class="btn-card-details btn-card-cart" title="Add to Cart" onclick="ShopScout.quickAddToCart('${product.id}', event)" aria-label="Add to Cart">
          <i class="fa-solid fa-cart-plus"></i> <span class="btn-cart-text">Cart</span>
        </button>
        <button class="btn-card-buy ${storeLower}" data-affiliate-url="${product.affiliateUrl || ''}" onclick="ShopScout.openBuyModal('${product.id}')" title="Buy on ${product.marketplace || 'Amazon'}">
          <i class="${storeIcon}"></i> <span class="buy-btn-full">Buy on ${product.marketplace || 'Amazon'}</span><span class="buy-btn-short">Amazon</span> <i class="fa-solid fa-arrow-up-right-from-square buy-icon-ext"></i>
        </button>
      </div>

    </article>
  `;
}

// Auto-clear memory cache when switching tabs or when products are modified elsewhere
if (typeof window !== 'undefined') {
  window.addEventListener('storage', () => { ProductService._cache = null; });
  window.addEventListener('focus', () => { ProductService._cache = null; });
}
