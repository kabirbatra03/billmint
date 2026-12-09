import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { GstExportCard } from '@/components/GstExportCard';
import { Card } from '@/components/ui/Card';
import { Header } from '@/components/ui/Header';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { formatCurrency } from '@/constants/catalog';
import { colors } from '@/constants/colors';
import { useBillingSession } from '@/lib/billing-session';
import { useSalesReport } from '@/lib/merchant-data';
import { salesPeriodKey, salesReportOfflineMessage, shiftSalesPeriod, type SalesPeriod, type SalesReport } from '@/lib/sales-reports';

const periods = [{ value: 'daily', label: 'Daily' }, { value: 'monthly', label: 'Monthly' }] as const;

function periodLabel(period: SalesPeriod, date: string) {
  const day = period === 'monthly' ? `${date}-01` : date;
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'long',
    ...(period === 'daily' ? { day: 'numeric' } : {}),
  });
}

function AmountRow({ label, amount }: { label: string; amount: number }) {
  return (
    <View className="flex-row justify-between gap-3">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <Text className="text-sm font-semibold text-foreground">{formatCurrency(amount)}</Text>
    </View>
  );
}

function SalesSummary({ report, period }: { report: SalesReport; period: SalesPeriod }) {
  return (
    <>
      <Card className="bg-primary border-primary gap-4">
        <View className="gap-1">
          <Text className="text-sm font-medium text-white">Total sales · including GST</Text>
          <Text className="text-3xl font-bold text-white">{formatCurrency(report.total)}</Text>
        </View>
        <View className="flex-row gap-10 border-t border-white/30 pt-3">
          <View className="gap-1">
            <Text className="text-xs text-white">Invoices</Text>
            <Text className="text-lg font-bold text-white">{report.invoiceCount}</Text>
          </View>
          <View className="gap-1">
            <Text className="text-xs text-white">GST collected</Text>
            <Text className="text-lg font-bold text-white">{formatCurrency(report.gst.total)}</Text>
          </View>
        </View>
      </Card>

      <View className="gap-3 sm:flex-row">
        <Card className="gap-2 sm:flex-1">
          <Text className="text-base font-bold text-foreground">Sales breakdown</Text>
          <AmountRow label="Subtotal" amount={report.subtotal} />
          <AmountRow label="Discounts" amount={report.discount} />
          <AmountRow label="Net sales before GST" amount={report.netSales} />
        </Card>
        <Card className="gap-2 sm:flex-1">
          <Text className="text-base font-bold text-foreground">GST breakdown</Text>
          <AmountRow label="CGST" amount={report.gst.cgst} />
          <AmountRow label="SGST" amount={report.gst.sgst} />
          <AmountRow label="IGST" amount={report.gst.igst} />
          {report.gst.unsplit !== 0 && <AmountRow label="GST without a split" amount={report.gst.unsplit} />}
        </Card>
      </View>

      <Card className="gap-2">
        <Text className="text-base font-bold text-foreground">Top items</Text>
        <Text className="text-xs text-muted-foreground">Ranked by item sales before GST and invoice discounts.</Text>
        {report.topItems.length === 0 && <Text className="text-sm text-muted-foreground">No line items on these invoices.</Text>}
        {report.topItems.map((item, index) => (
          <View key={item.key} className="flex-row items-center gap-3 border-t border-border pt-2">
            <View className="h-7 w-7 items-center justify-center rounded-full bg-primary/10">
              <Text className="text-xs font-bold text-primary">{index + 1}</Text>
            </View>
            <View className="flex-1 gap-0.5">
              <Text className="text-sm font-semibold text-foreground">{item.name}</Text>
              <Text className="text-xs text-muted-foreground">{item.quantity} {item.quantity === 1 ? 'unit' : 'units'} sold</Text>
            </View>
            <Text className="text-sm font-semibold text-foreground">{formatCurrency(item.revenue)}</Text>
          </View>
        ))}
      </Card>

      {period === 'monthly' && (
        <Card className="gap-2">
          <Text className="text-base font-bold text-foreground">Sales by day</Text>
          {report.dailyTotals.map((day) => (
            <View key={day.date} className="flex-row items-center justify-between gap-3 border-t border-border pt-2">
              <View className="gap-0.5">
                <Text className="text-sm font-semibold text-foreground">{periodLabel('daily', day.date)}</Text>
                <Text className="text-xs text-muted-foreground">{day.invoiceCount} {day.invoiceCount === 1 ? 'invoice' : 'invoices'}</Text>
              </View>
              <Text className="text-sm font-semibold text-foreground">{formatCurrency(day.total)}</Text>
            </View>
          ))}
        </Card>
      )}
    </>
  );
}

export default function ReportsScreen() {
  const [selection, setSelection] = useState(() => ({
    period: 'daily' as SalesPeriod,
    date: salesPeriodKey('daily'),
  }));
  const { period, date } = selection;
  const currentPeriod = salesPeriodKey(period);
  const { owner, online } = useBillingSession();
  const { data, error, loading, refresh } = useSalesReport(period, date);
  const offlineMessage = salesReportOfflineMessage(online, data);

  return (
    <ScreenWrapper>
      <Header title="Sales Reports" />
      <View className="w-full max-w-3xl self-center gap-3 px-4 py-4">
        <View className="flex-row rounded-2xl border border-border bg-card p-1">
          {periods.map(({ value, label }) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: period === value }}
              onPress={() => {
                if (period !== value) setSelection({ period: value, date: salesPeriodKey(value) });
              }}
              className={`flex-1 items-center rounded-xl py-2.5 ${period === value ? 'bg-primary' : ''}`}
            >
              <Text className={`text-sm font-semibold ${period === value ? 'text-white' : 'text-muted-foreground'}`}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <Card className="gap-2">
          <View className="flex-row items-center justify-between gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={period === 'daily' ? 'Previous day' : 'Previous month'}
              onPress={() => setSelection({ period, date: shiftSalesPeriod(period, date, -1) })}
              className="h-11 w-11 items-center justify-center rounded-xl bg-muted"
            >
              <Text className="text-2xl leading-7 text-foreground">‹</Text>
            </Pressable>
            <Text className="flex-1 text-center font-bold text-foreground">{periodLabel(period, date)}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={period === 'daily' ? 'Next day' : 'Next month'}
              disabled={date >= currentPeriod}
              onPress={() => setSelection({ period, date: shiftSalesPeriod(period, date, 1) })}
              className={`h-11 w-11 items-center justify-center rounded-xl bg-muted ${date >= currentPeriod ? 'opacity-40' : ''}`}
            >
              <Text className="text-2xl leading-7 text-foreground">›</Text>
            </Pressable>
          </View>
          <Text className="text-center text-xs text-muted-foreground">Invoice dates · India Standard Time</Text>
          {date !== currentPeriod && (
            <Pressable accessibilityRole="button" onPress={() => setSelection({ period, date: currentPeriod })} className="items-center py-1">
              <Text className="text-sm font-semibold text-primary">{period === 'daily' ? 'Back to today' : 'Back to this month'}</Text>
            </Pressable>
          )}
        </Card>
        <GstExportCard key={owner} reportDate={date} />
        {offlineMessage && (
          <Card className="items-center gap-2">
            <Text accessibilityLiveRegion="polite" className="font-bold text-foreground">You're offline</Text>
            <Text className="text-center text-sm text-muted-foreground">{offlineMessage}</Text>
          </Card>
        )}
        {loading && (
          <Card className="flex-row items-center justify-center gap-2">
            <ActivityIndicator color={colors.light.primary} />
            <Text className="text-sm text-muted-foreground">Loading sales…</Text>
          </Card>
        )}
        {!offlineMessage && error && (
          <Card className="items-center gap-2">
            <Text className="font-bold text-foreground">Couldn’t load the sales report</Text>
            <Text className="text-center text-sm text-muted-foreground">{error}</Text>
            <Pressable accessibilityRole="button" onPress={refresh} className="px-3 py-2">
              <Text className="font-semibold text-primary">Try again</Text>
            </Pressable>
          </Card>
        )}
        {data && (data.invoiceCount > 0 ? <SalesSummary report={data} period={period} /> : (
          <Card className="items-center gap-2 py-8">
            <Text className="text-base font-bold text-foreground">No sales for this {period === 'daily' ? 'day' : 'month'}</Text>
            <Text className="text-center text-sm text-muted-foreground">Saved invoices will appear here for the selected period.</Text>
          </Card>
        ))}
      </View>
    </ScreenWrapper>
  );
}
