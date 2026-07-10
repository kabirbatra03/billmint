/** Static mock data for the BillMint UI mock. No persistence, no logic. */
import { colors } from '@/theme/tokens';

export const shop = {
  name: 'Zara Fashion House',
  owner: 'Arjun Mehta',
  plan: 'Free Plan',
  initial: 'A',
  date: 'Saturday, 28 June 2026',
  greeting: 'Good morning, Arjun 👋',
};

export const todayStats = {
  revenue: '₹24,800',
  orders: 12,
  itemsSold: 47,
  avgOrder: '₹2,067',
  changeLabel: '+18% vs yesterday',
};

export const inventoryStats = {
  totalSkus: 6,
  stockValue: '₹160k',
  lowStock: 2,
};

export type Product = {
  id: string;
  name: string;
  code: string;
  category: string;
  sizes?: string[];
  qty: number;
  unit: string;
  cost: string;
  sell: string;
  margin: string;
  icon: string;
  tint: string;
  tintBg: string;
  lowStock?: boolean;
};

export const products: Product[] = [
  {
    id: 'krt-001',
    name: 'Floral Kurti Set',
    code: 'KRT-001',
    category: 'Kurtis',
    sizes: ['S', 'M', 'L', 'XL', 'XXL', '3XL'],
    qty: 24,
    unit: 'pcs',
    cost: '₹1,000',
    sell: '₹1,750',
    margin: '+75%',
    icon: 'shopping-bag',
    tint: colors.orange,
    tintBg: colors.tintOrange,
  },
  {
    id: 'sar-012',
    name: 'Banarasi Silk Saree',
    code: 'SAR-012',
    category: 'Sarees',
    qty: 6,
    unit: 'pcs',
    cost: '₹2,800',
    sell: '₹4,500',
    margin: '+61%',
    icon: 'gift',
    tint: colors.rose,
    tintBg: colors.tintTeal,
    lowStock: true,
  },
  {
    id: 'set-004',
    name: 'Cotton Co-ord Set',
    code: 'SET-004',
    category: 'Sets',
    sizes: ['M', 'L', 'XL'],
    qty: 18,
    unit: 'pcs',
    cost: '₹900',
    sell: '₹1,600',
    margin: '+78%',
    icon: 'layers',
    tint: colors.indigo,
    tintBg: colors.tintIndigo,
  },
  {
    id: 'dup-002',
    name: 'Phulkari Dupatta',
    code: 'DUP-002',
    category: 'Dupattas',
    qty: 4,
    unit: 'pcs',
    cost: '₹450',
    sell: '₹850',
    margin: '+89%',
    icon: 'wind',
    tint: colors.purple,
    tintBg: colors.tintPurple,
    lowStock: true,
  },
];

export const categories = ['All', 'Kurtis', 'Sarees', 'Sets', 'Dupattas', 'Shirts'];

export type Invoice = {
  id: string;
  customer: string;
  initial: string;
  time: string;
  amount: string;
  status: 'paid' | 'sent';
};

export const invoices: Invoice[] = [
  { id: 'inv-1', customer: 'Priya Sharma', initial: 'P', time: 'Today, 2:30 PM', amount: '₹5,250', status: 'paid' },
  { id: 'inv-2', customer: 'Meera Patel', initial: 'M', time: 'Today, 11:15 AM', amount: '₹3,800', status: 'sent' },
  { id: 'inv-3', customer: 'Sunita Gupta', initial: 'S', time: 'Yesterday, 4:45 PM', amount: '₹9,100', status: 'paid' },
];

export const cartItems = [
  { id: 'c1', name: 'Floral Kurti Set', variant: 'Size L', qty: 2, price: '₹1,750', total: '₹3,500' },
  { id: 'c2', name: 'Banarasi Silk Saree', variant: 'Red', qty: 1, price: '₹4,500', total: '₹4,500' },
];

export const customers = [
  { id: 'cu1', name: 'Priya Sharma', initial: 'P', phone: '+91 98765 43210' },
  { id: 'cu2', name: 'Meera Patel', initial: 'M', phone: '+91 91234 56780' },
  { id: 'cu3', name: 'Sunita Gupta', initial: 'S', phone: '+91 99887 76655' },
];

export const moreItems = [
  { id: 'ai', title: 'AI Assistant', subtitle: 'Natural language inventory updates', icon: 'zap', family: 'feather' as const, tint: colors.teal, tintBg: colors.tintTeal },
  { id: 'invoices', title: 'Invoices & Bills', subtitle: 'View all billing history', icon: 'file-text', family: 'feather' as const, tint: colors.emerald, tintBg: colors.tintGreen },
  { id: 'reports', title: 'Reports & Analytics', subtitle: 'Sales trends, top products', icon: 'bar-chart-2', family: 'feather' as const, tint: colors.indigo, tintBg: colors.tintIndigo },
  { id: 'scanner', title: 'Barcode Scanner', subtitle: 'Quick scan to add or find', icon: 'barcode-scan', family: 'mci' as const, tint: colors.orange, tintBg: colors.tintOrange },
  { id: 'categories', title: 'Categories', subtitle: 'Manage product categories', icon: 'tag', family: 'feather' as const, tint: colors.purple, tintBg: colors.tintPurple },
  { id: 'vendors', title: 'Vendors', subtitle: 'Track suppliers & purchases', icon: 'layers', family: 'feather' as const, tint: colors.rose, tintBg: colors.alertBg },
  { id: 'pro', title: 'Upgrade to Pro', subtitle: 'Unlock advanced features', icon: 'star', family: 'feather' as const, tint: colors.amber, tintBg: colors.tintAmber },
];

export const languages = [
  { id: 'en', flag: '🇬🇧', label: 'English', native: 'English' },
  { id: 'hi', flag: '🇮🇳', label: 'हिन्दी', native: 'Hindi' },
];
