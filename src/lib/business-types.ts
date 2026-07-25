// Business-type templates. A vendor picks their sector once; that choice seeds
// sensible defaults so Add-Item feels purpose-built (pre-named option dimensions,
// relevant units, starter categories) instead of a generic builder. The generic
// options model (see types/db.ts) powers all of them — this file is only the
// per-sector presentation defaults.

export type BusinessType =
  | 'clothing'
  | 'footwear'
  | 'stationery'
  | 'grocery'
  | 'hardware'
  | 'pharmacy'
  | 'restaurant'
  | 'general';

/** A variant dimension a sector typically uses, with quick-add value presets.
 *  `name` is what the vendor sees ("Size", "Color", "Weight"…) — never "option". */
export type OptionTemplate = { name: string; presets: string[] };

export type BusinessTypeDef = {
  id: BusinessType;
  label: string;
  emoji: string;
  tagline: string;
  /** Pre-named dimensions shown in Add-Item for this sector ([] = simple items,
   *  no options UI at all). */
  optionTemplates: OptionTemplate[];
  /** Selling units offered first for this sector; units[0] is the default. */
  units: string[];
  /** Starter category suggestions for the category picker. */
  categories: string[];
  /** Whether this sector is offered in the picker. All sectors stay fully
   *  defined; flip this to true to surface one. Only clothing + footwear are on
   *  for now — the rest are built and dormant, no reverting needed to re-enable. */
  enabled?: boolean;
};

export const DEFAULT_BUSINESS_TYPE: BusinessType = 'general';

// Names offered when a vendor taps "+ Another option" to add a custom dimension.
export const COMMON_OPTION_NAMES = [
  'Size',
  'Color',
  'Weight',
  'Material',
  'Flavour',
  'Pack',
  'Brand',
  'Strength',
  'Portion',
];

export const BUSINESS_TYPES: BusinessTypeDef[] = [
  {
    id: 'clothing',
    label: 'Clothing',
    emoji: '👕',
    tagline: 'Kurtis, shirts, sarees',
    enabled: true,
    optionTemplates: [
      { name: 'Size', presets: ['S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'] },
      { name: 'Color', presets: ['Red', 'Blue', 'Black', 'White', 'Green', 'Pink'] },
    ],
    units: ['pcs'],
    categories: ['Kurtis', 'Sarees', 'Shirts', 'T-Shirts', 'Jeans', 'Sets', 'Dupattas'],
  },
  {
    id: 'footwear',
    label: 'Footwear',
    emoji: '👟',
    tagline: 'Shoes, sandals, slippers',
    enabled: true,
    optionTemplates: [
      { name: 'Size', presets: ['5', '6', '7', '8', '9', '10', '11', 'Free Size'] },
      { name: 'Color', presets: ['Black', 'White', 'Brown', 'Blue', 'Red'] },
    ],
    units: ['pair', 'pcs'],
    categories: ['Sneakers', 'Formal', 'Sandals', 'Sports', 'Slippers'],
  },
  {
    id: 'stationery',
    label: 'Stationery / Books',
    emoji: '📚',
    tagline: 'Pens, notebooks, supplies',
    optionTemplates: [],
    units: ['pcs', 'packet', 'box', 'dozen', 'set'],
    categories: ['Pens', 'Notebooks', 'Files', 'Art', 'Office'],
  },
  {
    id: 'grocery',
    label: 'Grocery / Kirana',
    emoji: '🛒',
    tagline: 'Staples, snacks, daily needs',
    optionTemplates: [],
    units: ['kg', 'g', 'litre', 'ml', 'packet', 'pcs', 'dozen'],
    categories: ['Staples', 'Snacks', 'Beverages', 'Spices', 'Dairy', 'Household'],
  },
  {
    id: 'hardware',
    label: 'Hardware / Electrical',
    emoji: '🔧',
    tagline: 'Tools, fittings, fasteners',
    optionTemplates: [
      { name: 'Size', presets: [] },
      { name: 'Material', presets: ['Steel', 'Brass', 'Plastic', 'Aluminium'] },
    ],
    units: ['pcs', 'box', 'metre', 'kg', 'set', 'pair'],
    categories: ['Tools', 'Fasteners', 'Electrical', 'Plumbing', 'Paint'],
  },
  {
    id: 'pharmacy',
    label: 'Pharmacy',
    emoji: '💊',
    tagline: 'Medicines, wellness, devices',
    optionTemplates: [
      { name: 'Strength', presets: [] },
      { name: 'Pack', presets: ['Strip', 'Bottle', 'Box'] },
    ],
    units: ['strip', 'bottle', 'pcs', 'box', 'tube'],
    categories: ['Tablets', 'Syrups', 'Ointments', 'Devices', 'Wellness'],
  },
  {
    id: 'restaurant',
    label: 'Restaurant / Tiffin',
    emoji: '🍱',
    tagline: 'Dishes, thalis, beverages',
    optionTemplates: [{ name: 'Portion', presets: ['Half', 'Full'] }],
    units: ['plate', 'pcs', 'bowl', 'glass'],
    categories: ['Starters', 'Main Course', 'Breads', 'Beverages', 'Desserts'],
  },
  {
    id: 'general',
    label: 'Other / General',
    emoji: '🏪',
    tagline: 'A bit of everything',
    optionTemplates: [],
    units: ['pcs', 'kg', 'g', 'litre', 'ml', 'packet', 'box', 'dozen', 'pair', 'metre'],
    categories: [],
  },
];

/** Sectors offered in the picker (enabled ones only). Disabled sectors stay in
 *  BUSINESS_TYPES — defined and ready, just not shown. `general` is never a
 *  choice; it is only the internal fallback in getBusinessType. */
export const SELECTABLE_BUSINESS_TYPES = BUSINESS_TYPES.filter((b) => b.enabled);

const BY_ID = new Map(BUSINESS_TYPES.map((b) => [b.id, b]));

/** Resolve a stored business_type to its definition, falling back to General for
 *  unknown/absent values (existing accounts have no business_type set). */
export function getBusinessType(id?: string | null): BusinessTypeDef {
  return (id ? BY_ID.get(id as BusinessType) : undefined) ?? BY_ID.get(DEFAULT_BUSINESS_TYPE)!;
}
