# BillMint — Figma Design Catalog

Source: local Figma "Inventory Management App Design" (page `0:1`). Reproduced via Dev Mode MCP.
Design is a **custom-branded** visual system (Tailwind slate + teal/emerald), NOT stock native iOS.
Faithful reproduction = styled React Native views. Fonts: **Plus Jakarta Sans** (Regular/Medium/SemiBold/Bold).

## Flows (top-level section frames)
| Flow | node | Screens |
|------|------|---------|
| Onboarding | 1:5777 | LanguageSelect 1:29 · Onboarding intro ×3 (1:87,1:137,1:235) · Login 1:283 · Signup 1:371 · Home 1:3919 |
| Inventory  | 1:5739 | Inventory/Stock 1:743 · AddItem 1:1100/1:4339/1:4724 · ProductSearch 1:5009 |
| Scan & bill| 1:5778 | Scanner 1:2384/1:2501 · ScanResult 1:2814/1:3018 · VariantSelect 1:2917 · Cart 1:3342 · CustomerSelect 1:3488/1:3605 · BillReview 1:3746 · BillSuccess 1:3848 |
| Settings   | 1:5779 | More 1:5215 · QuickBillItem 1:5430 · Settings 1:5559 |

## Navigation
Custom bottom tab bar, 5 items: **Home** (house), **Stock** (box), **Scan** (raised center teal circle, barcode icon), **Cart** (cart), **More** (•••). Active = teal `#0d9488`, inactive = slate `#94a3b8`.

## Design tokens (exact, from HomeScreen 1:3919)
Colors:
- text.primary `#0f172a` · text.secondary `#64748b` · text.tertiary `#94a3b8`
- bg.page `#f1f5f9` · bg.card `#ffffff` · border `rgba(15,23,42,0.08)`
- primary/teal `#0d9488` · teal.700 `#0f766e` · emerald `#059669` · emerald.700 `#007a55`
- tint.teal `#ccfbf1` · tint.green `#f0fdf4` · tint.orange `#fff7ed` · tint.amber `#fffbeb` · tint.slate `#f1f5f9`
- revenue gradient `linear(152deg, #0d9488 → #059669)`
- AI card gradient `linear(159deg, #f0fdf4 → #ecfdf5)`, border `#ccfbf1`
- alert.bg `#fef2f2` · alert.border `#ffe2e2` · alert.title `#9f0712` · alert.text `#fb2c36`
- badge.paid bg `#ecfdf5` text `#007a55` · badge.sent bg `#f0f9ff` text `#0069a8` · badge.lowstock red

Type (Plus Jakarta Sans):
- overline/section label: 12px SemiBold `#64748b` uppercase, letterSpacing 0.3–0.6
- h1 greeting: 20px Bold `#0f172a` / lh28
- title screen: ~28px Bold
- body: 14px Regular `#64748b` / lh20
- big number (revenue): 30px Bold
- stat number: 18px Bold · card title: 14px SemiBold `#0f172a` · caption: 12px `#64748b`

Radius: cards 16px · pills/badges 9999px · icon tiles 16px. Screen padding 16px. Header padding 20px. Common gap 12px. Borders hairline (1px).

## Per-screen notes
- **Home 1:3919**: white header (shop name overline, "Good morning, Arjun 👋", date, settings circle). Revenue gradient card (₹24,800 · Orders/Items Sold/Avg Order · +18%). Quick Actions 4 icon tiles (Scan teal, Invoice green, Add Item orange, Quick Bill amber). Low-stock alert banner (red). AI Assistant gradient card w/ "New" badge + natural-language quote. Recent Invoices list (avatar initial, name, time, ₹amount, Paid/Sent badge), "See all".
- **Stock 1:743**: "Stock" title + green "+" FAB. 3 stat pills (Total SKUs teal, Stock Value green, Low Stock red). Search bar. Category chips (All active). Product cards: icon tile, name, code·category·sizes, size chips, Cost/Sell, margin badge, qty badge, low-stock warning row.
- **AddItem 1:4339**: back + "Add Item" + segmented "✨ AI / Form". Photo upload. Name input. Category chips. Product type cards (Free Size/Single, Has Sizes, Has Colours, Custom Variants). Opening stock. Unit chips (pcs/kg/m/box). Cost/Selling price. GST chips (0/5/12/18/28%). Supplier name. "More Details" expandable.
- **More 1:5215**: "More / Features & settings". Profile card (green gradient, "A" avatar, name, shop·plan). App Theme card (color dots + dropdown). List rows w/ colored icon+title+subtitle+chevron: AI Assistant, Invoices & Bills, Reports & Analytics, Barcode Scanner, Categories, Vendors, Upgrade to Pro. Footer "BillMint v1.0 · Free for 1st year".
- **LanguageSelect 1:29**: centered B logo, "BillMint", "Inventory · Billing · Growth", "Choose your language / अपनी भाषा चुनें", two big cards (🇬🇧 English / 🇮🇳 हिन्दी Hindi), footer note.
- (remaining screens: Scanner, ScanResult, VariantSelect, Cart, CustomerSelect, BillReview, BillSuccess, QuickBillItem, Settings, Login, Signup, Onboarding intro — pull screenshots per-screen when building.)
