import { db } from '@/db/client';
import { products } from '@/db/schema';
import { apiError, serverError } from '@/lib/api-server';
import { requireUser } from '@/lib/session-server';
import { and, eq } from 'drizzle-orm';

export async function GET(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const product = await db.query.products.findFirst({
      where: and(eq(products.ownerId, user.id), eq(products.id, id)),
      with: { variants: true },
    });
    return product ? Response.json({ product }) : apiError('Product not found.', 404);
  } catch (error) {
    return serverError(error);
  }
}
