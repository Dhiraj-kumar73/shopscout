/**
 * SHOPSCOUT — ADVANCED FILTER, CATEGORY & SORT CONTROLLER
 * High-performance mobile-first catalog refinement system
 */

const FilterController = {
  allProducts: [],
  filteredProducts: [],
  categories: [
    { name: 'Mobiles', icon: 'fa-solid fa-mobile-screen', aliases: ['mobile', 'phone', 'smartphone'] },
    { name: 'Laptops', icon: 'fa-solid fa-laptop', aliases: ['laptop', 'pc', 'computer'] },
    { name: 'Audio', icon: 'fa-solid fa-headphones', aliases: ['audio', 'sound', 'ear', 'head'] },
    { name: 'Watches', icon: 'fa-solid fa-stopwatch', aliases: ['watch', 'wearable'] },
    { name: 'Gaming', icon: 'fa-solid fa-gamepad', aliases: ['game', 'gaming'] },
    { name: 'Home & Kitchen', icon: 'fa-solid fa-blender', aliases: ['home', 'kitchen'] },
    { name: 'Gadgets', icon: 'fa-solid fa-microchip', aliases: ['gadget'] },
    { name: 'Fashion', icon: 'fa-solid fa-shirt', aliases: ['fashion', 'shoe', 'shirt', 'pant'] }
  ],
  activeFilters: {
    query: '',
    category: [],
    brand: null,
    priceMin: 0,
    priceMax: 200000,
    rating: 0,
    discount: 0,
    dealsOnly: false,
    marketplace: ['Amazon']
  },
  currentSort: 'relevance',
  isCategoryDropdownOpen: false,
  pageSize: 24,
  displayedCount: 24,

  getInitialCount() {
    return Math.max(24, Math.ceil((this.allProducts.length || 100) * 0.70));
  },

  loadMore() {
    this.displayedCount += this.pageSize;
    this.renderResults();
  },

  init(products) {
    this.allProducts = [...products];
    this.filteredProducts = [...products];
    this.displayedCount = this.getInitialCount();

    // Ensure clicked product is in visible slice when returning via Back button
    try {
      const savedId = sessionStorage.getItem('shopscout_last_product_id');
      if (savedId) {
        const foundIdx = this.filteredProducts.findIndex(p => String(p.id) === String(savedId));
        if (foundIdx >= 0 && foundIdx >= this.displayedCount) {
          this.displayedCount = foundIdx + this.pageSize;
        }
      }
    } catch (e) {}

    // Read URL params (e.g. ?category=Mobiles or ?q=phone or ?brand=Apple)
    const urlParams = new URLSearchParams(window.location.search);

    if (urlParams.get('q')) {
      const q = urlParams.get('q').trim();
      this.activeFilters.query = q;
      const sidebarSearch = document.getElementById('sidebar-search-input');
      const clearBtn = document.getElementById('sidebar-search-clear');
      if (sidebarSearch) sidebarSearch.value = q;
      if (clearBtn) clearBtn.style.display = 'block';

      // Pre-fill header search inputs
      const headerInputs = document.querySelectorAll('.header-search-input');
      headerInputs.forEach(i => { i.value = q; });

      // If no category was explicitly passed in URL, check if q matches a known category
      if (!urlParams.get('category')) {
        const qLower = q.toLowerCase();
        const matchedCat = this.categories.find(c => 
          c.name.toLowerCase() === qLower ||
          c.aliases.some(a => qLower === a || qLower.startsWith(a))
        );
        if (matchedCat) {
          this.activeFilters.category = [matchedCat.name];
        }
      }
    }
    
    if (urlParams.get('category')) {
      const rawCat = urlParams.get('category').trim();
      const matchedCat = this.categories.find(c => 
        c.name.toLowerCase() === rawCat.toLowerCase() ||
        c.aliases.some(a => rawCat.toLowerCase().includes(a))
      );
      this.activeFilters.category = [matchedCat ? matchedCat.name : rawCat];
    }

    if (urlParams.get('brand')) {
      this.activeFilters.brand = urlParams.get('brand').trim();
    }

    if (urlParams.get('marketplace')) {
      this.activeFilters.marketplace = [urlParams.get('marketplace')];
    }

    if (urlParams.get('minPrice')) {
      this.activeFilters.priceMin = Number(urlParams.get('minPrice'));
    }

    if (urlParams.get('maxPrice')) {
      this.activeFilters.priceMax = Number(urlParams.get('maxPrice'));
    }

    if (urlParams.get('rating')) {
      this.activeFilters.rating = Number(urlParams.get('rating'));
    }

    if (urlParams.get('discount')) {
      this.activeFilters.discount = Number(urlParams.get('discount'));
    }

    if (urlParams.get('sort')) {
      this.currentSort = urlParams.get('sort');
    }

    this.bindDOMEvents();
    this.updateHeaderAndUrl();
    this.renderCategoryFilter();
    this.renderBrandFilter();
    this.applyFilters();
  },

  setQuery(query) {
    this.activeFilters.query = (query || '').trim();
    const qLower = this.activeFilters.query.toLowerCase();
    
    // Auto-detect category from query if matches
    if (qLower) {
      const matchedCat = this.categories.find(c => 
        c.name.toLowerCase() === qLower ||
        c.aliases.some(a => qLower === a || qLower.startsWith(a))
      );
      if (matchedCat) {
        this.activeFilters.category = [matchedCat.name];
      }
    }

    const sidebarSearch = document.getElementById('sidebar-search-input');
    const clearBtn = document.getElementById('sidebar-search-clear');
    if (sidebarSearch) sidebarSearch.value = this.activeFilters.query;
    if (clearBtn) clearBtn.style.display = this.activeFilters.query ? 'block' : 'none';

    const headerInputs = document.querySelectorAll('.header-search-input');
    headerInputs.forEach(i => { i.value = this.activeFilters.query; });

    this.updateHeaderAndUrl();
    this.renderCategoryFilter();
    this.renderBrandFilter();
    this.applyFilters();
  },

  clearQuery() {
    this.setQuery('');
  },

  onSearchInput(val) {
    this.activeFilters.query = (val || '').trim();
    const clearBtn = document.getElementById('sidebar-search-clear');
    if (clearBtn) clearBtn.style.display = this.activeFilters.query ? 'block' : 'none';
    this.applyFilters();
  },

  clearSearch() {
    this.clearQuery();
  },

  matchesCategory(p, catName) {
    if (!catName) return true;
    const c = catName.toLowerCase().trim();
    const pc = (p.category || '').toLowerCase().trim();
    const pn = (p.name || '').toLowerCase();

    if (c === pc) return true;
    if (c.startsWith(pc) || pc.startsWith(c)) return true;

    // Check specific known taxonomy mappings
    if ((c.includes('mobile') || c.includes('phone')) && (pc.includes('mobile') || pc.includes('phone') || pn.includes('phone') || pn.includes('galaxy') || pn.includes('iphone') || pn.includes('redmi') || pn.includes('iqoo') || pn.includes('nord') || pn.includes('oppo'))) return true;
    if ((c.includes('laptop') || c.includes('pc')) && (pc.includes('laptop') || pc.includes('pc') || pc.includes('computer') || pn.includes('laptop') || pn.includes('macbook'))) return true;
    if (c.includes('audio') && (pc.includes('audio') || pc.includes('sound') || pc.includes('ear') || pc.includes('head') || pn.includes('earphone') || pn.includes('headphone') || pn.includes('speaker') || pn.includes('soundbar') || pn.includes('partybox') || pn.includes('buds'))) return true;
    if (c.includes('watch') && (pc.includes('watch') || pn.includes('watch') || pn.includes('smartwatch'))) return true;
    if (c.includes('game') && (pc.includes('game') || pn.includes('game') || pn.includes('console') || pn.includes('playstation') || pn.includes('xbox'))) return true;
    if (c.includes('fashion') && (pc.includes('fashion') || pn.includes('shirt') || pn.includes('pant') || pn.includes('dress') || pn.includes('shoe') || pn.includes('denim'))) return true;
    if (c.includes('home') && (pc.includes('home') || pc.includes('kitchen') || pn.includes('bottle') || pn.includes('light') || pn.includes('pillow') || pn.includes('bed') || pn.includes('refrigerator'))) return true;
    if (c.includes('gadget') && (pc.includes('gadget') || pn.includes('cover') || pn.includes('stand') || pn.includes('case') || pn.includes('charger'))) return true;

    return false;
  },

  getCategoryIcon(catName) {
    const item = this.categories.find(c => c.name.toLowerCase() === catName.toLowerCase());
    return item ? item.icon : 'fa-solid fa-shapes';
  },

  getCategoryCount(catName) {
    return this.allProducts.filter(p => this.matchesCategory(p, catName)).length;
  },

  bindDOMEvents() {
    // Marketplace Checkbox
    document.querySelectorAll('input[name="filter-marketplace"]').forEach(cb => {
      cb.checked = this.activeFilters.marketplace.includes(cb.value);
      cb.addEventListener('change', () => {
        this.activeFilters.marketplace = Array.from(document.querySelectorAll('input[name="filter-marketplace"]:checked')).map(el => el.value);
        this.applyFilters();
      });
    });

    // Price Range Slider
    const priceSlider = document.getElementById('filter-price-slider');
    const priceLabel = document.getElementById('filter-price-label');
    if (priceSlider && priceLabel) {
      if (this.activeFilters.priceMax < 200000) {
        priceSlider.value = this.activeFilters.priceMax;
        priceLabel.textContent = `Up to ${ShopScout.formatPrice(this.activeFilters.priceMax)}`;
      }
      priceSlider.addEventListener('input', (e) => {
        const val = Number(e.target.value);
        this.activeFilters.priceMax = val;
        priceLabel.textContent = val >= 200000 ? 'Up to ₹2,00,000' : `Up to ${ShopScout.formatPrice(val)}`;
        this.applyFilters();
      });
    }

    // Quick Price Range Pills
    document.querySelectorAll('.price-pill-btn').forEach(btn => {
      const min = Number(btn.dataset.min);
      const max = Number(btn.dataset.max);
      if (this.activeFilters.priceMin === min && this.activeFilters.priceMax === max) {
        document.querySelectorAll('.price-pill-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      }
      btn.addEventListener('click', () => {
        document.querySelectorAll('.price-pill-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.activeFilters.priceMin = min;
        this.activeFilters.priceMax = max;
        if (priceSlider && priceLabel) {
          priceSlider.value = max >= 200000 ? 200000 : max;
          priceLabel.textContent = max >= 200000 ? 'Up to ₹2,00,000' : `Up to ${ShopScout.formatPrice(max)}`;
        }
        this.applyFilters();
      });
    });

    // Rating Radios
    document.querySelectorAll('input[name="filter-rating"]').forEach(rb => {
      if (Number(rb.value) === this.activeFilters.rating) {
        rb.checked = true;
      }
      rb.addEventListener('change', () => {
        this.activeFilters.rating = Number(rb.value);
        this.applyFilters();
      });
    });

    // Discount Radios
    document.querySelectorAll('input[name="filter-discount"]').forEach(rb => {
      if (Number(rb.value) === this.activeFilters.discount) {
        rb.checked = true;
      }
      rb.addEventListener('change', () => {
        this.activeFilters.discount = Number(rb.value);
        this.applyFilters();
      });
    });

    // Sort Selects & Custom Dropdowns Init
    this.updateSortUI(this.currentSort);

    // Close Custom Dropdowns on Outside Click
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.custom-sort-dropdown')) {
        document.querySelectorAll('.custom-sort-dropdown.open').forEach(d => {
          d.classList.remove('open');
          const t = d.querySelector('.custom-sort-trigger');
          if (t) t.setAttribute('aria-expanded', 'false');
        });
      }
    });

    // Clear All Filters Button
    const clearBtn = document.getElementById('clear-filters-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        this.resetFilters();
      });
    }

    // Escape key closes mobile filter drawer & open dropdowns
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeDrawer();
        document.querySelectorAll('.custom-sort-dropdown.open').forEach(d => {
          d.classList.remove('open');
          const t = d.querySelector('.custom-sort-trigger');
          if (t) t.setAttribute('aria-expanded', 'false');
        });
      }
    });
  },

  renderCategoryFilter() {
    const container = document.getElementById('category-filter-container');
    const isCategorySelected = this.activeFilters.category.length > 0;
    const selectedCat = isCategorySelected ? this.activeFilters.category[0] : null;
    const currentIcon = selectedCat ? this.getCategoryIcon(selectedCat) : 'fa-solid fa-shapes';

    // Populate Top Filter Bar Category Select
    const topCatSelect = document.getElementById('top-cat-select');
    if (topCatSelect) {
      topCatSelect.innerHTML = `
        <option value="" ${!selectedCat ? 'selected' : ''}>All Categories</option>
        ${this.categories.map(c => `
          <option value="${c.name}" ${selectedCat && selectedCat.toLowerCase() === c.name.toLowerCase() ? 'selected' : ''}>
            ${c.name}
          </option>
        `).join('')}
      `;
    }

    if (container) {
      container.innerHTML = `
        <div class="category-dropdown-container">
          <div class="category-select-box">
            <i class="cat-select-icon ${currentIcon}"></i>
            <select id="catalog-category-select" class="catalog-category-select" onchange="FilterController.setCategory(this.value)" aria-label="Select Category">
              <option value="" ${!selectedCat ? 'selected' : ''}>All Categories</option>
              ${this.categories.map(c => `
                <option value="${c.name}" ${selectedCat && selectedCat.toLowerCase() === c.name.toLowerCase() ? 'selected' : ''}>
                  ${c.name}
                </option>
              `).join('')}
            </select>
            <i class="cat-select-arrow fa-solid fa-chevron-down"></i>
          </div>
          ${selectedCat ? `
            <button type="button" class="btn-reset-cat-link" onclick="FilterController.clearCategory()">
              <i class="fa-solid fa-rotate-left"></i> Reset to All Categories
            </button>
          ` : ''}
        </div>
      `;
    }
  },

  setCategory(catName) {
    if (catName) {
      this.activeFilters.category = [catName];
    } else {
      this.activeFilters.category = [];
    }
    this.activeFilters.brand = null;
    this.updateHeaderAndUrl();
    this.renderCategoryFilter();
    this.renderBrandFilter();
    this.applyFilters();
  },

  clearCategory() {
    this.setCategory(null);
  },

  renderBrandFilter() {
    const container = document.getElementById('sidebar-brands-list');
    const clearBtn = document.getElementById('btn-clear-brand');
    const section = document.getElementById('sidebar-brand-section');
    if (!container) return;

    // Get unique brands for current category
    const cat = this.activeFilters.category.length > 0 ? this.activeFilters.category[0] : null;
    let relevantProducts = this.allProducts;
    if (cat) {
      relevantProducts = this.allProducts.filter(p => this.matchesCategory(p, cat));
    }

    const brandMap = {};
    relevantProducts.forEach(p => {
      let b = (p.brand || '').trim();
      const lower = b.toLowerCase();
      // Exclude internal names, generic, unbranded, or empty
      if (!b || lower === 'shopscout' || lower === 'generic' || lower === 'unbranded' || lower === 'unknown') {
        return;
      }
      // Standardize casing to Title Case
      b = b.charAt(0).toUpperCase() + b.slice(1);
      brandMap[b] = (brandMap[b] || 0) + 1;
    });

    const topBrands = Object.keys(brandMap)
      .sort((a, b) => brandMap[b] - brandMap[a])
      .slice(0, 6);

    if (topBrands.length === 0) {
      if (section) section.style.display = 'none';
      return;
    }
    if (section) section.style.display = 'block';

    const selectedBrand = this.activeFilters.brand;
    if (clearBtn) {
      clearBtn.style.display = selectedBrand ? 'inline' : 'none';
    }

    // Populate Top Filter Bar Brand Dropdown
    const topBrandSelect = document.getElementById('top-brand-select');
    const topBrandItem = document.getElementById('top-brand-filter-item');
    if (topBrandSelect) {
      if (topBrands.length === 0) {
        if (topBrandItem) topBrandItem.style.display = 'none';
      } else {
        if (topBrandItem) topBrandItem.style.display = 'inline-flex';
        topBrandSelect.innerHTML = `
          <option value="">All Brands</option>
          ${topBrands.map(b => `
            <option value="${b}" ${selectedBrand && selectedBrand.toLowerCase() === b.toLowerCase() ? 'selected' : ''}>
              ${b}
            </option>
          `).join('')}
        `;
      }
    }

    container.innerHTML = topBrands.map(b => {
      const isAct = selectedBrand && selectedBrand.toLowerCase() === b.toLowerCase();
      return `
        <button type="button" class="brand-chip-btn ${isAct ? 'active' : ''}" onclick="FilterController.setBrand('${b}')">
          <span>${b}</span>
          ${isAct ? '<i class="fa-solid fa-check"></i>' : ''}
        </button>
      `;
    }).join('');
  },

  onTopBudgetChange(range) {
    const ranges = {
      'all': [0, 200000],
      'under-999': [0, 999],
      'under-5000': [0, 5000],
      '5000-15000': [5000, 15000],
      '15000-30000': [15000, 30000],
      '30000-60000': [30000, 60000],
      '60000-plus': [60000, 200000]
    };
    const [min, max] = ranges[range] || [0, 200000];
    this.activeFilters.priceMin = min;
    this.activeFilters.priceMax = max;
    this.applyFilters();
  },

  toggleDealsOnly() {
    this.activeFilters.dealsOnly = !this.activeFilters.dealsOnly;
    const btn = document.getElementById('top-deals-only-btn');
    if (btn) btn.classList.toggle('active', !!this.activeFilters.dealsOnly);
    const quickDealsBtn = document.getElementById('quick-pill-deals');
    if (quickDealsBtn) quickDealsBtn.classList.toggle('active', !!this.activeFilters.dealsOnly);
    this.applyFilters();
  },

  toggleQuickBudget(range, btnEl) {
    const isCurrentlyActive = btnEl && btnEl.classList.contains('active');
    document.querySelectorAll('.mobile-quick-pill[id^="quick-pill-u"]').forEach(b => b.classList.remove('active'));
    if (isCurrentlyActive) {
      this.onTopBudgetChange('all');
    } else {
      if (btnEl) btnEl.classList.add('active');
      this.onTopBudgetChange(range);
    }
  },

  toggleQuickRating(ratingVal, btnEl) {
    if (this.activeFilters.rating === ratingVal) {
      this.activeFilters.rating = 0;
      if (btnEl) btnEl.classList.remove('active');
    } else {
      this.activeFilters.rating = ratingVal;
      if (btnEl) btnEl.classList.add('active');
    }
    const rb = document.querySelector(`input[name="filter-rating"][value="${this.activeFilters.rating}"]`);
    if (rb) rb.checked = true;
    this.applyFilters();
  },

  toggleQuickFeature(feat, btnEl) {
    if (btnEl) btnEl.classList.toggle('active');
    this.applyFilters();
  },

  setBrand(brandName) {
    if (this.activeFilters.brand && this.activeFilters.brand.toLowerCase() === brandName.toLowerCase()) {
      this.activeFilters.brand = null;
    } else {
      this.activeFilters.brand = brandName;
    }
    this.renderBrandFilter();
    this.applyFilters();
  },

  clearBrand() {
    this.activeFilters.brand = null;
    this.renderBrandFilter();
    this.applyFilters();
  },

  updateHeaderAndUrl() {
    const titleEl = document.getElementById('page-catalog-title');
    const subtitleEl = document.getElementById('page-catalog-subtitle');
    const breadcrumbEl = document.getElementById('breadcrumb-category');
    const liveTagEl = document.getElementById('catalog-live-tag');
    const featurePillsEl = document.getElementById('catalog-feature-pills');

    const isCategorySelected = this.activeFilters.category.length > 0;
    const cat = isCategorySelected ? this.activeFilters.category[0] : null;
    const q = this.activeFilters.query;

    if (q) {
      const qLower = q.toLowerCase();
      const isPureCat = ['mobile', 'mobiles', 'phone', 'phones', 'laptop', 'laptops', 'audio', 'watch', 'watches'].includes(qLower);
      if (titleEl) titleEl.textContent = isCategorySelected && isPureCat ? `${cat} Deals & Offers` : `Results for "${q}"`;
      if (subtitleEl) subtitleEl.textContent = `Showing verified products matching "${q}" with live price tracking.`;
      if (breadcrumbEl) breadcrumbEl.textContent = `"${q}"`;
      if (liveTagEl) liveTagEl.textContent = `Verified Matches for "${q}" • Amazon Live Sync`;
      if (featurePillsEl) {
        featurePillsEl.innerHTML = `
          <span class="feat-pill"><i class="fa-solid fa-wand-magic-sparkles"></i> Filtered by "${q}"</span>
          <span class="feat-pill"><i class="fa-solid fa-shield-check"></i> 100% Authentic Sellers</span>
          <span class="feat-pill"><i class="fa-solid fa-arrow-trend-down"></i> Lowest Price Tracking</span>
        `;
      }
    } else if (isCategorySelected) {
      if (titleEl) titleEl.textContent = `${cat} Deals & Offers`;
      if (subtitleEl) subtitleEl.textContent = `Live verified Amazon prices and authentic deals for top ${cat}.`;
      if (breadcrumbEl) breadcrumbEl.textContent = cat;
      if (liveTagEl) liveTagEl.textContent = `Verified ${cat} Deals • Amazon Live Sync`;
      if (featurePillsEl) {
        if (cat.toLowerCase().includes('mobile') || cat.toLowerCase().includes('phone')) {
          featurePillsEl.innerHTML = `
            <span class="feat-pill"><i class="fa-solid fa-bolt"></i> 5G Smartphones</span>
            <span class="feat-pill"><i class="fa-solid fa-camera"></i> Flagship Cameras</span>
            <span class="feat-pill"><i class="fa-solid fa-battery-full"></i> 5000mAh+ Battery</span>
            <span class="feat-pill"><i class="fa-solid fa-shield-check"></i> Official 1-Yr Warranty</span>
          `;
        } else if (cat.toLowerCase().includes('laptop') || cat.toLowerCase().includes('pc')) {
          featurePillsEl.innerHTML = `
            <span class="feat-pill"><i class="fa-solid fa-microchip"></i> Intel Core &amp; M-Series</span>
            <span class="feat-pill"><i class="fa-solid fa-laptop"></i> Ultra-Thin Ultrabooks</span>
            <span class="feat-pill"><i class="fa-solid fa-gamepad"></i> High-FPS Gaming</span>
            <span class="feat-pill"><i class="fa-solid fa-battery-three-quarters"></i> All-Day Battery</span>
          `;
        } else if (cat.toLowerCase().includes('audio')) {
          featurePillsEl.innerHTML = `
            <span class="feat-pill"><i class="fa-solid fa-headphones"></i> Active Noise Cancelling</span>
            <span class="feat-pill"><i class="fa-solid fa-volume-high"></i> Heavy Bass</span>
            <span class="feat-pill"><i class="fa-solid fa-clock"></i> 40h+ Playtime</span>
            <span class="feat-pill"><i class="fa-solid fa-droplet"></i> IPX Water Resistance</span>
          `;
        } else {
          featurePillsEl.innerHTML = `
            <span class="feat-pill"><i class="fa-solid fa-truck-fast"></i> Free Prime Delivery</span>
            <span class="feat-pill"><i class="fa-solid fa-shield-check"></i> 100% Authentic Sellers</span>
            <span class="feat-pill"><i class="fa-solid fa-arrow-trend-down"></i> Lowest Price Tracking</span>
            <span class="feat-pill"><i class="fa-solid fa-star"></i> Top Customer Rated</span>
          `;
        }
      }
    } else if (this.activeFilters.priceMax < 200000 || this.activeFilters.priceMin > 0) {
      if (this.activeFilters.priceMin > 0) {
        if (titleEl) titleEl.textContent = `₹${this.activeFilters.priceMin} – ₹${this.activeFilters.priceMax} Deals`;
        if (subtitleEl) subtitleEl.textContent = `Showing verified products priced between ₹${this.activeFilters.priceMin} and ₹${this.activeFilters.priceMax}.`;
      } else {
        if (titleEl) titleEl.textContent = `Under ₹${this.activeFilters.priceMax} Deals`;
        if (subtitleEl) subtitleEl.textContent = `Showing verified products priced under ₹${this.activeFilters.priceMax}.`;
      }
      if (breadcrumbEl) breadcrumbEl.textContent = 'Products';
    } else {
      if (titleEl) titleEl.textContent = 'Explore All Products';
      if (subtitleEl) subtitleEl.textContent = 'Live verified deals & authentic pricing on Amazon India.';
      if (breadcrumbEl) breadcrumbEl.textContent = 'Products';
      if (liveTagEl) liveTagEl.textContent = 'Live Verified Amazon India Deals';
      if (featurePillsEl) {
        featurePillsEl.innerHTML = `
          <span class="feat-pill"><i class="fa-solid fa-truck-fast"></i> Free Prime Delivery</span>
          <span class="feat-pill"><i class="fa-solid fa-shield-check"></i> 100% Authentic Sellers</span>
          <span class="feat-pill"><i class="fa-solid fa-arrow-trend-down"></i> Lowest Price Tracking</span>
          <span class="feat-pill"><i class="fa-solid fa-star"></i> Top Customer Rated</span>
        `;
      }
    }

    // Sync URL without reloading
    const currentUrl = new URL(window.location.href);
    if (isCategorySelected) {
      currentUrl.searchParams.set('category', cat);
    } else {
      currentUrl.searchParams.delete('category');
    }
    if (this.activeFilters.query) {
      currentUrl.searchParams.set('q', this.activeFilters.query);
    } else {
      currentUrl.searchParams.delete('q');
    }
    if (this.activeFilters.brand) {
      currentUrl.searchParams.set('brand', this.activeFilters.brand);
    } else {
      currentUrl.searchParams.delete('brand');
    }
    window.history.replaceState({}, '', currentUrl.toString());
  },

  _drawerScrollY: 0,
  openDrawer() {
    const sidebar = document.getElementById('catalog-filter-sidebar');
    const backdrop = document.getElementById('filter-drawer-backdrop');
    if (sidebar) sidebar.classList.add('drawer-open');
    if (backdrop) backdrop.classList.add('drawer-open');
    this._drawerScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
    document.body.style.top = `-${this._drawerScrollY}px`;
    document.body.style.position = 'fixed';
    document.body.style.width = '100%';
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
  },

  closeDrawer() {
    const sidebar = document.getElementById('catalog-filter-sidebar');
    const backdrop = document.getElementById('filter-drawer-backdrop');
    if (sidebar) sidebar.classList.remove('drawer-open');
    if (backdrop) backdrop.classList.remove('drawer-open');
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.width = '';
    document.body.style.overflow = '';
    document.documentElement.style.overflow = '';
    window.scrollTo(0, this._drawerScrollY || 0);
  },

  updateSortUI(val) {
    val = val || this.currentSort || 'relevance';
    const sortLabels = {
      'relevance': 'Sort: Featured',
      'price-low': 'Price: Low → High',
      'price-high': 'Price: High → Low',
      'rating': 'Top Rated',
      'discount': 'Biggest Discount',
      'popular': 'Most Popular'
    };
    const labelText = sortLabels[val] || 'Sort: Featured';

    // Update label text in trigger buttons
    document.querySelectorAll('.custom-sort-label').forEach(el => {
      el.textContent = labelText;
    });

    // Update active options and checkmarks in custom menus
    document.querySelectorAll('.custom-sort-option').forEach(opt => {
      const isMatch = opt.getAttribute('data-value') === val;
      opt.classList.toggle('active', isMatch);
      opt.setAttribute('aria-selected', isMatch ? 'true' : 'false');
    });

    // Keep native selects synced
    const sortDesktop = document.getElementById('sort-select');
    const sortMobile = document.getElementById('mobile-sort-select');
    const sortSidebar = document.getElementById('sidebar-sort-select');
    if (sortDesktop && sortDesktop.value !== val) sortDesktop.value = val;
    if (sortMobile && sortMobile.value !== val) sortMobile.value = val;
    if (sortSidebar && sortSidebar.value !== val) sortSidebar.value = val;
  },

  toggleSortDropdown(e, dropdownId) {
    if (e) e.stopPropagation();
    const dropdown = typeof dropdownId === 'string' 
      ? document.getElementById(dropdownId) 
      : (e ? e.target.closest('.custom-sort-dropdown') : null);
    if (!dropdown) return;

    const isOpen = dropdown.classList.contains('open');

    // Close all other dropdowns
    document.querySelectorAll('.custom-sort-dropdown.open').forEach(d => {
      if (d !== dropdown) {
        d.classList.remove('open');
        const t = d.querySelector('.custom-sort-trigger');
        if (t) t.setAttribute('aria-expanded', 'false');
      }
    });

    if (isOpen) {
      dropdown.classList.remove('open');
      const t = dropdown.querySelector('.custom-sort-trigger');
      if (t) t.setAttribute('aria-expanded', 'false');
    } else {
      dropdown.classList.add('open');
      const t = dropdown.querySelector('.custom-sort-trigger');
      if (t) t.setAttribute('aria-expanded', 'true');
    }
  },

  selectSortOption(e, val) {
    if (e) e.stopPropagation();
    document.querySelectorAll('.custom-sort-dropdown.open').forEach(d => {
      d.classList.remove('open');
      const t = d.querySelector('.custom-sort-trigger');
      if (t) t.setAttribute('aria-expanded', 'false');
    });
    if (val) {
      this.onSortChange(val);
    }
  },

  onSortChange(val) {
    this.currentSort = val;
    this.updateSortUI(val);
    this.applySort();
    this.renderResults();
  },

  applyFilters() {
    this.displayedCount = this.getInitialCount();
    this.filteredProducts = this.allProducts.filter(p => {
      // Category filter
      if (this.activeFilters.category.length > 0) {
        const cat = this.activeFilters.category[0];
        if (!this.matchesCategory(p, cat)) return false;
      }

      // Brand filter
      if (this.activeFilters.brand) {
        const pb = (p.brand || '').toLowerCase();
        const pn = (p.name || '').toLowerCase();
        const tb = this.activeFilters.brand.toLowerCase();
        if (!pb.includes(tb) && !pn.includes(tb)) {
          return false;
        }
      }

      // Marketplace filter
      if (this.activeFilters.marketplace.length > 0 && !this.activeFilters.marketplace.includes(p.marketplace)) {
        return false;
      }

      // Price Min & Max Filter
      if (p.price < this.activeFilters.priceMin) {
        return false;
      }
      if (p.price > this.activeFilters.priceMax) {
        return false;
      }

      // Rating
      if (this.activeFilters.rating > 0 && (p.rating || 0) < this.activeFilters.rating) {
        return false;
      }

      // Discount
      if (this.activeFilters.discount > 0 && (p.discount || 0) < this.activeFilters.discount) {
        return false;
      }

      // Deals Only
      if (this.activeFilters.dealsOnly) {
        const isDeal = p.isDeal || (p.discount && p.discount >= 20);
        if (!isDeal) return false;
      }

      return true;
    });

    // Query text search filter
    if (this.activeFilters.query) {
      const qLower = this.activeFilters.query.toLowerCase().trim();
      const isPureCatTerm = ['mobile', 'mobiles', 'phone', 'phones', 'smartphone', 'smartphones', 'laptop', 'laptops', 'computer', 'audio', 'sound', 'watch', 'watches', 'gaming', 'fashion'].includes(qLower);
      if (!isPureCatTerm || this.activeFilters.category.length === 0) {
        this.filteredProducts = ShopScout.fuzzySearch(this.filteredProducts, this.activeFilters.query);
      }
    }

    this.applySort();
    this.renderResults();
    this.renderActiveChips();
  },

  applySort() {
    switch (this.currentSort) {
      case 'price-low':
        this.filteredProducts.sort((a, b) => a.price - b.price);
        break;
      case 'price-high':
        this.filteredProducts.sort((a, b) => b.price - a.price);
        break;
      case 'rating':
        this.filteredProducts.sort((a, b) => (b.rating || 0) - (a.rating || 0));
        break;
      case 'discount':
        this.filteredProducts.sort((a, b) => (b.discount || 0) - (a.discount || 0));
        break;
      case 'popular':
        this.filteredProducts.sort((a, b) => (b.reviewsCount || 0) - (a.reviewsCount || 0));
        break;
      default: // relevance
        break;
    }
  },

  renderActiveChips() {
    const bar = document.getElementById('active-filter-chips-bar');
    const list = document.getElementById('active-chips-list');
    const badge = document.getElementById('mobile-filter-badge');

    let activeCount = 0;
    const chipsHtml = [];

    // Search Query Chip
    if (this.activeFilters.query) {
      activeCount++;
      chipsHtml.push(`
        <span class="active-filter-chip">
          <i class="fa-solid fa-magnifying-glass" style="color: var(--primary);"></i>
          <span>"${this.activeFilters.query}"</span>
          <button type="button" class="chip-remove-btn" onclick="FilterController.clearQuery()" aria-label="Remove search filter"><i class="fa-solid fa-xmark"></i></button>
        </span>
      `);
    }

    // Category Chip
    if (this.activeFilters.category.length > 0) {
      activeCount++;
      const cat = this.activeFilters.category[0];
      const icon = this.getCategoryIcon(cat);
      chipsHtml.push(`
        <span class="active-filter-chip">
          <i class="${icon}"></i>
          <span>${cat}</span>
          <button type="button" class="chip-remove-btn" onclick="FilterController.clearCategory()" aria-label="Remove category filter"><i class="fa-solid fa-xmark"></i></button>
        </span>
      `);
    }

    // Brand Chip
    if (this.activeFilters.brand) {
      activeCount++;
      chipsHtml.push(`
        <span class="active-filter-chip">
          <i class="fa-solid fa-certificate" style="color: var(--primary);"></i>
          <span>${this.activeFilters.brand}</span>
          <button type="button" class="chip-remove-btn" onclick="FilterController.clearBrand()" aria-label="Remove brand filter"><i class="fa-solid fa-xmark"></i></button>
        </span>
      `);
    }

    // Price Chip
    if (this.activeFilters.priceMax < 200000 || this.activeFilters.priceMin > 0) {
      activeCount++;
      let priceText = `Up to ${ShopScout.formatPrice(this.activeFilters.priceMax)}`;
      if (this.activeFilters.priceMin > 0 && this.activeFilters.priceMax < 200000) {
        priceText = `${ShopScout.formatPrice(this.activeFilters.priceMin)} – ${ShopScout.formatPrice(this.activeFilters.priceMax)}`;
      } else if (this.activeFilters.priceMin > 0) {
        priceText = `From ${ShopScout.formatPrice(this.activeFilters.priceMin)}`;
      }
      chipsHtml.push(`
        <span class="active-filter-chip">
          <i class="fa-solid fa-tag"></i>
          <span>${priceText}</span>
          <button type="button" class="chip-remove-btn" onclick="FilterController.resetPrice()" aria-label="Remove price filter"><i class="fa-solid fa-xmark"></i></button>
        </span>
      `);
    }

    // Rating Chip
    if (this.activeFilters.rating > 0) {
      activeCount++;
      chipsHtml.push(`
        <span class="active-filter-chip">
          <i class="fa-solid fa-star" style="color: #FBBF24;"></i>
          <span>${this.activeFilters.rating}★ &amp; above</span>
          <button type="button" class="chip-remove-btn" onclick="FilterController.resetRating()" aria-label="Remove rating filter"><i class="fa-solid fa-xmark"></i></button>
        </span>
      `);
    }

    // Discount Chip
    if (this.activeFilters.discount > 0) {
      activeCount++;
      chipsHtml.push(`
        <span class="active-filter-chip">
          <i class="fa-solid fa-percent" style="color: var(--deal-orange);"></i>
          <span>${this.activeFilters.discount}%+ Off</span>
          <button type="button" class="chip-remove-btn" onclick="FilterController.resetDiscount()" aria-label="Remove discount filter"><i class="fa-solid fa-xmark"></i></button>
        </span>
      `);
    }

    // Deals Only Chip
    if (this.activeFilters.dealsOnly) {
      activeCount++;
      chipsHtml.push(`
        <span class="active-filter-chip">
          <i class="fa-solid fa-fire" style="color: var(--deal-orange);"></i>
          <span>Top Deals (&ge;20% Off)</span>
          <button type="button" class="chip-remove-btn" onclick="FilterController.toggleDealsOnly()" aria-label="Remove deals filter"><i class="fa-solid fa-xmark"></i></button>
        </span>
      `);
    }

    // Update Mobile Badge
    if (badge) {
      if (activeCount > 0) {
        badge.style.display = 'inline-block';
        badge.textContent = activeCount;
      } else {
        badge.style.display = 'none';
      }
    }

    // Update Top Bar Filter Count Badge
    const topBadge = document.getElementById('top-filter-count-badge');
    if (topBadge) {
      if (activeCount > 0) {
        topBadge.style.display = 'inline-flex';
        topBadge.textContent = activeCount;
      } else {
        topBadge.style.display = 'none';
      }
    }

    // Render chips container
    if (bar && list) {
      if (activeCount > 0) {
        bar.style.display = 'flex';
        list.innerHTML = chipsHtml.join('');
      } else {
        bar.style.display = 'none';
        list.innerHTML = '';
      }
    }
  },

  resetPrice() {
    this.activeFilters.priceMin = 0;
    this.activeFilters.priceMax = 200000;
    const topBudgetSelect = document.getElementById('top-budget-select');
    if (topBudgetSelect) topBudgetSelect.value = 'all';
    const priceSlider = document.getElementById('filter-price-slider');
    const priceLabel = document.getElementById('filter-price-label');
    if (priceSlider && priceLabel) {
      priceSlider.value = 200000;
      priceLabel.textContent = 'Up to ₹2,00,000';
    }
    document.querySelectorAll('.price-pill-btn').forEach(b => b.classList.remove('active'));
    const allPill = document.querySelector('.price-pill-btn[data-range="all"]');
    if (allPill) allPill.classList.add('active');

    this.applyFilters();
  },

  resetRating() {
    this.activeFilters.rating = 0;
    const allRatingRb = document.querySelector('input[name="filter-rating"][value="0"]');
    if (allRatingRb) allRatingRb.checked = true;
    this.applyFilters();
  },

  resetDiscount() {
    this.activeFilters.discount = 0;
    document.querySelectorAll('input[name="filter-discount"]').forEach(rb => rb.checked = false);
    this.applyFilters();
  },

  renderResults() {
    const grid = document.getElementById('catalog-grid');
    const countEl = document.getElementById('results-count');
    const drawerCountEl = document.getElementById('drawer-results-count');

    const visibleCount = this.filteredProducts.length;
    const isCategorySelected = this.activeFilters.category.length > 0;
    const catName = isCategorySelected ? this.activeFilters.category[0] : '';

    if (countEl) {
      if (isCategorySelected) {
        countEl.textContent = `Showing verified ${catName} products`;
      } else {
        countEl.textContent = `Showing verified authentic products`;
      }
    }

    const mobileTitleEl = document.getElementById('mobile-products-title');
    const mobileCountEl = document.getElementById('mobile-products-count');
    if (mobileTitleEl) {
      mobileTitleEl.textContent = isCategorySelected ? catName : (this.activeFilters.query ? `"${this.activeFilters.query}"` : 'All Products');
    }
    if (mobileCountEl) {
      mobileCountEl.textContent = `(${visibleCount} Items)`;
    }

    if (drawerCountEl) {
      drawerCountEl.textContent = '';
    }

    if (!grid) return;

    if (visibleCount === 0) {
      const q = (this.activeFilters.query || '').trim();
      const safeQ = q.replace(/[<>&"]/g, s => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[s]));
      grid.innerHTML = `
        <div style="grid-column: 1 / -1;">
          <div class="empty-state" style="padding: 3rem 1.5rem; text-align: center; background: var(--surface); border: 1.5px dashed var(--border); border-radius: var(--radius-lg); margin-top: 0.5rem; box-shadow: var(--shadow-sm);">
            <div class="empty-state-icon" style="width: 64px; height: 64px; margin: 0 auto 1.25rem; border-radius: 50%; background: rgba(234, 88, 12, 0.12); color: var(--deal-orange); display: flex; align-items: center; justify-content: center; font-size: 1.8rem;">
              <i class="fa-solid fa-magnifying-glass-xmark"></i>
            </div>
            <h3 class="empty-state-title" style="font-weight: 800; font-size: 1.35rem; color: var(--text); margin-bottom: 0.5rem;">
              ${q ? `No products found for "${safeQ}"` : 'No products match your filters'}
            </h3>
            <p class="empty-state-desc" style="color: var(--muted); font-size: 0.92rem; max-width: 520px; margin: 0 auto 1.5rem; line-height: 1.6;">
              ${q 
                ? `We couldn't find any items matching your query. Please explore popular brands below or reset your filters:` 
                : 'Try clearing category or adjusting the price range to discover more items.'}
            </p>
            <div style="display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; margin-bottom: 1.25rem;">
              <button type="button" class="btn btn-outline btn-sm" onclick="FilterController.setQuery('Realme')" style="border-radius: var(--radius-full); font-size: 0.8rem; font-weight: 600;">📱 Realme</button>
              <button type="button" class="btn btn-outline btn-sm" onclick="FilterController.setQuery('Samsung')" style="border-radius: var(--radius-full); font-size: 0.8rem; font-weight: 600;">📱 Samsung</button>
              <button type="button" class="btn btn-outline btn-sm" onclick="FilterController.setQuery('iPhone')" style="border-radius: var(--radius-full); font-size: 0.8rem; font-weight: 600;">🍎 Apple iPhone</button>
              <button type="button" class="btn btn-outline btn-sm" onclick="FilterController.setQuery('Nothing')" style="border-radius: var(--radius-full); font-size: 0.8rem; font-weight: 600;">⚡ Nothing Phone</button>
              <button type="button" class="btn btn-outline btn-sm" onclick="FilterController.setQuery('OnePlus')" style="border-radius: var(--radius-full); font-size: 0.8rem; font-weight: 600;">🔴 OnePlus</button>
              <button type="button" class="btn btn-outline btn-sm" onclick="FilterController.setQuery('iQOO')" style="border-radius: var(--radius-full); font-size: 0.8rem; font-weight: 600;">⚡ iQOO</button>
            </div>
            <button class="btn btn-primary btn-sm" style="border-radius: var(--radius-full); font-weight: 700; padding: 0.5rem 1.25rem;" onclick="FilterController.resetFilters()">Browse All Products &rarr;</button>
          </div>
        </div>
      `;
      return;
    }

    const visibleItems = this.filteredProducts.slice(0, this.displayedCount);
    const hasMore = this.filteredProducts.length > this.displayedCount;

    grid.innerHTML = visibleItems.map(p => renderProductCard(p)).join('') + (hasMore ? `
      <div class="load-more-wrap" style="grid-column: 1 / -1; text-align: center; padding: 1.75rem 0 0.5rem;">
        <button type="button" class="btn btn-outline" onclick="FilterController.loadMore()" style="border-radius: var(--radius-full); padding: 0.65rem 2.25rem; font-weight: 700; gap: 0.5rem; display: inline-flex; align-items: center; border-color: var(--primary); color: var(--primary);">
          <i class="fa-solid fa-arrow-down"></i> Load More Products (${this.filteredProducts.length - this.displayedCount} remaining)
        </button>
      </div>
    ` : '');

    // Restore scroll position when returning from product details
    if (typeof ShopScout !== 'undefined' && typeof ShopScout.restoreSavedScroll === 'function') {
      ShopScout.restoreSavedScroll();
    }
  },

  resetFilters() {
    this.activeFilters = {
      query: '',
      category: [],
      brand: null,
      priceMin: 0,
      priceMax: 200000,
      rating: 0,
      discount: 0,
      dealsOnly: false,
      marketplace: ['Amazon']
    };

    const dealsBtn = document.getElementById('top-deals-only-btn');
    if (dealsBtn) dealsBtn.classList.remove('active');

    const topBudgetSelect = document.getElementById('top-budget-select');
    if (topBudgetSelect) topBudgetSelect.value = 'all';

    const topCatSelect = document.getElementById('top-cat-select');
    if (topCatSelect) topCatSelect.value = '';

    const topBrandSelect = document.getElementById('top-brand-select');
    if (topBrandSelect) topBrandSelect.value = '';

    const sidebarSearch = document.getElementById('sidebar-search-input');
    const clearBtn = document.getElementById('sidebar-search-clear');
    if (sidebarSearch) sidebarSearch.value = '';
    if (clearBtn) clearBtn.style.display = 'none';

    document.querySelectorAll('input[name="filter-rating"]').forEach(rb => {
      rb.checked = rb.value === '0';
    });
    document.querySelectorAll('input[name="filter-discount"]').forEach(rb => {
      rb.checked = false;
    });

    document.querySelectorAll('.price-pill-btn').forEach(b => b.classList.remove('active'));
    const allPill = document.querySelector('.price-pill-btn[data-range="all"]');
    if (allPill) allPill.classList.add('active');

    const sortSidebar = document.getElementById('sidebar-sort-select');
    if (sortSidebar) sortSidebar.value = 'relevance';
    this.currentSort = 'relevance';
    this.updateSortUI('relevance');

    this.isCategoryDropdownOpen = false;
    this.updateHeaderAndUrl();
    this.renderCategoryFilter();
    this.renderBrandFilter();
    this.applyFilters();
  }
};
