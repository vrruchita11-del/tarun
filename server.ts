import 'dotenv/config';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  UPLOADS_DIR,
  addSubscriber,
  claimAdminCredentialHash,
  createProduct,
  deleteProduct,
  getAdminCredentialHash,
  getProductById,
  listOrders,
  listProducts,
  listSubscribers,
  saveOrder,
  updateOrderStatus,
  updateProduct,
  type OrderItem,
  type OrderStatus,
  type ProductCategory,
  type StoredOrder,
} from './server/store.ts';

const PORT = Number(process.env.PORT || 3000);
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const IS_PROD =
  process.env.NODE_ENV === 'production' ||
  (process.env.NODE_ENV !== 'development' &&
    process.env.npm_lifecycle_event === 'start' &&
    fs.existsSync(path.join(DIST_DIR, 'index.html')));

// Ephemeral in-memory fallback for signing session/checkout tokens when env secret is unset
const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32);

function getSigningSecret(): Buffer {
  const envSecret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (envSecret) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  return EPHEMERAL_SIGNING_SECRET;
}

const VALID_CATEGORIES: ProductCategory[] = [
  'Earrings',
  'Necklaces',
  'Rings',
  'Bracelets',
];
const VALID_ORDER_STATUSES: OrderStatus[] = [
  'Confirmed',
  'Crafting',
  'Shipped',
  'Delivered',
  'Cancelled',
];

const FREE_SHIPPING_THRESHOLD = 2500;
const SHIPPING_FEE = 150;

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function signPayload(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedPayload<T>(token: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

interface AdminTokenPayload {
  role: 'admin';
  exp: number;
}

function requireAdminAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin authorization required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifySignedPayload<AdminTokenPayload>(token);
  if (!payload || payload.role !== 'admin' || payload.exp < Date.now()) {
    res.status(401).json({ error: 'Invalid or expired admin session.' });
    return;
  }
  next();
}

function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/uploads/')) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function getRazorpayCredentials(): {
  keyId: string;
  keySecret: string;
} | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (keyId && keySecret) {
    return { keyId, keySecret };
  }
  return null;
}

interface PendingCheckoutPayload {
  gatewayOrderId: string;
  mode: 'razorpay' | 'sandbox';
  customerName: string;
  email: string;
  phone: string;
  address: string;
  postalCode: string;
  items: OrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  exp: number;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '4mb' }));

  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Healthcheck for Hostinger / load balancers
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, status: 'healthy' });
  });

  // Public: Product catalog
  app.get('/api/products', (_req, res) => {
    res.json({ products: listProducts() });
  });

  // Public: Newsletter signup
  app.post('/api/newsletter', (req, res) => {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const subscriber = addSubscriber(email);
    res.status(201).json({ subscriber });
  });

  // Public: Payment gateway capability status (no secrets exposed)
  app.get('/api/payments/config', (_req, res) => {
    const razorpay = getRazorpayCredentials();
    res.json({
      mode: razorpay ? 'razorpay' : 'sandbox',
      razorpayKeyId: razorpay ? razorpay.keyId : null,
      currency: 'INR',
      freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
      shippingFee: SHIPPING_FEE,
    });
  });

  // Public: Create authoritative server-calculated order / Razorpay order
  app.post('/api/payments/create-order', async (req, res) => {
    const body = req.body ?? {};
    const customerName =
      typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const address =
      typeof body.address === 'string' ? body.address.trim() : '';
    const postalCode =
      typeof body.postalCode === 'string' ? body.postalCode.trim() : '';
    const paymentMethod =
      body.paymentMethod === 'Cash on Delivery'
        ? 'Cash on Delivery'
        : 'Online Payment';
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (!customerName || !email || !phone || !address || !postalCode) {
      res.status(400).json({ error: 'All delivery fields are required.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Invalid customer email address.' });
      return;
    }
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Shopping bag cannot be empty.' });
      return;
    }

    const orderItems: OrderItem[] = [];
    for (const raw of rawItems) {
      const productId = Number(raw?.productId);
      const quantity = Number(raw?.quantity);
      const variant =
        typeof raw?.variant === 'string' && raw.variant.trim()
          ? raw.variant.trim().slice(0, 80)
          : 'Standard';
      if (
        !Number.isInteger(productId) ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 25
      ) {
        res.status(400).json({ error: 'Invalid bag item or quantity.' });
        return;
      }
      const product = getProductById(productId);
      if (!product) {
        res.status(404).json({ error: `Product #${productId} not found.` });
        return;
      }
      orderItems.push({
        productId: product.id,
        name: product.name,
        variant,
        unitPrice: product.price,
        quantity,
        image: product.image,
      });
    }

    const subtotal = orderItems.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0
    );
    const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
    const total = subtotal + shipping;
    const amountPaise = Math.round(total * 100);

    if (paymentMethod === 'Cash on Delivery') {
      const orderNumber = `RUH-${Math.floor(100000 + Math.random() * 900000)}`;
      const saved = saveOrder({
        id: crypto.randomUUID(),
        orderNumber,
        customerName,
        email,
        phone,
        address,
        postalCode,
        paymentMethod: 'Cash on Delivery',
        paymentStatus: 'COD Pending',
        paymentId: null,
        gatewayOrderId: null,
        orderStatus: 'Confirmed',
        items: orderItems,
        subtotal,
        shipping,
        total,
        createdAt: new Date().toISOString(),
      });
      res.status(201).json({ mode: 'cod', order: saved });
      return;
    }

    const razorpay = getRazorpayCredentials();
    if (razorpay) {
      try {
        const authHeader = Buffer.from(
          `${razorpay.keyId}:${razorpay.keySecret}`
        ).toString('base64');
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountPaise,
            currency: 'INR',
            receipt: `ruhiraa_${Date.now()}`,
            notes: {
              customerName,
              email,
            },
          }),
        });

        if (!rzpRes.ok) {
          const errText = await rzpRes.text();
          res.status(502).json({
            error: `Payment gateway error: ${rzpRes.status} ${errText.slice(0, 140)}`,
          });
          return;
        }

        const rzpOrder = (await rzpRes.json()) as { id: string; amount: number };
        const pendingToken = signPayload({
          gatewayOrderId: rzpOrder.id,
          mode: 'razorpay',
          customerName,
          email,
          phone,
          address,
          postalCode,
          items: orderItems,
          subtotal,
          shipping,
          total,
          exp: Date.now() + 30 * 60 * 1000,
        } satisfies PendingCheckoutPayload);

        res.json({
          mode: 'razorpay',
          keyId: razorpay.keyId,
          gatewayOrderId: rzpOrder.id,
          amountPaise: rzpOrder.amount,
          currency: 'INR',
          pendingOrderToken: pendingToken,
        });
        return;
      } catch (err) {
        res.status(502).json({
          error:
            err instanceof Error
              ? err.message
              : 'Unable to reach Razorpay API.',
        });
        return;
      }
    }

    // Server-signed Sandbox payment mode when Razorpay keys aren't configured yet
    const sandboxOrderId = `order_test_${crypto.randomBytes(6).toString('hex')}`;
    const pendingToken = signPayload({
      gatewayOrderId: sandboxOrderId,
      mode: 'sandbox',
      customerName,
      email,
      phone,
      address,
      postalCode,
      items: orderItems,
      subtotal,
      shipping,
      total,
      exp: Date.now() + 30 * 60 * 1000,
    } satisfies PendingCheckoutPayload);

    res.json({
      mode: 'sandbox',
      keyId: null,
      gatewayOrderId: sandboxOrderId,
      amountPaise,
      currency: 'INR',
      pendingOrderToken: pendingToken,
    });
  });

  // Public: Verify payment signature and persist paid order
  app.post('/api/payments/verify', (req, res) => {
    const body = req.body ?? {};
    const pendingOrderToken =
      typeof body.pendingOrderToken === 'string' ? body.pendingOrderToken : '';
    const pending =
      verifySignedPayload<PendingCheckoutPayload>(pendingOrderToken);

    if (!pending || pending.exp < Date.now()) {
      res
        .status(400)
        .json({ error: 'Payment session expired or invalid. Please retry.' });
      return;
    }

    if (pending.mode === 'razorpay') {
      const razorpay = getRazorpayCredentials();
      const orderId =
        typeof body.razorpay_order_id === 'string'
          ? body.razorpay_order_id
          : '';
      const paymentId =
        typeof body.razorpay_payment_id === 'string'
          ? body.razorpay_payment_id
          : '';
      const signature =
        typeof body.razorpay_signature === 'string'
          ? body.razorpay_signature
          : '';

      if (!razorpay || orderId !== pending.gatewayOrderId || !paymentId || !signature) {
        res.status(400).json({ error: 'Missing payment verification fields.' });
        return;
      }

      const expectedSig = crypto
        .createHmac('sha256', razorpay.keySecret)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');

      if (!timingSafeCompareStrings(expectedSig, signature)) {
        res.status(400).json({ error: 'Invalid Razorpay payment signature.' });
        return;
      }

      const saved = saveOrder({
        id: crypto.randomUUID(),
        orderNumber: `RUH-${Math.floor(100000 + Math.random() * 900000)}`,
        customerName: pending.customerName,
        email: pending.email,
        phone: pending.phone,
        address: pending.address,
        postalCode: pending.postalCode,
        paymentMethod: 'Online Payment',
        paymentStatus: 'Paid',
        paymentId,
        gatewayOrderId: orderId,
        orderStatus: 'Confirmed',
        items: pending.items,
        subtotal: pending.subtotal,
        shipping: pending.shipping,
        total: pending.total,
        createdAt: new Date().toISOString(),
      });
      res.status(201).json({ order: saved });
      return;
    }

    // Sandbox verification
    const sandboxOrderId =
      typeof body.gatewayOrderId === 'string' ? body.gatewayOrderId : '';
    if (sandboxOrderId !== pending.gatewayOrderId) {
      res.status(400).json({ error: 'Sandbox order reference mismatch.' });
      return;
    }

    const paymentId = `pay_test_${crypto.randomBytes(6).toString('hex')}`;
    const saved = saveOrder({
      id: crypto.randomUUID(),
      orderNumber: `RUH-${Math.floor(100000 + Math.random() * 900000)}`,
      customerName: pending.customerName,
      email: pending.email,
      phone: pending.phone,
      address: pending.address,
      postalCode: pending.postalCode,
      paymentMethod: 'Online Payment',
      paymentStatus: 'Test Paid',
      paymentId,
      gatewayOrderId: sandboxOrderId,
      orderStatus: 'Confirmed',
      items: pending.items,
      subtotal: pending.subtotal,
      shipping: pending.shipping,
      total: pending.total,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ order: saved });
  });

  // Admin: Check whether first-run password setup is needed
  app.get('/api/admin/status', (_req, res) => {
    const envPasscode = process.env.RUHIRAA_ADMIN_PASSCODE?.trim();
    const claimedHash = getAdminCredentialHash();
    res.json({
      envConfigured: Boolean(envPasscode),
      needsSetup: !envPasscode && !claimedHash,
    });
  });

  // Admin: One-time first-run setup when env passcode is unset
  app.post('/api/admin/bootstrap', (req, res) => {
    const envPasscode = process.env.RUHIRAA_ADMIN_PASSCODE?.trim();
    if (envPasscode || getAdminCredentialHash()) {
      res.status(409).json({ error: 'Admin password is already configured.' });
      return;
    }
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8) {
      res
        .status(400)
        .json({ error: 'Admin password must be at least 8 characters.' });
      return;
    }
    const hash = hashPasswordScrypt(password);
    const claimed = claimAdminCredentialHash(hash);
    if (!claimed) {
      res.status(409).json({ error: 'Admin password is already configured.' });
      return;
    }
    const token = signPayload({
      role: 'admin',
      exp: Date.now() + 24 * 60 * 60 * 1000,
    } satisfies AdminTokenPayload);
    res.status(201).json({ token });
  });

  // Admin: Sign in
  app.post('/api/admin/login', (req, res) => {
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }

    const envPasscode = process.env.RUHIRAA_ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      if (!timingSafeCompareStrings(password, envPasscode)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
    } else {
      const storedHash = getAdminCredentialHash();
      if (!storedHash) {
        res
          .status(403)
          .json({ error: 'Admin password has not been initialized yet.' });
        return;
      }
      if (!verifyPasswordScrypt(password, storedHash)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
    }

    const token = signPayload({
      role: 'admin',
      exp: Date.now() + 24 * 60 * 60 * 1000,
    } satisfies AdminTokenPayload);
    res.json({ token });
  });

  // Admin: Upload product image (authenticated, validated magic bytes & size)
  app.post('/api/admin/upload-image', requireAdminAuth, (req, res) => {
    const dataUrl =
      typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(
      dataUrl
    );
    if (!match) {
      res.status(400).json({
        error: 'Upload must be a valid JPEG, PNG, or WebP image.',
      });
      return;
    }
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 2 * 1024 * 1024) {
      res.status(400).json({ error: 'Image must be 2 MB or smaller.' });
      return;
    }

    const filename = `product-${Date.now()}-${crypto
      .randomBytes(4)
      .toString('hex')}.${ext}`;
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }
    fs.writeFileSync(resolved, buffer);
    res.status(201).json({ imageUrl: `/uploads/${filename}` });
  });

  // Admin: Create product
  app.post('/api/products', requireAdminAuth, (req, res) => {
    const body = req.body ?? {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const category = body.category as ProductCategory;
    const price = Number(body.price);
    const material =
      typeof body.material === 'string' ? body.material.trim() : '';
    const weight = typeof body.weight === 'string' ? body.weight.trim() : '';
    const availability =
      typeof body.availability === 'string' && body.availability.trim()
        ? body.availability.trim()
        : 'In Stock';
    const image = typeof body.image === 'string' ? body.image.trim() : '';
    const description =
      typeof body.description === 'string' ? body.description.trim() : '';
    const details = Array.isArray(body.details)
      ? body.details
          .filter((d: unknown): d is string => typeof d === 'string')
          .map((d: string) => d.trim())
          .filter(Boolean)
      : [];
    const variants = Array.isArray(body.variants)
      ? body.variants
          .filter((v: unknown): v is string => typeof v === 'string')
          .map((v: string) => v.trim())
          .filter(Boolean)
      : [];

    if (!name || !VALID_CATEGORIES.includes(category)) {
      res
        .status(400)
        .json({ error: 'Product name and valid category are required.' });
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      res.status(400).json({ error: 'Price must be greater than zero.' });
      return;
    }
    if (!material || !description) {
      res
        .status(400)
        .json({ error: 'Material and description are required.' });
      return;
    }
    if (!isSafeImageUrl(image)) {
      res.status(400).json({
        error:
          'Image URL must be an uploaded asset, /src/assets/... path, or https:// URL.',
      });
      return;
    }

    const created = createProduct({
      name,
      category,
      price: Math.round(price),
      material,
      weight: weight || 'Handcrafted',
      availability,
      image,
      description,
      details:
        details.length > 0
          ? details
          : ['Hallmarked atelier finish', 'Delivered in cedar keepsake box'],
      variants: variants.length > 0 ? variants : ['Standard'],
    });
    res.status(201).json({ product: created });
  });

  // Admin: Update product
  app.patch('/api/products/:id', requireAdminAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const body = req.body ?? {};
    const patch: Record<string, unknown> = {};

    if (typeof body.name === 'string' && body.name.trim()) {
      patch.name = body.name.trim();
    }
    if (body.category !== undefined) {
      if (!VALID_CATEGORIES.includes(body.category)) {
        res.status(400).json({ error: 'Invalid product category.' });
        return;
      }
      patch.category = body.category;
    }
    if (body.price !== undefined) {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price <= 0) {
        res.status(400).json({ error: 'Price must be positive.' });
        return;
      }
      patch.price = Math.round(price);
    }
    if (typeof body.material === 'string' && body.material.trim()) {
      patch.material = body.material.trim();
    }
    if (typeof body.weight === 'string' && body.weight.trim()) {
      patch.weight = body.weight.trim();
    }
    if (typeof body.availability === 'string' && body.availability.trim()) {
      patch.availability = body.availability.trim();
    }
    if (typeof body.description === 'string' && body.description.trim()) {
      patch.description = body.description.trim();
    }
    if (typeof body.image === 'string') {
      if (!isSafeImageUrl(body.image)) {
        res.status(400).json({ error: 'Invalid image URL.' });
        return;
      }
      patch.image = body.image.trim();
    }

    const updated = updateProduct(id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ product: updated });
  });

  // Admin: Delete product
  app.delete('/api/products/:id', requireAdminAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const deleted = deleteProduct(id);
    if (!deleted) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // Admin: List orders & subscribers
  app.get('/api/admin/orders', requireAdminAuth, (_req, res) => {
    res.json({ orders: listOrders() });
  });

  app.patch('/api/admin/orders/:id', requireAdminAuth, (req, res) => {
    const orderStatus = req.body?.orderStatus as OrderStatus;
    if (!VALID_ORDER_STATUSES.includes(orderStatus)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }
    const updated = updateOrderStatus(String(req.params.id), orderStatus);
    if (!updated) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ order: updated });
  });

  app.get('/api/admin/subscribers', requireAdminAuth, (_req, res) => {
    res.json({ subscribers: listSubscribers() });
  });

  app.get('/api/admin/export-json', requireAdminAuth, (_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="ruhiraa-data-export.json"'
    );
    res.json({
      exportedAt: new Date().toISOString(),
      products: listProducts(),
      orders: listOrders(),
      subscribers: listSubscribers(),
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Frontend Vite dev middleware or static dist serving
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(DIST_DIR, {
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RUHIRAA server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RUHIRAA server:', err);
  process.exit(1);
});
