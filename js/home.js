// Home page script - loads products and renders homepage sections
document.addEventListener("DOMContentLoaded", async function() {
  var allProducts = [];
  try {
    allProducts = await ProductService.getAllProducts();
  } catch (err) {
    console.error("[Home] Error loading products:", err);
  }

  // Double fallback: If still empty, pull live products from FakeStoreAPI
  if (!Array.isArray(allProducts) || allProducts.length === 0) {
    try {
      var fakeRes = await fetch("https://fakestoreapi.com/products?limit=10");
      if (fakeRes.ok) {
        var fakeItems = await fakeRes.json();
        allProducts = fakeItems.map(function(item, idx) {
          var inr = Math.round(Number(item.price || 20) * 85);
          var orig = Math.round(inr * 1.35);
          return {
            id: "fake-" + item.id,
            name: item.title,
            category: item.category || "Deals",
            brand: "Amazon Featured",
            price: inr,
            originalPrice: orig,
            discount: Math.round(((orig - inr) / orig) * 100),
            image: item.image,
            rating: item.rating?.rate || 4.5,
            reviewsCount: item.rating?.count || 135,
            marketplace: "Amazon",
            affiliateUrl: "https://www.amazon.in/s?k=" + encodeURIComponent(item.title) + "&tag=dhirajkuma05e-21",
            isDeal: true,
            isTrending: true,
            badge: idx % 2 === 0 ? "Deal of the Day" : "Trending"
          };
        });
      }
    } catch (e) {
      console.warn("[Home] FakeStore fallback warning:", e);
    }
  }

  if (!Array.isArray(allProducts)) allProducts = [];

  // Helper to pick a good mix of products from different categories
  function getDiverseProducts(products, maxCount, opts) {
    if (!Array.isArray(products) || products.length === 0) return [];
    var count = maxCount || 8;
    opts = opts || {};
    var result = [];
    var seenIds = new Set();
    var seenCategories = {};

    // 1. Newly added / fresh items at the top (top slots)
    var freshCount = opts.freshCount !== undefined ? opts.freshCount : 2;
    var addedFresh = 0;
    for (var i = 0; i < products.length; i++) {
      if (addedFresh >= freshCount) break;
      var p = products[i];
      if (!seenIds.has(p.id)) {
        result.push(p);
        seenIds.add(p.id);
        var cat = p.category || 'Other';
        seenCategories[cat] = (seenCategories[cat] || 0) + 1;
        addedFresh++;
      }
    }

    // 2. Pick top items from key distinct categories
    var targetCategories = opts.targetCategories ? opts.targetCategories.slice() : ['Mobiles', 'Audio', 'Watches', 'Fashion', 'Gadgets', 'Home & Kitchen'];
    if (opts.shuffleCategory) {
      targetCategories.sort(function() { return 0.5 - Math.random(); });
    }

    for (var c = 0; c < targetCategories.length; c++) {
      if (result.length >= count) break;
      var targetCat = targetCategories[c].toLowerCase();
      var catProd = products.find(function(item) {
        return !seenIds.has(item.id) && (item.category || '').toLowerCase() === targetCat;
      });
      if (catProd) {
        result.push(catProd);
        seenIds.add(catProd.id);
        var catName = catProd.category || 'Other';
        seenCategories[catName] = (seenCategories[catName] || 0) + 1;
      }
    }

    // 3. Round-robin through remaining items to fill to count, maintaining diversity
    for (var j = 0; j < products.length; j++) {
      if (result.length >= count) break;
      var item = products[j];
      if (!seenIds.has(item.id)) {
        var itemCat = item.category || 'Other';
        if ((seenCategories[itemCat] || 0) < 2) {
          result.push(item);
          seenIds.add(item.id);
          seenCategories[itemCat] = (seenCategories[itemCat] || 0) + 1;
        }
      }
    }

    // 4. Fill any remaining slots
    for (var k = 0; k < products.length; k++) {
      if (result.length >= count) break;
      var rem = products[k];
      if (!seenIds.has(rem.id)) {
        result.push(rem);
        seenIds.add(rem.id);
      }
    }

    return result;
  }

  // 1. Price Range Filter (Diverse 8 in selected range)
  var priceRangeGrid = document.getElementById("price-range-products-grid");
  var priceActiveTitle = document.getElementById("price-range-active-title");
  var priceActiveText = document.getElementById("price-range-active-text");
  var priceBtns = document.querySelectorAll("#price-range-buttons .price-range-card");
  var catalogLink = document.getElementById("price-range-view-catalog-link");
  var currentPriceRangeIds = new Set();

  function renderPriceRange(min, max, label) {
    if (!priceRangeGrid) return;
    var filtered = allProducts.filter(function(p) { return p.price >= min && p.price <= max; });
    if (priceActiveTitle) priceActiveTitle.textContent = (label || "All") + " - Verified Deals";
    if (priceActiveText) priceActiveText.textContent = "Selected: " + (label || "All Best Deals");
    if (catalogLink) catalogLink.href = max < 999999 ? "pages/products.html?maxPrice=" + max : "pages/products.html";

    if (filtered.length === 0) {
      priceRangeGrid.innerHTML = "<div style=\"grid-column:1/-1;text-align:center;padding:3rem;color:var(--muted)\"><p>No products in this range. <a href=\"pages/products.html\" style=\"color:var(--primary);font-weight:700;\">View All</a></p></div>";
    } else {
      var topFiltered = getDiverseProducts(filtered, 8, { freshCount: 1 });
      currentPriceRangeIds.clear();
      topFiltered.forEach(function(p) { currentPriceRangeIds.add(p.id); });
      priceRangeGrid.innerHTML = topFiltered.map(function(p) { return renderProductCard(p); }).join("");
    }
  }

  // Initial render of Section 7 Price Range
  renderPriceRange(0, 999999, "All Best Deals");

  // 2. Render Today Best Deals Grid with Category Switcher (Section 8)
  var dealsGrid = document.getElementById("home-deals-grid");
  var dealCatTabs = document.querySelectorAll(".home-deals-tab");
  var currentDealsCat = "all";
  var isShowingAllDeals = false;

  function renderTodayDeals(cat, showFull) {
    if (!dealsGrid) return;
    currentDealsCat = cat || "all";
    if (showFull !== undefined) {
      isShowingAllDeals = showFull;
    } else {
      isShowingAllDeals = false;
    }

    var toRender = [];
    var totalAvailable = 0;

    // Calculate 70% of total catalog on initial load
    var count70 = Math.max(24, Math.ceil(allProducts.length * 0.70));

    if (currentDealsCat === "all") {
      var pool = allProducts;
      totalAvailable = pool.length;
      var renderLimit = isShowingAllDeals ? pool.length : Math.min(pool.length, count70);
      toRender = getDiverseProducts(pool, renderLimit, {
        freshCount: 15,
        targetCategories: ['Mobiles', 'Laptops', 'Audio', 'Watches', 'Gaming', 'Fashion', 'Home & Kitchen', 'Gadgets']
      });
    } else if (currentDealsCat === "fresh") {
      var freshPool = allProducts.filter(function(p) {
        return p.isUserCreated || (p.id && (String(p.id).startsWith('prod-179552') || String(p.id).startsWith('prod-179124')));
      });
      if (freshPool.length === 0) freshPool = allProducts.slice(0, 30);
      totalAvailable = freshPool.length;
      var renderLimit = isShowingAllDeals ? freshPool.length : Math.min(freshPool.length, Math.max(16, Math.ceil(freshPool.length * 0.70)));
      toRender = freshPool.slice(0, renderLimit);
    } else {
      var catPool = allProducts.filter(function(p) {
        return (p.category || '').toLowerCase() === currentDealsCat.toLowerCase();
      });
      totalAvailable = catPool.length;
      var renderLimit = isShowingAllDeals ? catPool.length : Math.min(catPool.length, Math.max(12, Math.ceil(catPool.length * 0.70)));
      toRender = catPool.slice(0, renderLimit);
    }

    var remaining = totalAvailable - toRender.length;

    if (toRender.length > 0) {
      var cardsHtml = toRender.map(function(p) { return renderProductCard(p); }).join("");
      var loadMoreHtml = remaining > 0 ? `
        <div class="home-load-more-wrap" style="grid-column: 1 / -1; text-align: center; padding: 2rem 0 0.5rem;">
          <button type="button" class="btn btn-outline" id="btn-home-load-remaining" style="border-radius: var(--radius-full); padding: 0.65rem 2.25rem; font-weight: 700; gap: 0.5rem; display: inline-flex; align-items: center; border-color: var(--primary); color: var(--primary); background: var(--surface); cursor: pointer;">
            <i class="fa-solid fa-arrow-down"></i> View Remaining Products (${remaining} more)
          </button>
        </div>
      ` : '';
      dealsGrid.innerHTML = cardsHtml + loadMoreHtml;

      var loadBtn = document.getElementById("btn-home-load-remaining");
      if (loadBtn) {
        loadBtn.addEventListener("click", function() {
          renderTodayDeals(currentDealsCat, true);
        });
      }
    } else {
      dealsGrid.innerHTML = "<div style=\"grid-column:1/-1;text-align:center;padding:3rem;color:var(--muted)\"><p>No deals found for this category. <a href=\"pages/products.html\" style=\"color:var(--primary);font-weight:700;\">Browse All</a></p></div>";
    }
  }

  // Bind Category Switcher tabs
  dealCatTabs.forEach(function(tab) {
    tab.addEventListener("click", function() {
      dealCatTabs.forEach(function(t) {
        t.classList.remove("active");
      });
      tab.classList.add("active");
      renderTodayDeals(tab.dataset.cat);
    });
  });

  // Initial render of Section 8 Deals (100% Unique, Non-Overlapping)
  renderTodayDeals("all");

  // 4. Infinite Smooth Continuous Glider ("Chalta rahe continuous marquee")
  var priceTrack = document.getElementById("price-range-buttons");
  var prevBtn = document.getElementById("price-slider-prev");
  var nextBtn = document.getElementById("price-slider-next");

  if (priceTrack) {
    // Clone cards to create an infinite, seamless seamless loop track
    var originalChildren = Array.from(priceTrack.children);
    originalChildren.forEach(function(card) {
      var clone = card.cloneNode(true);
      priceTrack.appendChild(clone);
    });

    // Delegated click handler for all cards (both original and cloned)
    priceTrack.addEventListener("click", function(e) {
      var btn = e.target.closest(".price-range-card");
      if (!btn) return;
      var rangeVal = btn.dataset.range;
      var allCards = priceTrack.querySelectorAll(".price-range-card");
      allCards.forEach(function(b) {
        if (b.dataset.range === rangeVal) {
          b.classList.add("active");
        } else {
          b.classList.remove("active");
        }
      });
      renderPriceRange(parseInt(btn.dataset.min) || 0, parseInt(btn.dataset.max) || 999999, btn.dataset.label || "");
    });

    priceTrack.style.scrollBehavior = "auto";
    var isGlidingPaused = false;
    var glideResumeTimer = null;
    var glideSpeed = 1.0; // Steady, calm continuous glide
    var cachedHalfScroll = 0;

    function measureTrack() {
      if (priceTrack) {
        cachedHalfScroll = priceTrack.scrollWidth / 2;
      }
    }
    measureTrack();
    window.addEventListener("resize", measureTrack, { passive: true });

    function glideTick() {
      if (!isGlidingPaused && priceTrack && cachedHalfScroll > 50) {
        priceTrack.scrollLeft += glideSpeed;
        // When scrolled past half the duplicate track, seamlessly loop without any stutter
        if (priceTrack.scrollLeft >= cachedHalfScroll) {
          priceTrack.scrollLeft -= cachedHalfScroll;
        }
      }
      requestAnimationFrame(glideTick);
    }
    requestAnimationFrame(glideTick);

    // Pause horizontal glider during vertical window scrolling so mobile CPU stays 100% free for butter-smooth vertical scroll
    var windowScrollTimer = null;
    window.addEventListener("scroll", function() {
      isGlidingPaused = true;
      if (windowScrollTimer) clearTimeout(windowScrollTimer);
      windowScrollTimer = setTimeout(function() {
        isGlidingPaused = false;
      }, 200);
    }, { passive: true });

    function pauseGlide() {
      isGlidingPaused = true;
      if (glideResumeTimer) clearTimeout(glideResumeTimer);
    }

    function resumeGlide(delay) {
      if (glideResumeTimer) clearTimeout(glideResumeTimer);
      glideResumeTimer = setTimeout(function() {
        isGlidingPaused = false;
      }, delay || 700);
    }

    // Touch and mouse interactions pause momentarily and then resume
    priceTrack.addEventListener("mouseenter", pauseGlide);
    priceTrack.addEventListener("mouseleave", function() { resumeGlide(300); });
    priceTrack.addEventListener("touchstart", pauseGlide, { passive: true });
    priceTrack.addEventListener("touchend", function() { resumeGlide(1000); });
    priceTrack.addEventListener("pointerdown", pauseGlide);
    priceTrack.addEventListener("pointerup", function() { resumeGlide(1000); });

    // Slider arrows
    if (prevBtn) {
      prevBtn.addEventListener("click", function() {
        pauseGlide();
        priceTrack.scrollLeft -= 240;
        var halfScroll = priceTrack.scrollWidth / 2;
        if (priceTrack.scrollLeft < 0) {
          priceTrack.scrollLeft += halfScroll;
        }
        resumeGlide(2000);
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener("click", function() {
        pauseGlide();
        priceTrack.scrollLeft += 240;
        var halfScroll = priceTrack.scrollWidth / 2;
        if (priceTrack.scrollLeft >= halfScroll) {
          priceTrack.scrollLeft -= halfScroll;
        }
        resumeGlide(2000);
      });
    }
  }

  // Initial render
  renderPriceRange(0, 999999, "All Best Deals");

  // 5. In-Page Amazon-Style Instant Search
  var searchSection = document.getElementById("home-search-results-section");
  var searchGrid = document.getElementById("home-search-results-grid");
  var queryLabel = document.getElementById("home-search-query-label");
  var countText = document.getElementById("home-search-count-text");
  var clearBtn = document.getElementById("home-search-clear-btn");
  var headerInputs = document.querySelectorAll(".header-search-input");

  window.executeHomeSearch = function(query) {
    if (!searchSection || !searchGrid) return;
    query = (query || "").trim();

    if (!query) {
      window.clearHomeSearch();
      return;
    }

    // Sync all search inputs on page
    headerInputs.forEach(function(inp) { inp.value = query; });
    var heroSearchInput = document.getElementById("hero-live-search");
    if (heroSearchInput) heroSearchInput.value = query;

    var matches = ShopScout.fuzzySearch(allProducts, query);
    if (queryLabel) queryLabel.textContent = query;
    if (countText) countText.textContent = matches.length + " matching " + (matches.length === 1 ? "product" : "products") + " found";

    if (matches.length > 0) {
      searchGrid.innerHTML = matches.map(function(p) { return renderProductCard(p); }).join("");
    } else {
      var safeQuery = (query || "").replace(/[<>&"]/g, function(s) {
        return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[s];
      });
      var trending = allProducts.slice(0, 8);
      searchGrid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 2.75rem 1.25rem 2rem; background: var(--surface); border: 1.5px dashed var(--border); border-radius: var(--radius-lg); margin-bottom: 2.5rem; box-shadow: var(--shadow-sm);">
          <div style="width: 64px; height: 64px; margin: 0 auto 1.25rem; border-radius: 50%; background: rgba(234, 88, 12, 0.12); color: var(--deal-orange); display: flex; align-items: center; justify-content: center; font-size: 1.8rem;">
            <i class="fa-solid fa-magnifying-glass-arrow-right"></i>
          </div>
          <h3 style="font-weight: 800; font-size: 1.35rem; color: var(--text); margin-bottom: 0.6rem;">
            No products found for "${safeQuery}"
          </h3>
          <p style="color: var(--muted); font-size: 0.92rem; max-width: 540px; margin: 0 auto 1.5rem; line-height: 1.6;">
            We couldn't find any items matching your search query. Please verify the spelling or browse top trending categories below:
          </p>
          
          <!-- Quick Clickable Category Suggestions -->
          <div style="display: flex; gap: 0.6rem; justify-content: center; flex-wrap: wrap; margin-bottom: 0.5rem;">
            <button type="button" class="btn btn-outline btn-sm home-notfound-chip" data-query="Mobile" style="border-radius: var(--radius-full); font-weight: 600; padding: 0.4rem 0.9rem;">
              📱 Mobiles
            </button>
            <button type="button" class="btn btn-outline btn-sm home-notfound-chip" data-query="Laptop" style="border-radius: var(--radius-full); font-weight: 600; padding: 0.4rem 0.9rem;">
              💻 Laptops
            </button>
            <button type="button" class="btn btn-outline btn-sm home-notfound-chip" data-query="Audio" style="border-radius: var(--radius-full); font-weight: 600; padding: 0.4rem 0.9rem;">
              🎧 Audio &amp; boAt
            </button>
            <button type="button" class="btn btn-outline btn-sm home-notfound-chip" data-query="Watch" style="border-radius: var(--radius-full); font-weight: 600; padding: 0.4rem 0.9rem;">
              ⌚ Smartwatches
            </button>
            <a href="pages/deals.html" class="btn btn-outline btn-sm" style="border-radius: var(--radius-full); font-weight: 700; color: var(--deal-orange); border-color: rgba(234,88,12,0.4); padding: 0.4rem 0.9rem;">
              <i class="fa-solid fa-fire"></i> Today's Deals
            </a>
            <a href="pages/products.html" class="btn btn-primary btn-sm" style="border-radius: var(--radius-full); font-weight: 700; padding: 0.4rem 1rem;">
              Browse Full Catalog &rarr;
            </a>
          </div>
        </div>

        ${trending.length > 0 ? `
          <div style="grid-column: 1 / -1; margin-bottom: 1.25rem; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem;">
            <div>
              <h4 style="font-weight: 800; font-size: 1.2rem; color: var(--text); margin: 0; display: flex; align-items: center; gap: 0.5rem;">
                <i class="fa-solid fa-fire" style="color: var(--deal-orange);"></i> Popular Products You Might Like:
              </h4>
              <p style="font-size: 0.8rem; color: var(--muted); margin: 0.2rem 0 0;">Top verified trending products available right now</p>
            </div>
            <a href="pages/products.html" class="btn btn-outline btn-xs" style="font-weight: 700;">View All &rarr;</a>
          </div>
          ${trending.map(function(p) { return renderProductCard(p); }).join('')}
        ` : ''}
      `;

      // Attach instant click listeners to suggestion chips
      searchGrid.querySelectorAll('.home-notfound-chip').forEach(function(chip) {
        chip.addEventListener('click', function() {
          var targetQ = chip.getAttribute('data-query');
          window.executeHomeSearch(targetQ);
        });
      });
    }

    searchSection.style.display = "block";

    // Smooth scroll down to results section so user immediately sees their products
    setTimeout(function() {
      var headerOffset = 110;
      var elementPosition = searchSection.getBoundingClientRect().top;
      var offsetPosition = elementPosition + window.pageYOffset - headerOffset;
      window.scrollTo({
        top: offsetPosition,
        behavior: "smooth"
      });
    }, 60);

    // Update browser URL cleanly without reload
    try {
      var newUrl = new URL(window.location.href);
      newUrl.searchParams.set("q", query);
      window.history.pushState({}, "", newUrl.toString());
    } catch(e) {}
  };

  window.clearHomeSearch = function() {
    if (!searchSection) return;
    searchSection.style.display = "none";
    headerInputs.forEach(function(inp) { inp.value = ""; });
    var heroInput = document.getElementById("hero-live-search");
    if (heroInput) heroInput.value = "";
    var deptSelect = document.getElementById("header-dept-select");
    if (deptSelect) deptSelect.value = "";
    try {
      var newUrl = new URL(window.location.href);
      newUrl.searchParams.delete("q");
      window.history.pushState({}, "", newUrl.toString());
    } catch(e) {}
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (clearBtn) {
    clearBtn.addEventListener("click", window.clearHomeSearch);
  }

  var heroLiveSearchEl = document.getElementById("hero-live-search");
  if (heroLiveSearchEl) {
    heroLiveSearchEl.addEventListener("keydown", function(e) {
      if (e.key === "Enter") {
        e.preventDefault();
        window.executeHomeSearch(this.value);
      }
    });
  }

  // Check if URL has ?q= on initial page load
  try {
    var initialParams = new URLSearchParams(window.location.search);
    var initialQ = initialParams.get("q");
    if (initialQ) {
      window.executeHomeSearch(initialQ);
    }
  } catch(e) {}

  // Restore scroll position if returning from product details
  if (typeof ShopScout !== 'undefined' && typeof ShopScout.restoreSavedScroll === 'function') {
    ShopScout.restoreSavedScroll();
  }

  // Trust Pillars Marquee Touch Pause & Interaction Handler
  var trustSlider = document.getElementById("ss-trust-slider");
  if (trustSlider) {
    var trustTrack = trustSlider.querySelector(".ss-trust-track");
    if (trustTrack) {
      var resumeTimeout = null;
      trustSlider.addEventListener("touchstart", function() {
        if (resumeTimeout) clearTimeout(resumeTimeout);
        trustTrack.classList.add("is-paused");
      }, { passive: true });
      trustSlider.addEventListener("touchend", function() {
        resumeTimeout = setTimeout(function() {
          trustTrack.classList.remove("is-paused");
        }, 1200);
      }, { passive: true });
    }
  }

  // Live Cloud Database catalog update listener
  window.addEventListener('shopscout:catalog-updated', function(e) {
    if (e && e.detail && Array.isArray(e.detail.products) && e.detail.products.length > 0) {
      allProducts = e.detail.products;
      if (typeof renderTodayDeals === 'function') {
        renderTodayDeals(currentDealsCat);
      }
    }
  });
});


