import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type JewelleryCategory = 'Earrings' | 'Necklaces' | 'Rings' | 'Bracelets';

export interface ProductRecord {
  id: number;
  name: string;
  category: JewelleryCategory;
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

export interface OrderItemRecord {
  productId: number;
  name: string;
  variant: string;
  unitPrice: number;
  quantity: number;
  image: string;
}

export interface OrderRecord {
  id: number;
  orderNumber: string;
  customerName: string;
  email: string;
  phone: string;
  address: string;
  postalCode: string;
  paymentMethod: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  subtotal: number;
  shipping: number;
  total: number;
  items: OrderItemRecord[];
  createdAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'ruhiraa.db'));

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    price INTEGER NOT NULL,
    material TEXT NOT NULL,
    weight TEXT NOT NULL,
    availability TEXT NOT NULL,
    image TEXT NOT NULL,
    description TEXT NOT NULL,
    details_json TEXT NOT NULL,
    variants_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_number TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    address TEXT NOT NULL,
    postal_code TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    payment_status TEXT NOT NULL,
    fulfillment_status TEXT NOT NULL,
    razorpay_order_id TEXT,
    razorpay_payment_id TEXT,
    subtotal INTEGER NOT NULL,
    shipping INTEGER NOT NULL,
    total INTEGER NOT NULL,
    items_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS newsletter_subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS admin_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

const INITIAL_PRODUCTS: Array<Omit<ProductRecord, 'id' | 'createdAt'>> = [
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
];

function seedInitialProducts() {
  const row = db
    .prepare('SELECT COUNT(*) AS count FROM products')
    .get() as { count: number };
  if (row.count > 0) return;

  const insert = db.prepare(`
    INSERT INTO products (
      name, category, price, material, weight, availability, image, description, details_json, variants_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const item of INITIAL_PRODUCTS) {
    insert.run(
      item.name,
      item.category,
      item.price,
      item.material,
      item.weight,
      item.availability,
      item.image,
      item.description,
      JSON.stringify(item.details),
      JSON.stringify(item.variants)
    );
  }
}

seedInitialProducts();

function safeJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string')
      : [];
  } catch {
    return [];
  }
}

function safeOrderItems(raw: string): OrderItemRecord[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OrderItemRecord[]) : [];
  } catch {
    return [];
  }
}

export function mapProductRow(row: Record<string, unknown>): ProductRecord {
  return {
    id: Number(row.id),
    name: String(row.name),
    category: String(row.category) as JewelleryCategory,
    price: Number(row.price),
    material: String(row.material),
    weight: String(row.weight),
    availability: String(row.availability),
    image: String(row.image),
    description: String(row.description),
    details: safeJsonArray(String(row.details_json)),
    variants: safeJsonArray(String(row.variants_json)),
    createdAt: String(row.created_at),
  };
}

export function mapOrderRow(row: Record<string, unknown>): OrderRecord {
  return {
    id: Number(row.id),
    orderNumber: String(row.order_number),
    customerName: String(row.customer_name),
    email: String(row.email),
    phone: String(row.phone),
    address: String(row.address),
    postalCode: String(row.postal_code),
    paymentMethod: String(row.payment_method),
    paymentStatus: String(row.payment_status),
    fulfillmentStatus: String(row.fulfillment_status),
    razorpayOrderId: row.razorpay_order_id ? String(row.razorpay_order_id) : null,
    razorpayPaymentId: row.razorpay_payment_id
      ? String(row.razorpay_payment_id)
      : null,
    subtotal: Number(row.subtotal),
    shipping: Number(row.shipping),
    total: Number(row.total),
    items: safeOrderItems(String(row.items_json)),
    createdAt: String(row.created_at),
  };
}

export function getAllProducts(): ProductRecord[] {
  const rows = db
    .prepare('SELECT * FROM products ORDER BY id DESC')
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapProductRow);
}

export function getProductById(id: number): ProductRecord | null {
  const row = db
    .prepare('SELECT * FROM products WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  return row ? mapProductRow(row) : null;
}

export function getSetting(key: string): string | null {
  const row = db
    .prepare('SELECT value FROM admin_settings WHERE key = ?')
    .get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setSettingIfAbsent(key: string, value: string): boolean {
  const res = db
    .prepare('INSERT OR IGNORE INTO admin_settings (key, value) VALUES (?, ?)')
    .run(key, value);
  return res.changes > 0;
}
