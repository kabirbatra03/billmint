export const categories = [
  'All',
  'Kurtis',
  'Sarees',
  'Sets',
  'Dupattas',
  'Shirts',
  'Other',
] as const;

export type Category = (typeof categories)[number];

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: Category;
  costPrice: number;
  sellingPrice: number;
  stockQty: number;
  sizes: string[];
  imageEmoji: string;
  lowStock: boolean;
}

export const products: Product[] = [
  {
    id: '1',
    name: 'Banarasi Silk Kurti',
    sku: 'ZFH-KUR-001',
    category: 'Kurtis',
    costPrice: 1200,
    sellingPrice: 2499,
    stockQty: 8,
    sizes: ['S', 'M', 'L', 'XL', 'XXL', '3XL'],
    imageEmoji: '👗',
    lowStock: true,
  },
  {
    id: '2',
    name: 'Cotton Printed Kurti',
    sku: 'ZFH-KUR-002',
    category: 'Kurtis',
    costPrice: 650,
    sellingPrice: 1299,
    stockQty: 5,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    imageEmoji: '👚',
    lowStock: true,
  },
  {
    id: '3',
    name: 'Banarasi Saree',
    sku: 'ZFH-SAR-001',
    category: 'Sarees',
    costPrice: 3500,
    sellingPrice: 5999,
    stockQty: 24,
    sizes: ['Free Size'],
    imageEmoji: '🥻',
    lowStock: false,
  },
  {
    id: '4',
    name: 'Chanderi Dupatta',
    sku: 'ZFH-DUP-001',
    category: 'Dupattas',
    costPrice: 450,
    sellingPrice: 899,
    stockQty: 32,
    sizes: ['Free Size'],
    imageEmoji: '🧣',
    lowStock: false,
  },
  {
    id: '5',
    name: 'Kurta Pyjama Set',
    sku: 'ZFH-SET-001',
    category: 'Sets',
    costPrice: 1800,
    sellingPrice: 3299,
    stockQty: 15,
    sizes: ['M', 'L', 'XL', 'XXL'],
    imageEmoji: '🧥',
    lowStock: false,
  },
  {
    id: '6',
    name: 'Linen Casual Shirt',
    sku: 'ZFH-SHI-001',
    category: 'Shirts',
    costPrice: 950,
    sellingPrice: 1899,
    stockQty: 12,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    imageEmoji: '👔',
    lowStock: false,
  },
];

export interface RecentInvoice {
  customerName: string;
  amount: number;
  status: 'paid' | 'sent';
  time: string;
}

export const recentInvoices: RecentInvoice[] = [
  { customerName: 'Priya Sharma', amount: 4200, status: 'paid', time: '10:30 AM' },
  { customerName: 'Rahul Verma', amount: 1850, status: 'sent', time: '9:15 AM' },
  { customerName: 'Ananya Gupta', amount: 5600, status: 'paid', time: 'Yesterday' },
  { customerName: 'Vikram Rao', amount: 2300, status: 'sent', time: 'Yesterday' },
];

export const lowStockItems = ['Banarasi Silk Kurti', 'Cotton Printed Kurti'];

export interface Customer {
  id: string;
  name: string;
  phone: string;
}

export const customers: Customer[] = [
  { id: 'cust-1', name: 'Priya Sharma', phone: '9876543210' },
  { id: 'cust-2', name: 'Anita Verma', phone: '9876543211' },
  { id: 'cust-3', name: 'Rohit Patel', phone: '9876543212' },
  { id: 'cust-4', name: 'Sneha Rao', phone: '9876543213' },
];

export function formatCurrency(amount: number) {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function calculateMargin(cost: number, sell: number) {
  return Math.round(((sell - cost) / sell) * 100);
}
