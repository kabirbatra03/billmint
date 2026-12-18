import { db } from '@/db/client';
import { deleteAccountForUser, isDeleteConfirmationValid } from '@/lib/account-deletion';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { requireUser } from '@/lib/session-server';

export async function POST(request: Request) {
  try {
    const sessionUser = await requireUser(request);
    if (sessionUser instanceof Response) return sessionUser;

    const body = await readBody(request);
    if (!isDeleteConfirmationValid(body.confirmation)) {
      return apiError('Type DELETE to confirm account deletion.');
    }

    const result = await deleteAccountForUser(db, sessionUser);
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverError(error);
  }
}
