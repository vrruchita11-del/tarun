import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Package,
  ShoppingBag,
  CreditCard,
  Upload,
  Lock,
  LogOut,
  CheckCircle2,
  Pencil,
  Download,
} from 'lucide-react';
import {
  CATEGORIES,
  type JewelleryProduct,
} from '../data/products';
import { ResilientImage } from './ResilientImage';

type AdminTab = 'products' | 'orders' | 'gateway';

type OrderStatus =
  | 'Confirmed'
  | 'Crafting'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

interface AdminOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  email: string;
  phone: string;
  address: string;
  postalCode: string;
  paymentMethod: string;
  paymentStatus: string;
  paymentId: string | null;
  orderStatus: OrderStatus;
  items: {
    name: string;
    variant: string;
    unitPrice: number;
    quantity: number;
  }[];
  total: number;
  createdAt: string;
}

interface AdminSubscriber {
  email: string;
  subscribedAt: string;
}

interface AdminDashboardProps {
  products: JewelleryProduct[];
  onRefreshProducts: () => Promise<void>;
  onBackToStorefront: () => void;
}

const STUDIO_IMAGE_PRESETS = [
  {
    label: 'Gold Drops',
    url: '/src/assets/images/product_gold_earrings_1795844743544.jpg',
  },
  {
    label: 'Pearl Pendant',
    url: '/src/assets/images/product_pearl_necklace_1795844745025.jpg',
  },
  {
    label: 'Solitaire Ring',
    url: '/src/assets/images/product_diamond_ring_1795844744908.jpg',
  },
  {
    label: 'Hammered Cuff',
    url: '/src/assets/images/product_gold_bracelet_1795844745877.jpg',
  },
  {
    label: 'Baroque Hoops',
    url: '/src/assets/images/product_pearl_earrings_1795844745717.jpg',
  },
  {
    label: 'Heritage Collar',
    url: '/src/assets/images/hero_ruhiraa_editorial_1795844745240.jpg',
  },
];

export function AdminDashboard({
  products,
  onRefreshProducts,
  onBackToStorefront,
}: AdminDashboardProps) {
  // Bearer token kept strictly in React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [needsSetup, setNeedsSetup] = useState<boolean>(false);
  const [statusLoading, setStatusLoading] = useState<boolean>(true);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('products');
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [subscribers, setSubscribers] = useState<AdminSubscriber[]>([]);
  const [gatewayMode, setGatewayMode] = useState<'razorpay' | 'sandbox'>('sandbox');
  const [gatewayKeyId, setGatewayKeyId] = useState<string | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);

  // Add / Edit Product form state
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] =
    useState<(typeof CATEGORIES)[number]>('Earrings');
  const [formPrice, setFormPrice] = useState('');
  const [formMaterial, setFormMaterial] = useState('');
  const [formWeight, setFormWeight] = useState('');
  const [formAvailability, setFormAvailability] = useState('In Stock');
  const [formImage, setFormImage] = useState(STUDIO_IMAGE_PRESETS[0].url);
  const [formDescription, setFormDescription] = useState('');
  const [formDetails, setFormDetails] = useState('');
  const [formVariants, setFormVariants] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [formFeedback, setFormFeedback] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/status')
      .then((res) => res.json())
      .then((data) => {
        setNeedsSetup(Boolean(data?.needsSetup));
      })
      .catch(() => {
        setAuthError('Unable to reach server.');
      })
      .finally(() => setStatusLoading(false));
  }, []);

  const fetchAdminData = useCallback(async (token: string) => {
    try {
      const [ordersRes, subsRes, payRes] = await Promise.all([
        fetch('/api/admin/orders', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/admin/subscribers', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/payments/config'),
      ]);

      if (ordersRes.status === 401 || subsRes.status === 401) {
        setAdminToken(null);
        setAuthError('Session expired. Please sign in again.');
        return;
      }

      const [ordersData, subsData, payData] = await Promise.all([
        ordersRes.json(),
        subsRes.json(),
        payRes.json(),
      ]);

      if (Array.isArray(ordersData?.orders)) setOrders(ordersData.orders);
      if (Array.isArray(subsData?.subscribers))
        setSubscribers(subsData.subscribers);
      if (payData?.mode === 'razorpay' || payData?.mode === 'sandbox') {
        setGatewayMode(payData.mode);
        setGatewayKeyId(payData.razorpayKeyId ?? null);
      }
    } catch {
      setDataError('Failed to load orders and gateway status.');
    }
  }, []);

  useEffect(() => {
    if (adminToken) {
      fetchAdminData(adminToken);
    }
  }, [adminToken, fetchAdminData]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (needsSetup && passcodeInput !== confirmPasscodeInput) {
      setAuthError('Passcodes do not match.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const endpoint = needsSetup
        ? '/api/admin/bootstrap'
        : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passcodeInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data?.error || 'Authentication failed.');
        setAuthSubmitting(false);
        return;
      }
      setNeedsSetup(false);
      setPasscodeInput('');
      setConfirmPasscodeInput('');
      setAdminToken(data.token);
    } catch {
      setAuthError('Network error during authentication.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setFormName('');
    setFormCategory('Earrings');
    setFormPrice('');
    setFormMaterial('');
    setFormWeight('');
    setFormAvailability('In Stock');
    setFormImage(STUDIO_IMAGE_PRESETS[0].url);
    setFormDescription('');
    setFormDetails('');
    setFormVariants('');
    setFormFeedback(null);
  };

  const openEditForm = (product: JewelleryProduct) => {
    setEditingProductId(product.id);
    setFormName(product.name);
    setFormCategory(product.category);
    setFormPrice(String(product.price));
    setFormMaterial(product.material);
    setFormWeight(product.weight);
    setFormAvailability(product.availability);
    setFormImage(product.image);
    setFormDescription(product.description);
    setFormDetails(product.details.join('\n'));
    setFormVariants(product.variants.join(', '));
    setFormFeedback(null);
    setShowProductForm(true);
  };

  const handleImageFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !adminToken) return;
    if (file.size > 2 * 1024 * 1024) {
      setFormFeedback('Image must be 2 MB or smaller.');
      return;
    }

    setUploadingImage(true);
    setFormFeedback(null);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch('/api/admin/upload-image', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ dataUrl: reader.result }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFormFeedback(data?.error || 'Upload failed.');
        } else if (data?.imageUrl) {
          setFormImage(data.imageUrl);
        }
      } catch {
        setFormFeedback('Error uploading image.');
      } finally {
        setUploadingImage(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setSavingProduct(true);
    setFormFeedback(null);

    const detailsList = formDetails
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const variantsList = formVariants
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      name: formName.trim(),
      category: formCategory,
      price: Number(formPrice),
      material: formMaterial.trim(),
      weight: formWeight.trim(),
      availability: formAvailability.trim() || 'In Stock',
      image: formImage.trim(),
      description: formDescription.trim(),
      details: detailsList,
      variants: variantsList,
    };

    try {
      const url = editingProductId
        ? `/api/products/${editingProductId}`
        : '/api/products';
      const method = editingProductId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormFeedback(data?.error || 'Could not save product.');
        setSavingProduct(false);
        return;
      }

      await onRefreshProducts();
      resetProductForm();
      setShowProductForm(false);
    } catch {
      setFormFeedback('Network error while saving product.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (productId: number) => {
    if (!adminToken) return;
    setDataError(null);
    try {
      const res = await fetch(`/api/products/${productId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        const data = await res.json();
        setDataError(data?.error || 'Unable to delete product.');
        return;
      }
      await onRefreshProducts();
    } catch {
      setDataError('Network error while deleting product.');
    }
  };

  const handleOrderStatusChange = async (
    orderId: string,
    orderStatus: OrderStatus
  ) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ orderStatus }),
      });
      const data = await res.json();
      if (res.ok && data?.order) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? data.order : o))
        );
      }
    } catch {
      setDataError('Failed to update order status.');
    }
  };

  const handleExportJson = async () => {
    if (!adminToken) return;
    try {
      const res = await fetch('/api/admin/export-json', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        setDataError('Unable to export JSON data.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ruhiraa-data-export.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setDataError('Network error while exporting JSON.');
    }
  };

  if (statusLoading) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] flex items-center justify-center p-6">
        <p className="text-sm text-[#635B50]">Loading Atelier Admin...</p>
      </div>
    );
  }

  if (!adminToken) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] flex flex-col justify-center items-center px-5 py-12">
        <div className="w-full max-w-md bg-white border border-[#E5DEC9] p-8">
          <button
            type="button"
            onClick={onBackToStorefront}
            className="inline-flex items-center gap-1.5 text-xs text-[#635B50] hover:text-[#1F1B16] mb-6 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Storefront</span>
          </button>

          <div className="flex items-center gap-2 text-xs text-[#7C5C2B] tracking-[0.14em] uppercase mb-2">
            <Lock className="w-3.5 h-3.5" />
            <span>RUHIRAA Atelier CMS</span>
          </div>

          <h1 className="font-serif text-3xl text-[#1F1B16] mb-2">
            {needsSetup ? 'Claim Admin Passcode' : 'Atelier Admin Sign In'}
          </h1>
          <p className="text-xs text-[#635B50] leading-relaxed mb-6">
            {needsSetup
              ? 'Set your initial Atelier Admin passcode (minimum 8 characters) to manage products, orders, and payment settings.'
              : 'Enter your Atelier Admin passcode to add jewellery pieces and manage customer orders.'}
          </p>

          {authError && (
            <div className="mb-4 p-3 bg-[#FDF3F2] border border-[#E5B7B2] text-xs text-[#8C2B23]">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                {needsSetup ? 'Choose Admin Passcode' : 'Admin Passcode'}
              </label>
              <input
                type="password"
                required
                minLength={needsSetup ? 8 : 1}
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 bg-[#FAF8F4] border border-[#DDD5C7] text-sm text-[#1F1B16] focus:outline-none focus:border-[#9A743B]"
              />
            </div>

            {needsSetup && (
              <div>
                <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                  Confirm Passcode
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPasscodeInput}
                  onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 bg-[#FAF8F4] border border-[#DDD5C7] text-sm text-[#1F1B16] focus:outline-none focus:border-[#9A743B]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full py-3 bg-[#1F1B16] hover:bg-[#9A743B] disabled:opacity-60 text-white text-xs font-semibold tracking-[0.14em] uppercase transition-colors cursor-pointer"
            >
              {authSubmitting
                ? 'Verifying...'
                : needsSetup
                ? 'Save Passcode & Enter CMS'
                : 'Sign In to CMS'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const totalRevenue = orders
    .filter((o) => o.orderStatus !== 'Cancelled')
    .reduce((sum, o) => sum + o.total, 0);

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#1F1B16] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-[#E5DEC9] flex flex-col justify-between shrink-0">
        <div>
          <div className="px-6 py-5 border-b border-[#E5DEC9] flex items-center justify-between">
            <span className="font-serif text-2xl tracking-[0.2em] text-[#7C5C2B]">
              RUHIRAA
            </span>
          </div>

          <nav
            aria-label="Admin sections"
            className="p-3 flex lg:flex-col gap-1 overflow-x-auto"
          >
            <button
              type="button"
              onClick={() => setActiveTab('products')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'products'
                  ? 'bg-[#1F1B16] text-white'
                  : 'text-[#4A433A] hover:bg-[#F3EFE7]'
              }`}
            >
              <Package className="w-4 h-4" />
              <span>Products ({products.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'orders'
                  ? 'bg-[#1F1B16] text-white'
                  : 'text-[#4A433A] hover:bg-[#F3EFE7]'
              }`}
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Orders ({orders.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('gateway')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'gateway'
                  ? 'bg-[#1F1B16] text-white'
                  : 'text-[#4A433A] hover:bg-[#F3EFE7]'
              }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>Gateway &amp; List</span>
            </button>
          </nav>
        </div>

        <div className="hidden lg:block p-4 border-t border-[#E5DEC9] space-y-2">
          <button
            type="button"
            onClick={onBackToStorefront}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 border border-[#DDD5C7] text-xs font-medium text-[#1F1B16] hover:border-[#9A743B] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>View Storefront</span>
          </button>
          <button
            type="button"
            onClick={() => setAdminToken(null)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs text-[#635B50] hover:text-[#1F1B16] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-[#E5DEC9] px-6 py-4 flex items-center justify-between gap-4">
          <div className="text-xs text-[#635B50]">
            <span>Atelier Admin</span>
            <span className="mx-2">/</span>
            <span className="font-medium text-[#1F1B16]">
              {activeTab === 'products' && 'Catalog & Inventory'}
              {activeTab === 'orders' && 'Orders & Fulfillment'}
              {activeTab === 'gateway' && 'Payment Gateway & Subscribers'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToStorefront}
              className="lg:hidden px-3 py-1.5 border border-[#DDD5C7] text-xs font-medium text-[#1F1B16] whitespace-nowrap cursor-pointer"
            >
              Storefront
            </button>

            {activeTab === 'products' && (
              <button
                type="button"
                onClick={() => {
                  resetProductForm();
                  setShowProductForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#9A743B] hover:bg-[#82602F] text-white text-xs font-semibold tracking-wider uppercase transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Product</span>
              </button>
            )}
          </div>
        </header>

        <main className="p-6 max-w-6xl w-full space-y-6">
          {dataError && (
            <div className="p-3.5 bg-[#FDF3F2] border border-[#E5B7B2] text-xs text-[#8C2B23]">
              {dataError}
            </div>
          )}

          {/* Summary Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-[#E5DEC9] p-5">
              <p className="text-xs text-[#635B50] mb-1">Active Catalog</p>
              <p className="font-serif text-3xl text-[#1F1B16] tabular-nums">
                {products.length} Pieces
              </p>
            </div>
            <div className="bg-white border border-[#E5DEC9] p-5">
              <p className="text-xs text-[#635B50] mb-1">Recorded Orders</p>
              <p className="font-serif text-3xl text-[#1F1B16] tabular-nums">
                {orders.length}
              </p>
            </div>
            <div className="bg-white border border-[#E5DEC9] p-5">
              <p className="text-xs text-[#635B50] mb-1">Gross Order Value</p>
              <p className="font-serif text-3xl text-[#7C5C2B] tabular-nums">
                ₹{totalRevenue.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          {activeTab === 'products' && (
            <>
              {showProductForm && (
                <section className="bg-white border border-[#E5DEC9] p-6">
                  <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#EFE9DD]">
                    <h2 className="font-serif text-2xl text-[#1F1B16]">
                      {editingProductId
                        ? 'Edit Jewellery Piece'
                        : 'Add New Jewellery Piece'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setShowProductForm(false);
                        resetProductForm();
                      }}
                      className="text-xs text-[#635B50] hover:text-[#1F1B16] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  {formFeedback && (
                    <div className="mb-4 p-3 bg-[#FDF3F2] border border-[#E5B7B2] text-xs text-[#8C2B23]">
                      {formFeedback}
                    </div>
                  )}

                  <form onSubmit={handleSaveProduct} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                          Product Name
                        </label>
                        <input
                          type="text"
                          required
                          value={formName}
                          onChange={(e) => setFormName(e.target.value)}
                          placeholder="Zari Polki Choker"
                          className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#9A743B]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                          Category
                        </label>
                        <select
                          value={formCategory}
                          onChange={(e) =>
                            setFormCategory(
                              e.target.value as (typeof CATEGORIES)[number]
                            )
                          }
                          className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#9A743B]"
                        >
                          {CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                          Price (₹ INR)
                        </label>
                        <input
                          type="number"
                          required
                          min={1}
                          value={formPrice}
                          onChange={(e) => setFormPrice(e.target.value)}
                          placeholder="2999"
                          className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#DDD5C7] text-sm tabular-nums focus:outline-none focus:border-[#9A743B]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                          Metal / Material
                        </label>
                        <input
                          type="text"
                          required
                          value={formMaterial}
                          onChange={(e) => setFormMaterial(e.target.value)}
                          placeholder="22k Gold Vermeil"
                          className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#9A743B]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                          Weight
                        </label>
                        <input
                          type="text"
                          value={formWeight}
                          onChange={(e) => setFormWeight(e.target.value)}
                          placeholder="7.5g pair"
                          className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#9A743B]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                          Availability Label
                        </label>
                        <input
                          type="text"
                          value={formAvailability}
                          onChange={(e) => setFormAvailability(e.target.value)}
                          placeholder="In Stock"
                          className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#9A743B]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                        Product Image (Upload file, enter https:// URL, or pick
                        studio preset)
                      </label>
                      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                        <input
                          type="text"
                          required
                          value={formImage}
                          onChange={(e) => setFormImage(e.target.value)}
                          className="flex-1 px-3 py-2 bg-[#FAF8F4] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#9A743B]"
                        />
                        <label className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#F3EFE7] border border-[#DDD5C7] hover:border-[#9A743B] text-xs font-medium text-[#1F1B16] cursor-pointer whitespace-nowrap shrink-0">
                          <Upload className="w-3.5 h-3.5" />
                          <span>
                            {uploadingImage ? 'Uploading...' : 'Upload Photo'}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleImageFileUpload}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {STUDIO_IMAGE_PRESETS.map((preset) => (
                          <button
                            key={preset.url}
                            type="button"
                            onClick={() => setFormImage(preset.url)}
                            className={`px-2.5 py-1 text-[11px] border transition-colors cursor-pointer ${
                              formImage === preset.url
                                ? 'bg-[#1F1B16] text-white border-[#1F1B16]'
                                : 'bg-[#FAF8F4] text-[#4A433A] border-[#DDD5C7] hover:border-[#9A743B]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                        Description
                      </label>
                      <textarea
                        required
                        rows={2}
                        value={formDescription}
                        onChange={(e) => setFormDescription(e.target.value)}
                        placeholder="Describe craftsmanship, finish, and styling notes..."
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#9A743B]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                          Craftsmanship Details (one per line)
                        </label>
                        <textarea
                          rows={2}
                          value={formDetails}
                          onChange={(e) => setFormDetails(e.target.value)}
                          placeholder="2.5 micron 22k gold&#10;Delivered in cedar box"
                          className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#9A743B]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                          Finish / Size Variants (comma separated)
                        </label>
                        <input
                          type="text"
                          value={formVariants}
                          onChange={(e) => setFormVariants(e.target.value)}
                          placeholder="22k Satin Gold, 18k Brushed Gold"
                          className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#DDD5C7] text-sm focus:outline-none focus:border-[#9A743B]"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-2">
                      <button
                        type="submit"
                        disabled={savingProduct}
                        className="px-6 py-2.5 bg-[#9A743B] hover:bg-[#82602F] disabled:opacity-60 text-white text-xs font-semibold tracking-wider uppercase transition-colors cursor-pointer"
                      >
                        {savingProduct
                          ? 'Saving...'
                          : editingProductId
                          ? 'Update Piece'
                          : 'Publish to Storefront'}
                      </button>
                    </div>
                  </form>
                </section>
              )}

              <section className="bg-white border border-[#E5DEC9] overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5DEC9] text-[11px] uppercase tracking-wider text-[#635B50] bg-[#FAF8F4]">
                      <th className="py-3 px-4 font-medium">Piece</th>
                      <th className="py-3 px-4 font-medium">Category</th>
                      <th className="py-3 px-4 font-medium">Material</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">
                        Price
                      </th>
                      <th className="py-3 px-4 font-medium text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE9DD] text-sm">
                    {products.map((product) => (
                      <tr key={product.id} className="hover:bg-[#FAF8F4]/70">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-9 bg-[#F3EFE7] shrink-0 overflow-hidden">
                              <ResilientImage
                                src={product.image}
                                alt={product.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <span className="font-medium text-[#1F1B16]">
                              {product.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#635B50]">
                          {product.category}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#635B50]">
                          {product.material}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#7C5C2B]">
                          {product.availability}
                        </td>
                        <td className="py-3 px-4 text-right font-medium tabular-nums">
                          ₹{product.price.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditForm(product)}
                              aria-label={`Edit ${product.name}`}
                              className="p-1.5 text-[#635B50] hover:text-[#1F1B16] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(product.id)}
                              aria-label={`Delete ${product.name}`}
                              className="p-1.5 text-[#635B50] hover:text-[#9A3B3B] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </>
          )}

          {activeTab === 'orders' && (
            <section className="bg-white border border-[#E5DEC9] overflow-x-auto">
              {orders.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="font-serif text-2xl text-[#1F1B16] mb-1">
                    No customer orders yet
                  </p>
                  <p className="text-xs text-[#635B50]">
                    Orders placed through the storefront checkout appear here
                    immediately.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5DEC9] text-[11px] uppercase tracking-wider text-[#635B50] bg-[#FAF8F4]">
                      <th className="py-3 px-4 font-medium">Reference</th>
                      <th className="py-3 px-4 font-medium">Customer</th>
                      <th className="py-3 px-4 font-medium">Items</th>
                      <th className="py-3 px-4 font-medium">Payment</th>
                      <th className="py-3 px-4 font-medium text-right">
                        Total
                      </th>
                      <th className="py-3 px-4 font-medium">Fulfillment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE9DD] text-xs">
                    {orders.map((order) => (
                      <tr key={order.id} className="hover:bg-[#FAF8F4]/70">
                        <td className="py-3.5 px-4 font-mono text-[#1F1B16]">
                          {order.orderNumber}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-[#1F1B16]">
                            {order.customerName}
                          </div>
                          <div className="text-[#635B50]">{order.email}</div>
                        </td>
                        <td className="py-3.5 px-4 text-[#4A433A]">
                          {order.items
                            .map((i) => `${i.name} ×${i.quantity}`)
                            .join(', ')}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="text-[#1F1B16]">
                            {order.paymentMethod}
                          </span>
                          <span className="block text-[#7C5C2B]">
                            {order.paymentStatus}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-semibold tabular-nums">
                          ₹{order.total.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3.5 px-4">
                          <select
                            value={order.orderStatus}
                            onChange={(e) =>
                              handleOrderStatusChange(
                                order.id,
                                e.target.value as OrderStatus
                              )
                            }
                            className="px-2.5 py-1.5 bg-[#FAF8F4] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#9A743B]"
                          >
                            {(
                              [
                                'Confirmed',
                                'Crafting',
                                'Shipped',
                                'Delivered',
                                'Cancelled',
                              ] as OrderStatus[]
                            ).map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}

          {activeTab === 'gateway' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="bg-white border border-[#E5DEC9] p-6 space-y-4">
                <div className="flex items-center gap-2 text-xs text-[#7C5C2B] uppercase tracking-wider">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {gatewayMode === 'razorpay'
                      ? 'Razorpay Live / Test Gateway Connected'
                      : 'Sandbox Test Gateway Active'}
                  </span>
                </div>

                <h2 className="font-serif text-2xl text-[#1F1B16]">
                  Razorpay Payment Integration
                </h2>

                <p className="text-xs text-[#4A433A] leading-relaxed">
                  {gatewayMode === 'razorpay'
                    ? `Connected with Razorpay Key ID (${gatewayKeyId}). All online orders create server-side Razorpay orders and verify HMAC-SHA256 signatures before marking orders as Paid.`
                    : 'Checkout is currently running in server-signed Sandbox Test Mode so you can test online UPI, Card, and NetBanking flows end-to-end. To accept real payments via Razorpay, configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings -> Secrets.'}
                </p>

                <div className="p-4 bg-[#FAF8F4] border border-[#E5DEC9] text-xs text-[#4A433A] space-y-1.5">
                  <p className="font-medium text-[#1F1B16]">
                    Server Safeguards Active
                  </p>
                  <p>· Product prices &amp; shipping calculated strictly on server</p>
                  <p>· HMAC-SHA256 signature verification on /api/payments/verify</p>
                  <p>· Cash on Delivery (COD) supported out of the box</p>
                </div>

                <div className="pt-2 border-t border-[#EFE9DD] flex items-center justify-between gap-4">
                  <span className="text-xs text-[#635B50]">
                    Stored in <code className="font-mono">data/*.json</code>
                  </span>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#1F1B16] hover:bg-[#9A743B] text-white text-xs font-medium tracking-wider uppercase transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Data (.json)</span>
                  </button>
                </div>
              </section>

              <section className="bg-white border border-[#E5DEC9] p-6">
                <h2 className="font-serif text-2xl text-[#1F1B16] mb-4">
                  Newsletter Subscribers ({subscribers.length})
                </h2>

                {subscribers.length === 0 ? (
                  <p className="text-xs text-[#635B50]">
                    No newsletter subscribers yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#EFE9DD] text-xs">
                    {subscribers.map((sub) => (
                      <li
                        key={sub.email}
                        className="py-2.5 flex items-center justify-between"
                      >
                        <span className="text-[#1F1B16]">{sub.email}</span>
                        <span className="text-[#635B50] tabular-nums">
                          {new Date(sub.subscribedAt).toLocaleDateString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
