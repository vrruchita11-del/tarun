import { useEffect, useState, type FormEvent } from 'react';
import {
  X,
  Minus,
  Plus,
  Trash2,
  ArrowLeft,
  CheckCircle2,
  ShoppingBag,
  ShieldCheck,
  CreditCard,
} from 'lucide-react';
import type { JewelleryProduct } from '../data/products';
import { ResilientImage } from './ResilientImage';

export interface CartItem {
  product: JewelleryProduct;
  variant: string;
  quantity: number;
}

interface OrderConfirmation {
  orderNumber: string;
  customerName: string;
  email: string;
  address: string;
  postalCode: string;
  paymentMethod: string;
  paymentStatus: string;
  paymentId: string | null;
  total: number;
  items: {
    name: string;
    variant: string;
    unitPrice: number;
    quantity: number;
  }[];
}

interface PendingGatewaySession {
  mode: 'razorpay' | 'sandbox';
  keyId: string | null;
  gatewayOrderId: string;
  amountPaise: number;
  pendingOrderToken: string;
  customerName: string;
  email: string;
  phone: string;
}

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQuantity: (productId: number, variant: string, delta: number) => void;
  onRemoveItem: (productId: number, variant: string) => void;
  onClearCart: () => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (resp: { error?: { description?: string } }) => void) => void;
    };
  }
}

const FREE_SHIPPING_THRESHOLD = 2500;
const SHIPPING_FEE = 150;

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CartDrawer({
  isOpen,
  items,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
}: CartDrawerProps) {
  const [step, setStep] = useState<'bag' | 'checkout' | 'sandbox' | 'confirmed'>('bag');
  const [gatewayMode, setGatewayMode] = useState<'razorpay' | 'sandbox'>('sandbox');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<
    'Online Payment' | 'Cash on Delivery'
  >('Online Payment');
  const [sandboxChannel, setSandboxChannel] = useState<'UPI' | 'Card' | 'NetBanking'>('UPI');
  const [pendingSession, setPendingSession] = useState<PendingGatewaySession | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderConfirmation | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/payments/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.mode === 'razorpay' || data?.mode === 'sandbox') {
          setGatewayMode(data.mode);
        }
      })
      .catch(() => {
        // Keep default sandbox display if offline
      });
  }, [isOpen]);

  const subtotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const qualifiesFreeShipping =
    subtotal >= FREE_SHIPPING_THRESHOLD || subtotal === 0;
  const shipping = qualifiesFreeShipping ? 0 : SHIPPING_FEE;
  const total = subtotal + shipping;
  const remainingForFreeShipping = Math.max(
    0,
    FREE_SHIPPING_THRESHOLD - subtotal
  );

  const handleClose = () => {
    if (step === 'confirmed') {
      setStep('bag');
      setConfirmedOrder(null);
    }
    setErrorMessage(null);
    setPendingSession(null);
    onClose();
  };

  const resetAfterSuccess = (order: OrderConfirmation) => {
    setConfirmedOrder(order);
    onClearCart();
    setStep('confirmed');
    setPendingSession(null);
    setName('');
    setEmail('');
    setPhone('');
    setAddress('');
    setPostalCode('');
  };

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          address: address.trim(),
          postalCode: postalCode.trim(),
          paymentMethod,
          items: items.map((item) => ({
            productId: item.product.id,
            variant: item.variant,
            quantity: item.quantity,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setErrorMessage(data?.error || 'Unable to initiate checkout.');
        setIsSubmitting(false);
        return;
      }

      if (data.mode === 'cod' && data.order) {
        resetAfterSuccess(data.order);
        setIsSubmitting(false);
        return;
      }

      if (data.mode === 'razorpay') {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          setErrorMessage(
            'Unable to load Razorpay Checkout script. Please check your connection.'
          );
          setIsSubmitting(false);
          return;
        }

        const rzp = new window.Razorpay({
          key: data.keyId,
          amount: data.amountPaise,
          currency: data.currency || 'INR',
          name: 'RUHIRAA',
          description: 'Luxury Jewellery Atelier Order',
          order_id: data.gatewayOrderId,
          prefill: {
            name: name.trim(),
            email: email.trim(),
            contact: phone.trim(),
          },
          theme: {
            color: '#9A743B',
          },
          handler: async (rzpResponse: Record<string, string>) => {
            try {
              const verifyRes = await fetch('/api/payments/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  razorpay_order_id: rzpResponse.razorpay_order_id,
                  razorpay_payment_id: rzpResponse.razorpay_payment_id,
                  razorpay_signature: rzpResponse.razorpay_signature,
                  pendingOrderToken: data.pendingOrderToken,
                }),
              });
              const verifyData = await verifyRes.json();
              if (!verifyRes.ok) {
                setErrorMessage(
                  verifyData?.error || 'Payment signature verification failed.'
                );
                return;
              }
              resetAfterSuccess(verifyData.order);
            } catch {
              setErrorMessage('Error verifying payment. Please contact concierge.');
            } finally {
              setIsSubmitting(false);
            }
          },
          modal: {
            ondismiss: () => {
              setIsSubmitting(false);
            },
          },
        });

        rzp.on('payment.failed', (resp) => {
          setErrorMessage(
            resp?.error?.description || 'Payment authorization was declined.'
          );
          setIsSubmitting(false);
        });

        rzp.open();
        return;
      }

      // Sandbox test gateway step
      setPendingSession({
        mode: 'sandbox',
        keyId: null,
        gatewayOrderId: data.gatewayOrderId,
        amountPaise: data.amountPaise,
        pendingOrderToken: data.pendingOrderToken,
        customerName: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
      });
      setStep('sandbox');
      setIsSubmitting(false);
    } catch {
      setErrorMessage('Network error while connecting to checkout server.');
      setIsSubmitting(false);
    }
  };

  const handleSandboxAuthorize = async () => {
    if (!pendingSession) return;
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const verifyRes = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gatewayOrderId: pendingSession.gatewayOrderId,
          pendingOrderToken: pendingSession.pendingOrderToken,
        }),
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) {
        setErrorMessage(verifyData?.error || 'Sandbox verification failed.');
        setIsSubmitting(false);
        return;
      }
      resetAfterSuccess(verifyData.order);
    } catch {
      setErrorMessage('Network error while verifying test payment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1F1B16]/45 backdrop-blur-[1px]"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag"
    >
      <aside
        className="w-full max-w-md bg-[#FAF8F4] h-full shadow-2xl border-l border-[#E5DEC9] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#E5DEC9] bg-white">
          <div className="flex items-center gap-2.5">
            {(step === 'checkout' || step === 'sandbox') && (
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setStep(step === 'sandbox' ? 'checkout' : 'bag');
                }}
                aria-label="Back"
                className="p-1.5 text-[#635B50] hover:text-[#1F1B16] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="font-serif text-2xl text-[#1F1B16]">
              {step === 'bag' && 'Your Shopping Bag'}
              {step === 'checkout' && 'Delivery & Payment'}
              {step === 'sandbox' && 'Test Payment Gateway'}
              {step === 'confirmed' && 'Order Confirmed'}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close shopping bag"
            className="w-9 h-9 flex items-center justify-center text-[#635B50] hover:text-[#1F1B16] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {errorMessage && (
            <div className="mb-4 p-3.5 bg-[#FDF3F2] border border-[#E5B7B2] text-xs text-[#8C2B23]">
              {errorMessage}
            </div>
          )}

          {step === 'bag' && (
            <>
              {items.length > 0 && (
                <div className="mb-5 p-3.5 bg-[#F3EFE7] border border-[#E5DEC9] text-xs text-[#4A433A]">
                  {qualifiesFreeShipping ? (
                    <span>
                      Your order qualifies for complimentary insured courier
                      delivery.
                    </span>
                  ) : (
                    <span>
                      Add{' '}
                      <strong className="font-semibold text-[#1F1B16] tabular-nums">
                        ₹{remainingForFreeShipping.toLocaleString('en-IN')}
                      </strong>{' '}
                      more for complimentary insured shipping.
                    </span>
                  )}
                </div>
              )}

              {items.length === 0 ? (
                <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center py-12">
                  <ShoppingBag
                    className="w-10 h-10 text-[#9A743B]/60 mb-4"
                    strokeWidth={1.25}
                  />
                  <p className="font-serif text-2xl text-[#1F1B16] mb-2">
                    Your bag is empty
                  </p>
                  <p className="text-sm text-[#635B50] max-w-[26ch] mb-6">
                    Explore handcrafted 22k gold and freshwater pearl pieces from
                    our atelier.
                  </p>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="px-6 py-2.5 bg-[#1F1B16] text-white text-xs font-medium tracking-wider uppercase hover:bg-[#9A743B] transition-colors cursor-pointer"
                  >
                    Browse Collection
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-[#E5DEC9]">
                  {items.map((item) => (
                    <li
                      key={`${item.product.id}-${item.variant}`}
                      className="py-4 flex gap-4"
                    >
                      <div className="w-20 h-20 bg-[#F3EFE7] shrink-0 overflow-hidden">
                        <ResilientImage
                          src={item.product.image}
                          alt={item.product.name}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-serif text-lg text-[#1F1B16] leading-snug">
                              {item.product.name}
                            </h3>
                            <button
                              type="button"
                              onClick={() =>
                                onRemoveItem(item.product.id, item.variant)
                              }
                              aria-label={`Remove ${item.product.name}`}
                              className="p-1 text-[#635B50] hover:text-[#9A3B3B] transition-colors shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p className="text-xs text-[#635B50] mt-0.5">
                            {item.variant}
                          </p>
                        </div>

                        <div className="flex items-center justify-between mt-3">
                          <div className="inline-flex items-center border border-[#DDD5C7] bg-white">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateQuantity(
                                  item.product.id,
                                  item.variant,
                                  -1
                                )
                              }
                              aria-label="Decrease quantity"
                              className="w-8 h-8 flex items-center justify-center text-[#1F1B16] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-8 text-center text-xs font-medium tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateQuantity(
                                  item.product.id,
                                  item.variant,
                                  1
                                )
                              }
                              aria-label="Increase quantity"
                              className="w-8 h-8 flex items-center justify-center text-[#1F1B16] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <span className="text-sm font-semibold text-[#1F1B16] tabular-nums">
                            ₹
                            {(
                              item.product.price * item.quantity
                            ).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {step === 'checkout' && (
            <form
              id="ruhiraa-checkout-form"
              onSubmit={handleCheckoutSubmit}
              className="space-y-4"
            >
              <p className="text-xs text-[#635B50] leading-relaxed">
                Order totals are verified on the RUHIRAA server before payment
                authorization.
              </p>

              <div>
                <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ananya Sharma"
                  className="w-full px-3.5 py-2.5 bg-white border border-[#DDD5C7] text-sm text-[#1F1B16] focus:outline-none focus:border-[#9A743B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ananya@example.com"
                    className="w-full px-3.5 py-2.5 bg-white border border-[#DDD5C7] text-sm text-[#1F1B16] focus:outline-none focus:border-[#9A743B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98100 00000"
                    className="w-full px-3.5 py-2.5 bg-white border border-[#DDD5C7] text-sm text-[#1F1B16] focus:outline-none focus:border-[#9A743B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                  Street Address &amp; City
                </label>
                <textarea
                  required
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Apartment, Street, Locality, City"
                  className="w-full px-3.5 py-2.5 bg-white border border-[#DDD5C7] text-sm text-[#1F1B16] focus:outline-none focus:border-[#9A743B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                  Postal PIN Code
                </label>
                <input
                  type="text"
                  required
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="110001"
                  className="w-full px-3.5 py-2.5 bg-white border border-[#DDD5C7] text-sm text-[#1F1B16] focus:outline-none focus:border-[#9A743B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1F1B16] mb-1.5">
                  Payment Method
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['Online Payment', 'Cash on Delivery'] as const).map(
                    (method) => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPaymentMethod(method)}
                        className={`py-2.5 px-3 text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                          paymentMethod === method
                            ? 'bg-[#1F1B16] text-white border-[#1F1B16]'
                            : 'bg-white text-[#1F1B16] border-[#DDD5C7] hover:border-[#9A743B]'
                        }`}
                      >
                        {method}
                      </button>
                    )
                  )}
                </div>
                {paymentMethod === 'Online Payment' && (
                  <p className="text-[11px] text-[#635B50] mt-2 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#7C5C2B] shrink-0" />
                    <span>
                      {gatewayMode === 'razorpay'
                        ? 'Secured by Razorpay Checkout (UPI, Cards, NetBanking)'
                        : 'Running in Test Payment Mode (add Razorpay keys in Secrets for live charges)'}
                    </span>
                  </p>
                )}
              </div>
            </form>
          )}

          {step === 'sandbox' && pendingSession && (
            <div className="space-y-5">
              <div className="p-4 bg-[#F3EFE7] border border-[#E5DEC9]">
                <div className="flex items-center gap-2 text-xs font-medium text-[#7C5C2B] mb-1">
                  <CreditCard className="w-4 h-4" />
                  <span>Sandbox Payment Authorization</span>
                </div>
                <p className="font-serif text-2xl text-[#1F1B16] tabular-nums">
                  ₹{(pendingSession.amountPaise / 100).toLocaleString('en-IN')}
                </p>
                <p className="text-xs text-[#635B50] mt-1">
                  Gateway Ref: {pendingSession.gatewayOrderId}
                </p>
              </div>

              <div>
                <p className="text-xs font-medium text-[#1F1B16] mb-2">
                  Select Test Payment Channel
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(['UPI', 'Card', 'NetBanking'] as const).map((channel) => (
                    <button
                      key={channel}
                      type="button"
                      onClick={() => setSandboxChannel(channel)}
                      className={`py-2.5 text-xs font-medium border transition-colors cursor-pointer ${
                        sandboxChannel === channel
                          ? 'bg-[#1F1B16] text-white border-[#1F1B16]'
                          : 'bg-white text-[#1F1B16] border-[#DDD5C7] hover:border-[#9A743B]'
                      }`}
                    >
                      {channel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 bg-white border border-[#E5DEC9] text-xs text-[#4A433A] space-y-1.5">
                <p className="font-medium text-[#1F1B16]">
                  Test Payee: RUHIRAA Luxury Atelier
                </p>
                <p>Customer: {pendingSession.customerName}</p>
                <p>Channel: {sandboxChannel} (Simulated Authorization)</p>
              </div>
            </div>
          )}

          {step === 'confirmed' && confirmedOrder && (
            <div className="py-4 space-y-5">
              <div className="p-5 bg-[#F3EFE7] border border-[#E5DEC9]">
                <div className="flex items-center gap-2.5 text-[#2D5A3C] mb-2">
                  <CheckCircle2 className="w-5 h-5" />
                  <span className="text-xs font-semibold tracking-wider uppercase">
                    Order Confirmed — Preparing Dispatch
                  </span>
                </div>
                <p className="font-serif text-2xl text-[#1F1B16]">
                  Reference #{confirmedOrder.orderNumber}
                </p>
                <p className="text-xs text-[#635B50] mt-1">
                  Saved to atelier orders · {confirmedOrder.email}
                </p>
              </div>

              <div className="space-y-2 text-xs text-[#4A433A] border-b border-[#E5DEC9] pb-4">
                <div>
                  <span className="text-[#635B50]">Recipient: </span>
                  <span className="font-medium text-[#1F1B16]">
                    {confirmedOrder.customerName}
                  </span>
                </div>
                <div>
                  <span className="text-[#635B50]">Shipping to: </span>
                  <span>
                    {confirmedOrder.address}, PIN {confirmedOrder.postalCode}
                  </span>
                </div>
                <div>
                  <span className="text-[#635B50]">Payment: </span>
                  <span>
                    {confirmedOrder.paymentMethod} ({confirmedOrder.paymentStatus}
                    )
                  </span>
                </div>
                {confirmedOrder.paymentId && (
                  <div>
                    <span className="text-[#635B50]">Payment ID: </span>
                    <span className="font-mono">{confirmedOrder.paymentId}</span>
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#1F1B16]">
                  Atelier Receipt
                </p>
                {confirmedOrder.items.map((item, idx) => (
                  <div
                    key={`${item.name}-${item.variant}-${idx}`}
                    className="flex justify-between text-xs text-[#4A433A]"
                  >
                    <span>
                      {item.name} ({item.variant}) × {item.quantity}
                    </span>
                    <span className="tabular-nums font-medium text-[#1F1B16]">
                      ₹
                      {(item.unitPrice * item.quantity).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between text-sm font-semibold text-[#1F1B16] pt-3 border-t border-[#E5DEC9]">
                  <span>Total</span>
                  <span className="tabular-nums">
                    ₹{confirmedOrder.total.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {step === 'bag' && items.length > 0 && (
          <div className="p-6 bg-white border-t border-[#E5DEC9] space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#635B50]">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  ₹{subtotal.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between text-[#635B50]">
                <span>Insured Delivery</span>
                <span className="tabular-nums">
                  {shipping === 0 ? 'Complimentary' : `₹${shipping}`}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold text-[#1F1B16] pt-2 border-t border-[#EFE9DD]">
                <span>Total</span>
                <span className="tabular-nums">
                  ₹{total.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                setStep('checkout');
              }}
              className="w-full py-3.5 px-6 bg-[#9A743B] hover:bg-[#82602F] text-white text-xs font-semibold tracking-[0.14em] uppercase transition-colors cursor-pointer"
            >
              Proceed to Checkout
            </button>
          </div>
        )}

        {step === 'checkout' && (
          <div className="p-6 bg-white border-t border-[#E5DEC9] space-y-3">
            <div className="flex justify-between text-sm font-semibold text-[#1F1B16]">
              <span>Order Total</span>
              <span className="tabular-nums">
                ₹{total.toLocaleString('en-IN')}
              </span>
            </div>
            <button
              type="submit"
              form="ruhiraa-checkout-form"
              disabled={isSubmitting}
              className="w-full py-3.5 px-6 bg-[#1F1B16] hover:bg-[#9A743B] disabled:opacity-60 text-white text-xs font-semibold tracking-[0.14em] uppercase transition-colors cursor-pointer"
            >
              {isSubmitting
                ? 'Preparing Order...'
                : paymentMethod === 'Online Payment'
                ? 'Continue to Payment'
                : 'Place COD Order'}
            </button>
          </div>
        )}

        {step === 'sandbox' && pendingSession && (
          <div className="p-6 bg-white border-t border-[#E5DEC9]">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleSandboxAuthorize}
              className="w-full py-3.5 px-6 bg-[#9A743B] hover:bg-[#82602F] disabled:opacity-60 text-white text-xs font-semibold tracking-[0.14em] uppercase transition-colors cursor-pointer"
            >
              {isSubmitting
                ? 'Verifying Payment...'
                : `Authorize ₹${(
                    pendingSession.amountPaise / 100
                  ).toLocaleString('en-IN')} Payment`}
            </button>
          </div>
        )}

        {step === 'confirmed' && (
          <div className="p-6 bg-white border-t border-[#E5DEC9]">
            <button
              type="button"
              onClick={handleClose}
              className="w-full py-3.5 px-6 bg-[#1F1B16] hover:bg-[#9A743B] text-white text-xs font-semibold tracking-[0.14em] uppercase transition-colors cursor-pointer"
            >
              Continue Exploring
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
