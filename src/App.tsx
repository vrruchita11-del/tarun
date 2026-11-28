import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ShoppingBag,
  Search,
  Check,
  Menu,
  X,
  ArrowRight,
  Heart,
} from 'lucide-react';
import {
  CATEGORIES,
  HERO_CAMPAIGN_IMAGE,
  PRODUCTS as INITIAL_PRODUCTS,
  type JewelleryCategory,
  type JewelleryProduct,
} from './data/products';
import { ResilientImage } from './components/ResilientImage';
import { ProductModal } from './components/ProductModal';
import { CartDrawer, type CartItem } from './components/CartDrawer';
import { WishlistDrawer } from './components/WishlistDrawer';
import { AdminDashboard } from './components/AdminDashboard';

type SortOption = 'featured' | 'price-asc' | 'price-desc';

const STORAGE_KEY = 'ruhiraa_shopping_bag_v1';
const WISHLIST_STORAGE_KEY = 'ruhiraa_wishlist_v1';

export default function App() {
  const [products, setProducts] = useState<JewelleryProduct[]>(INITIAL_PRODUCTS);
  const [viewMode, setViewMode] = useState<'storefront' | 'admin'>('storefront');
  const [selectedCategory, setSelectedCategory] =
    useState<JewelleryCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [activeProduct, setActiveProduct] = useState<JewelleryProduct | null>(
    null
  );
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [justAddedId, setJustAddedId] = useState<number | null>(null);

  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSubscribed, setNewsletterSubscribed] = useState(false);
  const [newsletterError, setNewsletterError] = useState<string | null>(null);

  const fetchProducts = useCallback(async () => {
    try {
      const res = await fetch('/api/products');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.products)) {
        setProducts(data.products);
      }
    } catch {
      // Keep fallback seed products if API unreachable
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const [wishlistIds, setWishlistIds] = useState<number[]>(() => {
    try {
      const saved = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed)
        ? parsed.filter((id): id is number => typeof id === 'number')
        : [];
    } catch {
      return [];
    }
  });

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        WISHLIST_STORAGE_KEY,
        JSON.stringify(wishlistIds)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [wishlistIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  const wishlistProducts = useMemo(
    () => products.filter((product) => wishlistIds.includes(product.id)),
    [products, wishlistIds]
  );

  const toggleWishlist = (productId: number) => {
    setWishlistIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  };

  const totalBagCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const categoryCounts = useMemo(() => {
    const counts: Record<JewelleryCategory, number> = {
      All: products.length,
      Earrings: 0,
      Necklaces: 0,
      Rings: 0,
      Bracelets: 0,
    };
    for (const p of products) {
      counts[p.category] += 1;
    }
    return counts;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = products.filter((product) => {
      const matchesCategory =
        selectedCategory === 'All' || product.category === selectedCategory;
      const matchesQuery =
        query === '' ||
        product.name.toLowerCase().includes(query) ||
        product.material.toLowerCase().includes(query) ||
        product.category.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [products, selectedCategory, searchQuery, sortBy]);

  const handleAddToBag = (product: JewelleryProduct, variant?: string) => {
    const chosenVariant = variant || product.variants[0] || 'Standard';
    setCart((prev) => {
      const idx = prev.findIndex(
        (item) =>
          item.product.id === product.id && item.variant === chosenVariant
      );
      if (idx > -1) {
        return prev.map((item, i) =>
          i === idx ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { product, variant: chosenVariant, quantity: 1 }];
    });
    setJustAddedId(product.id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === product.id ? null : curr));
    }, 1100);
  };

  const handleUpdateQuantity = (
    productId: number,
    variant: string,
    delta: number
  ) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId && item.variant === variant
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (productId: number, variant: string) => {
    setCart((prev) =>
      prev.filter(
        (item) => !(item.product.id === productId && item.variant === variant)
      )
    );
  };

  const handleClearCart = () => setCart([]);

  const handleNewsletterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setNewsletterError(null);
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newsletterEmail.trim() }),
      });
      if (!res.ok) {
        const data = await res.json();
        setNewsletterError(data?.error || 'Could not subscribe.');
        return;
      }
      setNewsletterSubscribed(true);
      setNewsletterEmail('');
    } catch {
      setNewsletterError('Network error while subscribing.');
    }
  };

  const handleCategoryNavClick = (category: JewelleryCategory) => {
    setSelectedCategory(category);
    setMobileMenuOpen(false);
    document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' });
  };

  if (viewMode === 'admin') {
    return (
      <AdminDashboard
        products={products}
        onRefreshProducts={fetchProducts}
        onBackToStorefront={() => setViewMode('storefront')}
      />
    );
  }

  const flagshipProduct = products.find((p) => p.id === 6) ?? products[0];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F4] text-[#1F1B16]">
      {/* Top Bar: Strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[#FAF8F4]/95 backdrop-blur-sm border-b border-[#E5DEC9]">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element wordmark */}
          <a
            href="#home"
            className="font-serif text-2xl sm:text-[28px] tracking-[0.22em] text-[#7C5C2B] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9A743B]"
          >
            RUHIRAA
          </a>

          {/* Zone 2: 5 concise single-line text navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[#4A433A]"
          >
            <a
              href="#home"
              className="hover:text-[#1F1B16] hover:underline underline-offset-4 decoration-[#9A743B] transition-colors whitespace-nowrap shrink-0"
            >
              Home
            </a>
            <a
              href="#shop"
              className="hover:text-[#1F1B16] hover:underline underline-offset-4 decoration-[#9A743B] transition-colors whitespace-nowrap shrink-0"
            >
              Collection
            </a>
            <button
              type="button"
              onClick={() => setIsWishlistOpen(true)}
              className="hover:text-[#1F1B16] hover:underline underline-offset-4 decoration-[#9A743B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Wishlist
              {wishlistIds.length > 0 && (
                <span className="ml-1 text-[#7C5C2B] tabular-nums">
                  ({wishlistIds.length})
                </span>
              )}
            </button>
            <a
              href="#about"
              className="hover:text-[#1F1B16] hover:underline underline-offset-4 decoration-[#9A743B] transition-colors whitespace-nowrap shrink-0"
            >
              Our Story
            </a>
            <a
              href="#contact"
              className="hover:text-[#1F1B16] hover:underline underline-offset-4 decoration-[#9A743B] transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#1F1B16] hover:bg-[#9A743B] text-[#FAF8F4] text-xs font-medium tracking-wider uppercase transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A743B]"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>
                Bag (<span className="tabular-nums">{totalBagCount}</span>)
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden w-10 h-10 flex items-center justify-center text-[#1F1B16] cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t border-[#E5DEC9] bg-[#FAF8F4] px-5 py-4 flex flex-col gap-3 text-sm font-medium text-[#1F1B16]"
          >
            <a
              href="#home"
              onClick={() => setMobileMenuOpen(false)}
              className="py-1.5"
            >
              Home
            </a>
            <a
              href="#shop"
              onClick={() => setMobileMenuOpen(false)}
              className="py-1.5"
            >
              Collection
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setIsWishlistOpen(true);
              }}
              className="py-1.5 text-left cursor-pointer"
            >
              Wishlist ({wishlistIds.length})
            </button>
            <a
              href="#about"
              onClick={() => setMobileMenuOpen(false)}
              className="py-1.5"
            >
              Our Story
            </a>
            <a
              href="#contact"
              onClick={() => setMobileMenuOpen(false)}
              className="py-1.5"
            >
              Contact
            </a>
          </nav>
        )}
      </header>

      <main className="flex-1">
        {/* Section 1: Storefront Hero */}
        <section id="home" className="bg-[#F3EFE7] border-b border-[#E5DEC9]">
          <div className="max-w-[1280px] mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-5 px-5 sm:px-8 lg:px-12 py-12 sm:py-16 lg:py-24 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#7C5C2B] tracking-[0.16em] uppercase mb-4">
                Atelier Collection 2026
              </p>

              <h1 className="font-serif text-[clamp(2.5rem,4.4vw,4.1rem)] leading-[1.08] text-[#1F1B16] mb-5 text-balance">
                Elegance That Speaks
              </h1>

              <p className="text-[15px] sm:text-base text-[#4A433A] leading-relaxed max-w-[44ch] mb-8">
                Discover timeless luxury jewellery sculpted in 22k gold vermeil and luminous freshwater pearls—thoughtfully crafted to celebrate grace, confidence, and quiet individuality.
              </p>

              <div className="flex flex-wrap items-center gap-5 mb-10">
                <a
                  href="#shop"
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 bg-[#9A743B] hover:bg-[#82602F] text-white text-xs font-semibold tracking-[0.14em] uppercase transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F1B16]"
                >
                  <span>Explore Collection</span>
                  <ArrowRight className="w-4 h-4" />
                </a>

                {flagshipProduct && (
                  <button
                    type="button"
                    onClick={() => setActiveProduct(flagshipProduct)}
                    className="text-xs font-medium text-[#1F1B16] hover:text-[#7C5C2B] underline underline-offset-4 decoration-[#C9BEA8] hover:decoration-[#7C5C2B] transition-colors whitespace-nowrap shrink-0 cursor-pointer py-2"
                  >
                    View Featured Collar
                  </button>
                )}
              </div>

              <div className="pt-6 border-t border-[#DFD7C8] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#635B50]">
                <span>Hallmarked 22k &amp; 18k Gold</span>
                <span aria-hidden="true">·</span>
                <span>Natural Freshwater Pearls</span>
                <span aria-hidden="true">·</span>
                <span>Insured Pan-India Delivery</span>
              </div>
            </div>

            <div className="lg:col-span-7 relative min-h-[320px] sm:min-h-[420px] lg:min-h-[560px] bg-[#E8E1D3]">
              <ResilientImage
                src={HERO_CAMPAIGN_IMAGE}
                alt="Sculpted 22k gold collar necklace set with luminous freshwater pearls on cream travertine"
                className="w-full h-full object-cover lg:absolute lg:inset-0"
              />
            </div>
          </div>
        </section>

        {/* Section 2: Categories & Exclusive Collection Grid */}
        <section
          id="shop"
          className="max-w-[1280px] mx-auto px-5 sm:px-8 py-14 sm:py-20"
        >
          <div
            id="categories"
            className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 mb-8 border-b border-[#E5DEC9]"
          >
            <div>
              <p className="text-xs text-[#7C5C2B] tracking-[0.16em] uppercase mb-2">
                Curated Pieces
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl text-[#1F1B16] text-balance">
                Our Exclusive Collection
              </h2>
            </div>

            {/* Search & Sort Controls */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#635B50] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search pieces or metals..."
                  aria-label="Search jewellery"
                  className="w-full sm:w-64 pl-10 pr-4 py-2.5 bg-white border border-[#DDD5C7] text-sm text-[#1F1B16] placeholder:text-[#8A8174] focus:outline-none focus:border-[#9A743B]"
                />
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort collection"
                className="px-3.5 py-2.5 bg-white border border-[#DDD5C7] text-sm text-[#1F1B16] focus:outline-none focus:border-[#9A743B] cursor-pointer"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
            </div>
          </div>

          {/* Interactive Category Filter Bar */}
          <div
            role="tablist"
            aria-label="Filter jewellery by category"
            className="flex flex-wrap items-center gap-2 mb-10"
          >
            {(['All', ...CATEGORIES] as JewelleryCategory[]).map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`px-4 py-2 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A743B] ${
                    active
                      ? 'bg-[#1F1B16] text-[#FAF8F4] border-[#1F1B16]'
                      : 'bg-white text-[#4A433A] border-[#DDD5C7] hover:border-[#9A743B] hover:text-[#1F1B16]'
                  }`}
                >
                  {category}{' '}
                  <span
                    className={`ml-1 tabular-nums ${
                      active ? 'text-[#D6C6AA]' : 'text-[#8A8174]'
                    }`}
                  >
                    ({categoryCounts[category]})
                  </span>
                </button>
              );
            })}
          </div>

          {/* 3-Column Product Grid */}
          {filteredProducts.length === 0 ? (
            <div className="py-16 text-center bg-[#F3EFE7] border border-[#E5DEC9]">
              <p className="font-serif text-2xl text-[#1F1B16] mb-2">
                No matching pieces found
              </p>
              <p className="text-sm text-[#635B50] mb-6">
                Try adjusting your search term or browse all jewellery categories.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setSearchQuery('');
                }}
                className="px-6 py-2.5 bg-[#1F1B16] text-white text-xs font-medium tracking-wider uppercase hover:bg-[#9A743B] transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
              {filteredProducts.map((product) => {
                const isJustAdded = justAddedId === product.id;
                const isWishlisted = wishlistIds.includes(product.id);
                return (
                  <article
                    key={product.id}
                    className="group bg-white border border-[#E7E0D3] flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="relative aspect-[4/3] bg-[#F3EFE7] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setActiveProduct(product)}
                        className="block w-full h-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A743B]"
                      >
                        <ResilientImage
                          src={product.image}
                          alt={product.name}
                          loading="lazy"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleWishlist(product.id)}
                        aria-label={
                          isWishlisted
                            ? `Remove ${product.name} from wishlist`
                            : `Add ${product.name} to wishlist`
                        }
                        aria-pressed={isWishlisted}
                        className="absolute top-3 right-3 w-10 h-10 flex items-center justify-center bg-[#FAF8F4]/90 backdrop-blur-[2px] border border-[#E5DEC9] text-[#4A433A] hover:text-[#9A743B] hover:border-[#9A743B] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A743B]"
                      >
                        <Heart
                          className={`w-4 h-4 transition-colors ${
                            isWishlisted
                              ? 'fill-[#9A743B] text-[#9A743B]'
                              : ''
                          }`}
                        />
                      </button>
                    </div>

                    <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-[#635B50] mb-1.5">
                          <span className="uppercase tracking-wider">
                            {product.category} · {product.material}
                          </span>
                          <span className="text-[#7C5C2B] whitespace-nowrap">
                            {product.availability}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setActiveProduct(product)}
                          className="text-left cursor-pointer group/title"
                        >
                          <h3 className="font-serif text-[22px] leading-snug text-[#1F1B16] group-hover/title:text-[#7C5C2B] transition-colors">
                            {product.name}
                          </h3>
                        </button>
                      </div>

                      <div className="pt-2 border-t border-[#F0EAE0] flex items-center justify-between gap-4">
                        <span className="text-[15px] font-semibold text-[#1F1B16] tabular-nums">
                          ₹{product.price.toLocaleString('en-IN')}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleAddToBag(product)}
                          className={`px-4 py-2.5 text-xs font-medium tracking-wider uppercase transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A743B] ${
                            isJustAdded
                              ? 'bg-[#9A743B] text-white'
                              : 'bg-[#1F1B16] hover:bg-[#9A743B] text-white'
                          }`}
                        >
                          {isJustAdded ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Added</span>
                            </>
                          ) : (
                            <span>Add to Bag</span>
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 3: Craftsmanship & Story */}
        <section
          id="about"
          className="bg-[#F3EFE7] border-y border-[#E5DEC9] py-16 sm:py-24"
        >
          <div className="max-w-[1280px] mx-auto px-5 sm:px-8">
            <div className="max-w-2xl mx-auto text-center mb-12">
              <p className="text-xs text-[#7C5C2B] tracking-[0.16em] uppercase mb-3">
                Craftsmanship &amp; Provenance
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl text-[#1F1B16] mb-5 text-balance">
                The Art of RUHIRAA
              </h2>
              <p className="text-[15px] sm:text-base text-[#4A433A] leading-relaxed">
                At RUHIRAA, jewellery is more than adornment—it is an heirloom of beauty, confidence, and individuality. Each design is shaped by master goldsmiths using recycled precious metals and hand-matched natural pearls.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
              <div className="bg-[#FAF8F4] border border-[#E5DEC9] p-6 sm:p-8">
                <p className="text-xs text-[#7C5C2B] font-medium mb-2">
                  01. Material Integrity
                </p>
                <h3 className="font-serif text-2xl text-[#1F1B16] mb-2.5">
                  BIS Hallmarked Gold
                </h3>
                <p className="text-sm text-[#4A433A] leading-relaxed">
                  Thick 2.5-micron 22k gold vermeil and solid 18k brushed gold crafted over recycled sterling silver for lasting warmth.
                </p>
              </div>

              <div className="bg-[#FAF8F4] border border-[#E5DEC9] p-6 sm:p-8">
                <p className="text-xs text-[#7C5C2B] font-medium mb-2">
                  02. Atelier Selection
                </p>
                <h3 className="font-serif text-2xl text-[#1F1B16] mb-2.5">
                  Hand-Matched Stones
                </h3>
                <p className="text-sm text-[#4A433A] leading-relaxed">
                  Every AAA freshwater pearl and D-color VVS1 lab-grown diamond is individually graded for natural lustre and optical fire.
                </p>
              </div>

              <div className="bg-[#FAF8F4] border border-[#E5DEC9] p-6 sm:p-8">
                <p className="text-xs text-[#7C5C2B] font-medium mb-2">
                  03. Lifetime Care
                </p>
                <h3 className="font-serif text-2xl text-[#1F1B16] mb-2.5">
                  Insured &amp; Guaranteed
                </h3>
                <p className="text-sm text-[#4A433A] leading-relaxed">
                  Delivered in cedar keepsake boxes with 14-day insured returns and complimentary annual atelier re-polishing.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Newsletter Dispatch */}
        <section className="bg-[#1F1B16] text-[#FAF8F4] py-16 sm:py-20">
          <div className="max-w-[1280px] mx-auto px-5 sm:px-8 text-center">
            <p className="text-xs text-[#D4B47C] tracking-[0.16em] uppercase mb-3">
              Private Preview
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl text-[#FAF8F4] tracking-[0.01em] mb-3 text-balance">
              Join The RUHIRAA World
            </h2>
            <p className="text-sm sm:text-[15px] text-[#CFC7BA] max-w-md mx-auto mb-8 leading-relaxed">
              Receive early invitations to seasonal releases, atelier previews, and bespoke gifting collections.
            </p>

            {newsletterSubscribed ? (
              <div className="inline-flex items-center gap-2.5 px-5 py-3 bg-[#2B261F] border border-[#9A743B]/50 text-sm text-[#FAF8F4]">
                <Check className="w-4 h-4 text-[#D4B47C]" />
                <span>
                  Welcome to the RUHIRAA Private List. Your invitation is on its way.
                </span>
              </div>
            ) : (
              <form
                onSubmit={handleNewsletterSubmit}
                className="max-w-md mx-auto flex flex-col sm:flex-row gap-3"
              >
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="Enter your email address"
                  aria-label="Email address for RUHIRAA newsletter"
                  className="flex-1 px-4 py-3.5 bg-[#2B261F] border border-[#473F34] text-sm text-[#FAF8F4] placeholder:text-[#9E9484] focus:outline-none focus:border-[#D4B47C]"
                />
                <button
                  type="submit"
                  className="px-7 py-3.5 bg-[#9A743B] hover:bg-[#B0884C] text-white text-xs font-semibold tracking-[0.14em] uppercase transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Subscribe
                </button>
              </form>
            )}
            {newsletterError && (
              <p className="text-xs text-[#F2B8B5] mt-3">{newsletterError}</p>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer
        id="contact"
        className="bg-[#171410] text-[#CFC7BA] border-t border-[#2D2821] py-12"
      >
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 flex flex-col md:flex-row items-center justify-between gap-6 text-center md:text-left">
          <div>
            <p className="font-serif text-2xl tracking-[0.22em] text-[#D4B47C] mb-1">
              RUHIRAA
            </p>
            <p className="text-xs text-[#9E9484]">
              Timeless Elegance. Beautifully Yours.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-[#CFC7BA]">
            {CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => handleCategoryNavClick(category)}
                className="hover:text-[#D4B47C] transition-colors cursor-pointer"
              >
                {category}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setViewMode('admin');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-[#D4B47C] hover:underline underline-offset-4 cursor-pointer"
            >
              Atelier Admin
            </button>
          </div>

          <div className="text-xs text-[#9E9484] space-y-1">
            <p>
              Concierge:{' '}
              <a
                href="mailto:hello@ruhiraa.store"
                className="text-[#FAF8F4] hover:text-[#D4B47C] transition-colors"
              >
                hello@ruhiraa.store
              </a>
            </p>
            <p>© 2026 RUHIRAA. All Rights Reserved.</p>
          </div>
        </div>
      </footer>

      <ProductModal
        product={activeProduct}
        isWishlisted={
          activeProduct ? wishlistIds.includes(activeProduct.id) : false
        }
        onToggleWishlist={toggleWishlist}
        onClose={() => setActiveProduct(null)}
        onAddToBag={handleAddToBag}
      />

      <WishlistDrawer
        isOpen={isWishlistOpen}
        items={wishlistProducts}
        onClose={() => setIsWishlistOpen(false)}
        onRemoveFromWishlist={toggleWishlist}
        onAddToBag={(product) => handleAddToBag(product)}
        onInspectProduct={(product) => setActiveProduct(product)}
      />

      <CartDrawer
        isOpen={isCartOpen}
        items={cart}
        onClose={() => setIsCartOpen(false)}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
      />
    </div>
  );
}
