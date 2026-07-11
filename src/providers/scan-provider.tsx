import { createContext, useContext, type ReactNode } from 'react';
import { useState } from 'react';
import { useScanProduct, type ScanResult } from '@/hooks/use-scan';

type ScanState = {
  /** Local URI of the last captured photo, for the result screen thumbnail. */
  photoUri: string | null;
  result: ScanResult | undefined;
  pending: boolean;
  error: Error | null;
  /** Capture → run the scan. Returns the result so the caller can navigate. */
  runScan: (input: { image: string; uri: string; media_type?: string }) => Promise<ScanResult>;
  reset: () => void;
};

const ScanContext = createContext<ScanState | undefined>(undefined);

export function ScanProvider({ children }: { children: ReactNode }) {
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const mutation = useScanProduct();

  async function runScan(input: { image: string; uri: string; media_type?: string }) {
    setPhotoUri(input.uri);
    return mutation.mutateAsync({ image: input.image, media_type: input.media_type });
  }

  function reset() {
    setPhotoUri(null);
    mutation.reset();
  }

  const value: ScanState = {
    photoUri,
    result: mutation.data,
    pending: mutation.isPending,
    error: mutation.error,
    runScan,
    reset,
  };

  return <ScanContext.Provider value={value}>{children}</ScanContext.Provider>;
}

export function useScan() {
  const ctx = useContext(ScanContext);
  if (!ctx) throw new Error('useScan must be used within a ScanProvider');
  return ctx;
}
