import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import type { BillTextFragment } from '@/lib/supplier-bill';

export const supplierBillOcr = Platform.OS === 'web' ? null :
  requireOptionalNativeModule<{ recognize(uri: string): Promise<BillTextFragment[]> }>('SupplierBillOcr');
