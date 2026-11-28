import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export type ProductCategory = 'Earrings' | 'Necklaces' | 'Rings' | 'Bracelets';

export interface StoredProduct {
  id: number;
  name: string;
  category: ProductCategory;
  price: number;
  material: string;
  weight: string;
  availability: string;
  image: string;
  description: string;
  details: string[];
  variants: string[];
  createdAt: string;
}

export interface OrderItem {
  productId: number;
  name: string;
  variant: string;
  unitPrice: number;
  quantity: number;
  image: string;
}

export type OrderStatus =
  | 'Confirmed'
  | 'Crafting'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export type PaymentStatus = 'Paid' | 'Test Paid' | 'COD Pending';

export interface StoredOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  email: string;
  phone: string;
  address: string;
  postalCode: string;
  paymentMethod: 'Online Payment' | 'Cash on Delivery';
  paymentStatus: PaymentStatus;
  paymentId: string | null;
  gatewayOrderId: string | null;
  orderStatus: OrderStatus;
  items: OrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  createdAt: string;
}

export interface StoredSubscriber {
  email: string;
  subscribedAt: string;
}

interface AuthStore {
  adminCredentialHash: string | null;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

const LEGACY_DB_FILE = path.resolve(DATA_DIR, 'ruhiraa-db.json');
const PRODUCTS_FILE = path.resolve(DATA_DIR, 'products.json');
const ORDERS_FILE = path.resolve(DATA_DIR, 'orders.json');
const SUBSCRIBERS_FILE = path.resolve(DATA_DIR, 'subscribers.json');
const AUTH_FILE = path.resolve(DATA_DIR, 'auth.json');

const SEED_PRODUCTS: StoredProduct[] = [
  {
    id: 1,
    name: 'Aurelia Sculpted Gold Drops',
    category: 'Earrings',
    price: 1299,
    material: '22k Gold Vermeil',
    weight: '6.4g pair',
    availability: 'In Stock',
    image: '/src/assets/images/product_gold_earrings_1795844743544.jpg',
    description:
      'Hand-forged organic teardrop earrings finished in warm satin 22k gold vermeil over recycled sterling silver. Balanced for effortless all-day movement.',
    details: [
      '2.5 micron 22k gold over 925 sterling silver',
      'Hypoallergenic articulated French wire hooks',
      'Hand-textured interior basin catches soft ambient light',
    ],
    variants: ['22k Satin Gold', '18k Brushed Gold'],
    createdAt: '2026-01-10T10:00:00.000Z',
  },
  {
    id: 2,
    name: 'Lumière Freshwater Pearl Pendant',
    category: 'Necklaces',
    price: 1899,
    material: '18k Gold & Pearl',
    weight: '4.8g total',
    availability: 'In Stock',
    image: '/src/assets/images/product_pearl_necklace_1795844745025.jpg',
    description:
      'A single luminous AAA-grade freshwater pearl suspended from a sculptural gold bail on a fine diamond-cut cable chain.',
    details: [
      '10mm natural ivory freshwater pearl',
      'Adjustable 16" to 18" 18k gold vermeil chain',
      'Secure spring-ring clasp with engraved RUHIRAA tag',
    ],
    variants: ['16" Collar Length', '18" Princess Length'],
    createdAt: '2026-01-12T10:00:00.000Z',
  },
  {
    id: 3,
    name: 'Solstice Solitaire Ring',
    category: 'Rings',
    price: 2499,
    material: '18k Brushed Gold',
    weight: '3.9g',
    availability: 'Signature Piece',
    image: '/src/assets/images/product_diamond_ring_1795844744908.jpg',
    description:
      'A brilliant round-cut lab-grown stone cradled in a low-profile six-prong crown atop a softly brushed matte gold band.',
    details: [
      '1.0ct D-color VVS1 ethical lab-grown brilliant cut',
      '18k brushed gold band with comfort-fit interior',
      'Individually inspected and hallmarked in our atelier',
    ],
    variants: ['Size 12 (US 6)', 'Size 14 (US 7)', 'Size 16 (US 8)'],
    createdAt: '2026-01-14T10:00:00.000Z',
  },
  {
    id: 4,
    name: 'Surya Hammered Cuff Set',
    category: 'Bracelets',
    price: 1599,
    material: '22k Hammered Gold',
    weight: '18.2g set',
    availability: 'In Stock',
    image: '/src/assets/images/product_gold_bracelet_1795844745877.jpg',
    description:
      'An architectural hand-hammered cuff paired with a delicate beaded station chain bracelet, crafted to be worn stacked or solo.',
    details: [
      'Includes sculpted cuff and matching 7" satellite chain',
      'Gently malleable cuff opening for tailored wrist fit',
      'Anti-tarnish atelier lacquer finish',
    ],
    variants: ['Small / Medium', 'Medium / Large'],
    createdAt: '2026-01-16T10:00:00.000Z',
  },
  {
    id: 5,
    name: 'Noor Baroque Pearl Hoops',
    category: 'Earrings',
    price: 1499,
    material: 'Baroque Pearl & Gold',
    weight: '8.1g pair',
    availability: 'Limited Batch',
    image: '/src/assets/images/product_pearl_earrings_1795844745717.jpg',
    description:
      'One-of-a-kind organic baroque pearls suspended inside brushed oval gold frames accented with micro-pavé crystal hinges.',
    details: [
      'Naturally formed baroque freshwater pearls',
      'Hand-brushed 18k gold oval silhouettes',
      'Lightweight hollow-core construction for comfortable wear',
    ],
    variants: ['Warm Ivory Pearl', 'Champagne Pearl'],
    createdAt: '2026-01-18T10:00:00.000Z',
  },
  {
    id: 6,
    name: 'Kavya Heritage Pearl Collar',
    category: 'Necklaces',
    price: 3499,
    material: '22k Gold & Pearl',
    weight: '34.5g',
    availability: 'Atelier Edition',
    image: '/src/assets/images/hero_ruhiraa_editorial_1795844745240.jpg',
    description:
      'Our flagship campaign collar sculpted in molten-textured 22k gold vermeil and bezel-set with a constellation of natural pearls.',
    details: [
      'Hand-cast molten collar silhouette',
      'Twelve individually bezel-set freshwater pearls',
      'Presented in a silk-lined cedar keepsake box',
    ],
    variants: ['Standard Collar (15.5")', 'Extended Collar (17")'],
    createdAt: '2026-01-20T10:00:00.000Z',
  },
];

function writeJsonAtomic(filePath: string, data: unknown): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = path.resolve(
    DATA_DIR,
    `${path.basename(filePath)}.${crypto.randomBytes(6).toString('hex')}.tmp`
  );
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, filePath);
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function ensureStoreInitialized(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  // Migrate legacy combined store if present and individual files don't exist yet
  if (fs.existsSync(LEGACY_DB_FILE) && !fs.existsSync(PRODUCTS_FILE)) {
    try {
      const legacy = JSON.parse(fs.readFileSync(LEGACY_DB_FILE, 'utf8')) as {
        products?: StoredProduct[];
        orders?: StoredOrder[];
        subscribers?: StoredSubscriber[];
        adminCredentialHash?: string | null;
      };
      writeJsonAtomic(
        PRODUCTS_FILE,
        Array.isArray(legacy.products) ? legacy.products : SEED_PRODUCTS
      );
      writeJsonAtomic(
        ORDERS_FILE,
        Array.isArray(legacy.orders) ? legacy.orders : []
      );
      writeJsonAtomic(
        SUBSCRIBERS_FILE,
        Array.isArray(legacy.subscribers) ? legacy.subscribers : []
      );
      writeJsonAtomic(AUTH_FILE, {
        adminCredentialHash:
          typeof legacy.adminCredentialHash === 'string'
            ? legacy.adminCredentialHash
            : null,
      } satisfies AuthStore);
      return;
    } catch {
      // Fall through to individual seed initialization
    }
  }

  if (!fs.existsSync(PRODUCTS_FILE)) {
    writeJsonAtomic(PRODUCTS_FILE, SEED_PRODUCTS);
  }
  if (!fs.existsSync(ORDERS_FILE)) {
    writeJsonAtomic(ORDERS_FILE, [] satisfies StoredOrder[]);
  }
  if (!fs.existsSync(SUBSCRIBERS_FILE)) {
    writeJsonAtomic(SUBSCRIBERS_FILE, [] satisfies StoredSubscriber[]);
  }
  if (!fs.existsSync(AUTH_FILE)) {
    writeJsonAtomic(AUTH_FILE, {
      adminCredentialHash: null,
    } satisfies AuthStore);
  }
}

ensureStoreInitialized();

export function listProducts(): StoredProduct[] {
  ensureStoreInitialized();
  const list = readJsonFile<StoredProduct[]>(PRODUCTS_FILE, SEED_PRODUCTS);
  return Array.isArray(list) ? list : SEED_PRODUCTS;
}

export function getProductById(id: number): StoredProduct | undefined {
  return listProducts().find((p) => p.id === id);
}

export function createProduct(
  input: Omit<StoredProduct, 'id' | 'createdAt'>
): StoredProduct {
  const products = listProducts();
  const maxId = products.reduce((max, p) => (p.id > max ? p.id : max), 0);
  const product: StoredProduct = {
    ...input,
    id: maxId + 1,
    createdAt: new Date().toISOString(),
  };
  writeJsonAtomic(PRODUCTS_FILE, [product, ...products]);
  return product;
}

export function updateProduct(
  id: number,
  patch: Partial<Omit<StoredProduct, 'id' | 'createdAt'>>
): StoredProduct | null {
  const products = listProducts();
  const idx = products.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  const updated: StoredProduct = {
    ...products[idx],
    ...patch,
    id,
  };
  products[idx] = updated;
  writeJsonAtomic(PRODUCTS_FILE, products);
  return updated;
}

export function deleteProduct(id: number): boolean {
  const products = listProducts();
  const next = products.filter((p) => p.id !== id);
  if (next.length === products.length) return false;
  writeJsonAtomic(PRODUCTS_FILE, next);
  return true;
}

export function listOrders(): StoredOrder[] {
  ensureStoreInitialized();
  const list = readJsonFile<StoredOrder[]>(ORDERS_FILE, []);
  return Array.isArray(list) ? list : [];
}

export function saveOrder(order: StoredOrder): StoredOrder {
  const orders = listOrders();
  writeJsonAtomic(ORDERS_FILE, [order, ...orders]);
  return order;
}

export function updateOrderStatus(
  orderId: string,
  orderStatus: OrderStatus
): StoredOrder | null {
  const orders = listOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx === -1) return null;
  orders[idx] = { ...orders[idx], orderStatus };
  writeJsonAtomic(ORDERS_FILE, orders);
  return orders[idx];
}

export function addSubscriber(email: string): StoredSubscriber {
  const subscribers = listSubscribers();
  const normalized = email.trim().toLowerCase();
  const existing = subscribers.find((s) => s.email === normalized);
  if (existing) return existing;
  const sub: StoredSubscriber = {
    email: normalized,
    subscribedAt: new Date().toISOString(),
  };
  writeJsonAtomic(SUBSCRIBERS_FILE, [sub, ...subscribers]);
  return sub;
}

export function listSubscribers(): StoredSubscriber[] {
  ensureStoreInitialized();
  const list = readJsonFile<StoredSubscriber[]>(SUBSCRIBERS_FILE, []);
  return Array.isArray(list) ? list : [];
}

export function getAdminCredentialHash(): string | null {
  ensureStoreInitialized();
  const auth = readJsonFile<AuthStore>(AUTH_FILE, {
    adminCredentialHash: null,
  });
  return typeof auth.adminCredentialHash === 'string'
    ? auth.adminCredentialHash
    : null;
}

export function claimAdminCredentialHash(hash: string): boolean {
  if (getAdminCredentialHash() !== null) {
    return false;
  }
  writeJsonAtomic(AUTH_FILE, {
    adminCredentialHash: hash,
  } satisfies AuthStore);
  return true;
}
