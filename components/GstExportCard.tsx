import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Keyboard, Pressable, Text, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { api } from '@/lib/api';
import { useBillingSession } from '@/lib/billing-session';
import { buildGstExport, gstExportRange, type GstExportInvoice } from '@/lib/gst-export';
import { shareGstExport } from '@/lib/share-gst-export';

const modes = [{ value: 'month', label: 'Month' }, { value: 'range', label: 'Custom range' }] as const;

export function GstExportCard({ reportDate }: { reportDate: string }) {
  const { owner, online } = useBillingSession();
  const [mode, setMode] = useState<'month' | 'range'>('month');
  const [month, setMonth] = useState<string>();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState<string>();
  const [exporting, setExporting] = useState(false);
  const active = useRef<AbortController | null>(null);
  const exportMonth = month ?? reportDate.slice(0, 7);

  useFocusEffect(useCallback(() => () => {
    active.current?.abort();
    active.current = null;
    setExporting(false);
  }, [owner]));

  async function exportBundle() {
    if (!owner || !online || active.current) return;
    Keyboard.dismiss();
    const params = new URLSearchParams(mode === 'month' ? { month: exportMonth.trim() } : { from: from.trim(), to: to.trim() });
    const range = gstExportRange(params);
    if (!range) {
      setError(mode === 'month' ? 'Enter a valid month (YYYY-MM).' : 'Enter valid dates (YYYY-MM-DD), with Start date on or before End date.');
      return;
    }
    setError(undefined);
    setExporting(true);
    const controller = new AbortController();
    active.current = controller;
    try {
      const { invoices } = await api<{ invoices: GstExportInvoice[] }>(`/api/reports/gst-export?${params}`, {
        signal: controller.signal, headers: { 'X-BillMint-Owner': owner },
      });
      if (controller.signal.aborted) return;
      const { filename, bytes } = buildGstExport(invoices, range);
      await shareGstExport(filename, bytes);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not export GST files.');
    } finally {
      if (active.current === controller) {
        active.current = null;
        setExporting(false);
      }
    }
  }

  return (
    <Card className="gap-3">
      <View className="gap-1">
        <Text className="text-base font-bold text-foreground">GST export</Text>
        <Text className="text-sm text-muted-foreground">
          Share or download one ZIP with invoice, HSN/rate and GST summary CSVs. Cancelled invoices are excluded.
        </Text>
      </View>
      <View className="flex-row rounded-xl bg-muted p-1">
        {modes.map(({ value, label }) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: mode === value }}
            onPress={() => { setMode(value); setError(undefined); }}
            className={`flex-1 items-center rounded-lg py-2 ${mode === value ? 'bg-primary' : ''}`}
          >
            <Text className={`text-sm font-semibold ${mode === value ? 'text-white' : 'text-muted-foreground'}`}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {mode === 'month' ? (
        <Input
          label="Month (YYYY-MM)"
          accessibilityLabel="Export month"
          placeholder="YYYY-MM"
          value={exportMonth}
          onChangeText={setMonth}
          maxLength={7}
        />
      ) : (
        <View className="flex-row gap-2">
          <Input label="Start date" accessibilityLabel="Start date" placeholder="YYYY-MM-DD" value={from} onChangeText={setFrom} maxLength={10} containerClassName="flex-1" />
          <Input label="End date" accessibilityLabel="End date" placeholder="YYYY-MM-DD" value={to} onChangeText={setTo} maxLength={10} containerClassName="flex-1" />
        </View>
      )}
      <Text className="text-xs text-muted-foreground">
        Dates are inclusive (IST). Missing HSNs or rates stay blank; tax without a saved split is listed as Unsplit GST.
      </Text>
      {!online && <Text className="text-sm text-muted-foreground">Reconnect to export synced invoices.</Text>}
      {error && <Text accessibilityLiveRegion="polite" className="text-sm text-destructive">{error}</Text>}
      <Button onPress={exportBundle} loading={exporting} disabled={!owner || !online}>Export GST ZIP</Button>
    </Card>
  );
}
