import { createContext, useContext, type ReactNode } from 'react';
import { useState } from 'react';
import { useScanProduct, type ScanResult } from '@/hooks/use-scan';

/** The region of the captured photo we actually embedded, normalized to the
 *  original image (0..1). Today it's a centered square (the viewfinder box);
 *  a future detector can supply an arbitrary box through the same field. */
export type FocusBox = { x: number; y: number; width: number; height: number };

type ScanState = {
  /** Local URI of the last captured photo, for the result screen thumbnail. */
  photoUri: string | null;
  /** The framed region we scanned, for the "here's what we focused on" preview. */
  focusBox: FocusBox | null;
  /** Original photo aspect (width / height), so the preview renders undistorted. */
  photoAspect: number | null;
  result: ScanResult | undefined;
  pending: boolean;
  error: Error | null;
  /** Capture → run the scan. Returns the result so the caller can navigate. */
  runScan: (input: {
    image: string;
    uri: string;
    media_type?: string;
    focusBox?: FocusBox;
    photoAspect?: number;
  }) => Promise<ScanResult>;
  reset: () => void;
};

const ScanContext = createContext<ScanState | undefined>(undefined);

export function ScanProvider({ children }: { children: ReactNode }) {
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [focusBox, setFocusBox] = useState<FocusBox | null>(null);
  const [photoAspect, setPhotoAspect] = useState<number | null>(null);
  const mutation = useScanProduct();

  async function runScan(input: {
    image: string;
    uri: string;
    media_type?: string;
    focusBox?: FocusBox;
    photoAspect?: number;
  }) {
    setPhotoUri(input.uri);
    setFocusBox(input.focusBox ?? null);
    setPhotoAspect(input.photoAspect ?? null);
    return mutation.mutateAsync({ image: input.image, media_type: input.media_type });
  }

  function reset() {
    setPhotoUri(null);
    setFocusBox(null);
    setPhotoAspect(null);
    mutation.reset();
  }

  const value: ScanState = {
    photoUri,
    focusBox,
    photoAspect,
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
