import { Hono } from 'hono';
import * as accountDelete from '@/app/api/account/delete+api';
import * as auth from '@/app/api/auth/[...auth]+api';
import * as customers from '@/app/api/customers+api';
import * as health from '@/app/api/health+api';
import * as invoices from '@/app/api/invoices+api';
import * as invoice from '@/app/api/invoices/[id]+api';
import * as marketplaceConnections from '@/app/api/marketplaces/connections+api';
import * as marketplaceCsv from '@/app/api/marketplaces/csv+api';
import * as marketplaceMappings from '@/app/api/marketplaces/mappings+api';
import * as marketplaceMapping from '@/app/api/marketplaces/mappings/[id]+api';
import * as marketplaceSync from '@/app/api/marketplaces/sync+api';
import * as products from '@/app/api/products+api';
import * as product from '@/app/api/products/[id]+api';
import * as productPhoto from '@/app/api/products/[id]/photo+api';
import * as productMatch from '@/app/api/products/match+api';
import * as stockSnapshot from '@/app/api/products/stock-snapshot+api';
import * as supplierBill from '@/app/api/products/supplier-bill+api';
import * as gstExport from '@/app/api/reports/gst-export+api';
import * as sales from '@/app/api/reports/sales+api';
import * as shopInvites from '@/app/api/shop/invites+api';
import * as shopInvite from '@/app/api/shop/invites/[id]+api';
import * as shopJoin from '@/app/api/shop/join+api';
import * as shopMe from '@/app/api/shop/me+api';
import * as shopMembers from '@/app/api/shop/members+api';
import * as shopMember from '@/app/api/shop/members/[userId]+api';
import * as shopPaymentProfile from '@/app/api/shop-payment-profile+api';
import * as shopTaxProfile from '@/app/api/shop-tax-profile+api';
import * as udhaar from '@/app/api/udhaar+api';
import * as udhaarCustomer from '@/app/api/udhaar/[id]+api';

type RouteHandler = (request: Request, params: Record<string, string>) => Response | Promise<Response>;

// Mirrors the Expo Router `app/api/**/+api.ts` files. Static paths come before
// `:id` so `/api/products/match` is not read as a product id.
const routes: [string, Record<string, unknown>][] = [
  ['/api/account/delete', accountDelete],
  ['/api/auth/*', auth],
  ['/api/health', health],
  ['/api/customers', customers],
  ['/api/invoices', invoices],
  ['/api/invoices/:id', invoice],
  ['/api/marketplaces/connections', marketplaceConnections],
  ['/api/marketplaces/csv', marketplaceCsv],
  ['/api/marketplaces/mappings', marketplaceMappings],
  ['/api/marketplaces/mappings/:id', marketplaceMapping],
  ['/api/marketplaces/sync', marketplaceSync],
  ['/api/products', products],
  ['/api/products/match', productMatch],
  ['/api/products/stock-snapshot', stockSnapshot],
  ['/api/products/supplier-bill', supplierBill],
  ['/api/products/:id', product],
  ['/api/products/:id/photo', productPhoto],
  ['/api/reports/gst-export', gstExport],
  ['/api/reports/sales', sales],
  ['/api/shop/me', shopMe],
  ['/api/shop/members', shopMembers],
  ['/api/shop/members/:userId', shopMember],
  ['/api/shop/invites', shopInvites],
  ['/api/shop/invites/:id', shopInvite],
  ['/api/shop/join', shopJoin],
  ['/api/shop-payment-profile', shopPaymentProfile],
  ['/api/shop-tax-profile', shopTaxProfile],
  ['/api/udhaar', udhaar],
  ['/api/udhaar/:id', udhaarCustomer],
];

const app = new Hono();
for (const [path, module] of routes) {
  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    const handler = module[method] as RouteHandler | undefined;
    if (handler) app.on(method, path, (c) => handler(c.req.raw, c.req.param()));
  }
}
app.notFound(() => Response.json({ error: 'Not found.' }, { status: 404 }));
app.onError((error) => {
  console.error(error);
  return Response.json({ error: 'Internal server error.' }, { status: 500 });
});

export default app;
