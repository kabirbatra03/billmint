import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, Switch, Text, TextInput, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Header } from '@/components/ui/Header';
import { Input } from '@/components/ui/Input';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { colors } from '@/constants/colors';
import { api } from '@/lib/api';
import { useBillingSession } from '@/lib/billing-session';
import { variantStock } from '@/lib/catalog';
import {
  DEFAULT_AMAZON_MARKETPLACE_ID,
  type ConnectionMode,
  type Marketplace,
  type SafeMarketplaceConnection,
} from '@/lib/marketplace-sync';
import {
  useMarketplaceConnections,
  useMarketplaceMappings,
  useMarketplaceSyncJobs,
  useProducts,
  type MarketplaceMappingItem,
  type MarketplaceSyncJobItem,
} from '@/lib/merchant-data';
import { refreshBillingResource } from '@/lib/offline-billing';
import { shareCsvExport } from '@/lib/share-csv-export';

type Tab = 'queue' | 'mappings' | 'connections';

function SummaryPill({
  label,
  value,
  textColor,
  bgColor,
}: {
  label: string;
  value: number;
  textColor: string;
  bgColor: string;
}) {
  return (
    <View className="flex-1 rounded-2xl p-3 gap-0.5" style={{ backgroundColor: bgColor }}>
      <Text className="text-xs" style={{ color: textColor, opacity: 0.85 }}>
        {label}
      </Text>
      <Text className="text-xl font-bold" style={{ color: textColor }}>
        {value}
      </Text>
    </View>
  );
}

function ConnectionCard({
  connection,
  owner,
  onSaved,
}: {
  connection: SafeMarketplaceConnection;
  owner: string;
  onSaved: () => void;
}) {
  const { t } = useLanguage();
  const isAmazon = connection.marketplace === 'amazon';
  const [enabled, setEnabled] = useState(connection.enabled);
  const [mode, setMode] = useState<ConnectionMode>(connection.mode);
  const [sellerId, setSellerId] = useState(connection.sellerId ?? '');
  const [regionId, setRegionId] = useState(
    connection.marketplaceRegionId ?? (isAmazon ? DEFAULT_AMAZON_MARKETPLACE_ID : ''),
  );
  const [lwaClientId, setLwaClientId] = useState('');
  const [lwaClientSecret, setLwaClientSecret] = useState('');
  const [lwaRefreshToken, setLwaRefreshToken] = useState('');
  const [partnerKey, setPartnerKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    setEnabled(connection.enabled);
    setMode(connection.mode);
    setSellerId(connection.sellerId ?? '');
    setRegionId(connection.marketplaceRegionId ?? (isAmazon ? DEFAULT_AMAZON_MARKETPLACE_ID : ''));
  }, [connection, isAmazon]);

  async function save() {
    setSaving(true);
    setError(undefined);
    setSaved(false);
    try {
      const credentials = isAmazon
        ? {
            ...(lwaClientId.trim() ? { lwaClientId: lwaClientId.trim() } : {}),
            ...(lwaClientSecret.trim() ? { lwaClientSecret: lwaClientSecret.trim() } : {}),
            ...(lwaRefreshToken.trim() ? { lwaRefreshToken: lwaRefreshToken.trim() } : {}),
          }
        : {
            ...(partnerKey.trim() ? { partnerKey: partnerKey.trim() } : {}),
            ...(apiSecret.trim() ? { apiSecret: apiSecret.trim() } : {}),
          };

      await api<{ connection: SafeMarketplaceConnection }>('/api/marketplaces/connections', {
        method: 'PUT',
        headers: { 'X-BillMint-Owner': owner },
        body: JSON.stringify({
          marketplace: connection.marketplace,
          mode,
          enabled,
          sellerId: sellerId.trim(),
          ...(isAmazon ? { marketplaceRegionId: regionId.trim() || DEFAULT_AMAZON_MARKETPLACE_ID } : {}),
          ...(Object.keys(credentials).length ? { credentials } : {}),
        }),
      });
      setLwaClientId('');
      setLwaClientSecret('');
      setLwaRefreshToken('');
      setPartnerKey('');
      setApiSecret('');
      setSaved(true);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save connection.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View className="bg-card border border-border rounded-2xl p-4 gap-3">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <Text className="text-lg font-bold text-foreground">
            {isAmazon ? t('Amazon') : t('Myntra')}
          </Text>
          <Badge variant={mode === 'api' ? 'primary' : 'success'} className="shrink-0">
            {mode === 'api' ? t('Direct Seller API') : t('CSV Stock Feed (Free)')}
          </Badge>
        </View>
        <View className="flex-row items-center gap-2">
          <Text className="text-xs text-muted-foreground">{t('Enabled')}</Text>
          <Switch
            value={enabled}
            onValueChange={(val) => {
              setEnabled(val);
              setSaved(false);
            }}
            trackColor={{ false: '#e2e8f0', true: '#ccfbf1' }}
            thumbColor={enabled ? '#0d9488' : '#f8fafc'}
          />
        </View>
      </View>

      <View className="flex-row gap-2">
        <Pressable
          onPress={() => {
            setMode('csv');
            setSaved(false);
            setError(undefined);
          }}
          className={`flex-1 py-2.5 px-3 rounded-xl border items-center ${
            mode === 'csv' ? 'bg-primary border-primary' : 'bg-muted border-border'
          }`}
        >
          <Text className={`text-xs font-semibold ${mode === 'csv' ? 'text-white' : 'text-foreground'}`}>
            {t('CSV Stock Feed (Free)')}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setMode('api');
            setSaved(false);
            setError(undefined);
          }}
          className={`flex-1 py-2.5 px-3 rounded-xl border items-center ${
            mode === 'api' ? 'bg-primary border-primary' : 'bg-muted border-border'
          }`}
        >
          <Text className={`text-xs font-semibold ${mode === 'api' ? 'text-white' : 'text-foreground'}`}>
            {t('Direct Seller API')}
          </Text>
        </Pressable>
      </View>

      {mode === 'csv' ? (
        <Text className="text-sm text-muted-foreground">
          {t('No API approval needed. Export stock CSV and upload in Seller Central or Partner Portal.')}
        </Text>
      ) : (
        <View className="gap-3">
          <Input
            label={t('Seller ID')}
            accessibilityLabel={`${connection.marketplace} ${t('Seller ID')}`}
            value={sellerId}
            onChangeText={(val) => {
              setSellerId(val);
              setSaved(false);
              setError(undefined);
            }}
            autoCapitalize="characters"
            autoCorrect={false}
          />
          {isAmazon ? (
            <>
              <Input
                label={t('Marketplace ID')}
                accessibilityLabel={t('Marketplace ID')}
                value={regionId}
                onChangeText={(val) => {
                  setRegionId(val);
                  setSaved(false);
                }}
                autoCapitalize="characters"
                autoCorrect={false}
              />
              <Input
                label={t('LWA Client ID')}
                accessibilityLabel={t('LWA Client ID')}
                placeholder={
                  connection.credentialHints.lwaClientId
                    ? `${connection.credentialHints.lwaClientId} (${t('Saved (leave blank to keep)')})`
                    : 'amzn1.application-oa2-client...'
                }
                value={lwaClientId}
                onChangeText={(val) => {
                  setLwaClientId(val);
                  setSaved(false);
                }}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Input
                label={t('LWA Client Secret')}
                accessibilityLabel={t('LWA Client Secret')}
                placeholder={
                  connection.credentialHints.hasClientSecret ? t('Saved (leave blank to keep)') : ''
                }
                value={lwaClientSecret}
                onChangeText={(val) => {
                  setLwaClientSecret(val);
                  setSaved(false);
                }}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Input
                label={t('LWA Refresh Token')}
                accessibilityLabel={t('LWA Refresh Token')}
                placeholder={
                  connection.credentialHints.hasRefreshToken ? t('Saved (leave blank to keep)') : ''
                }
                value={lwaRefreshToken}
                onChangeText={(val) => {
                  setLwaRefreshToken(val);
                  setSaved(false);
                }}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />
            </>
          ) : (
            <>
              <Input
                label={t('Partner Key')}
                accessibilityLabel={t('Partner Key')}
                placeholder={
                  connection.credentialHints.partnerKey
                    ? `${connection.credentialHints.partnerKey} (${t('Saved (leave blank to keep)')})`
                    : ''
                }
                value={partnerKey}
                onChangeText={(val) => {
                  setPartnerKey(val);
                  setSaved(false);
                }}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Input
                label={t('API Secret')}
                accessibilityLabel={t('API Secret')}
                placeholder={
                  connection.credentialHints.hasApiSecret ? t('Saved (leave blank to keep)') : ''
                }
                value={apiSecret}
                onChangeText={(val) => {
                  setApiSecret(val);
                  setSaved(false);
                }}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />
            </>
          )}
        </View>
      )}

      {error && <Text className="text-sm text-destructive">{error}</Text>}
      {saved && <Text className="text-sm text-success">{t('Connection saved.')}</Text>}

      <Button onPress={save} loading={saving} size="sm">
        {t('Save Connection')}
      </Button>
    </View>
  );
}

export default function MarketplaceSyncScreen() {
  const { t } = useLanguage();
  const { owner, online, shop } = useBillingSession();
  const [activeTab, setActiveTab] = useState<Tab>('queue');
  const [search, setSearch] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [exporting, setExporting] = useState<Marketplace | null>(null);
  const [banner, setBanner] = useState<{ text: string; isError?: boolean }>();

  const { data: connections, refresh: refreshConnections } = useMarketplaceConnections();
  const { data: mappings, refresh: refreshMappings } = useMarketplaceMappings();
  const { data: jobs, refresh: refreshJobs } = useMarketplaceSyncJobs();
  const { data: products, refresh: refreshProducts } = useProducts();

  // SKU mapping modal state
  const [mappingTarget, setMappingTarget] = useState<{
    marketplace: Marketplace;
    productVariantId: string;
    productName: string;
    variantName: string;
    billmintSku: string;
    existing?: MarketplaceMappingItem;
  } | null>(null);
  const [externalSku, setExternalSku] = useState('');
  const [externalProductId, setExternalProductId] = useState('');
  const [savingMapping, setSavingMapping] = useState(false);
  const [mappingError, setMappingError] = useState<string>();

  // CSV import modal state
  const [showImportModal, setShowImportModal] = useState(false);
  const [importMarketplace, setImportMarketplace] = useState<Marketplace>('amazon');
  const [importCsvText, setImportCsvText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string>();

  const summary = useMemo(() => {
    const counts = { pending: 0, synced: 0, failed: 0 };
    for (const job of jobs ?? []) counts[job.status]++;
    return counts;
  }, [jobs]);

  const mappingLookup = useMemo(() => {
    const map = new Map<string, MarketplaceMappingItem>();
    for (const item of mappings ?? []) {
      map.set(`${item.productVariantId}:${item.marketplace}`, item);
    }
    return map;
  }, [mappings]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return products ?? [];
    return (products ?? []).filter((product) => {
      if (product.name.toLowerCase().includes(query) || product.sku.toLowerCase().includes(query)) {
        return true;
      }
      return product.variants.some((variant) => {
        const amazon = mappingLookup.get(`${variant.id}:amazon`);
        const myntra = mappingLookup.get(`${variant.id}:myntra`);
        return (
          variant.sku.toLowerCase().includes(query) ||
          variant.name.toLowerCase().includes(query) ||
          amazon?.externalSku.toLowerCase().includes(query) ||
          myntra?.externalSku.toLowerCase().includes(query)
        );
      });
    });
  }, [products, search, mappingLookup]);

  if (shop && !shop.permissions.canManageMarketplaces) {
    return (
      <ScreenWrapper>
        <Header title={t('Marketplace Sync')} />
        <View className="px-4 py-8">
          <View className="bg-card border border-border rounded-2xl p-5 gap-2">
            <Text className="text-base font-semibold text-foreground">{t('Owner access required')}</Text>
            <Text className="text-sm text-muted-foreground">
              {t('Only the shop owner can manage marketplace sync.')}
            </Text>
          </View>
        </View>
      </ScreenWrapper>
    );
  }

  function refreshAll() {
    refreshConnections();
    refreshMappings();
    refreshJobs();
    refreshProducts();
  }

  async function handleSyncNow(jobIds?: string[]) {
    if (!owner) return;
    setSyncing(true);
    setBanner(undefined);
    try {
      const result = await api<{
        synced: number;
        failed: number;
        csvPending: number;
        skipped: number;
      }>('/api/marketplaces/sync', {
        method: 'POST',
        headers: { 'X-BillMint-Owner': owner },
        body: JSON.stringify({ ...(jobIds ? { jobIds } : {}), retryFailed: true }),
      });
      refreshJobs();
      refreshConnections();
      if (result.synced > 0 && result.failed === 0 && result.csvPending === 0) {
        setBanner({ text: `${t('Synced')}: ${result.synced}` });
      } else if (result.csvPending > 0 && result.synced === 0 && result.failed === 0) {
        setBanner({
          text: t('No API approval needed. Export stock CSV and upload in Seller Central or Partner Portal.'),
        });
      } else {
        setBanner({
          text: `${t('Synced')}: ${result.synced} · ${t('Failed')}: ${result.failed} · ${t('Pending')}: ${result.csvPending}`,
          isError: result.failed > 0,
        });
      }
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : 'Sync failed.',
        isError: true,
      });
    } finally {
      setSyncing(false);
    }
  }

  async function handleExportCsv(marketplace: Marketplace) {
    if (!owner) return;
    setExporting(marketplace);
    setBanner(undefined);
    try {
      const data = await api<{
        filename: string;
        csv: string;
        rowCount: number;
        markedSynced: number;
      }>(`/api/marketplaces/csv?marketplace=${marketplace}&markSynced=true`, {
        headers: { 'X-BillMint-Owner': owner },
      });
      if (data.rowCount === 0) {
        setBanner({
          text: t('No sync jobs yet. Map a product variant to Amazon or Myntra to start syncing stock.'),
          isError: true,
        });
        return;
      }
      await shareCsvExport(data.filename, data.csv);
      refreshJobs();
      refreshConnections();
      setBanner({ text: `${data.filename} (${data.rowCount})` });
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : 'Could not export stock CSV.',
        isError: true,
      });
    } finally {
      setExporting(null);
    }
  }

  function openMappingModal(
    marketplace: Marketplace,
    productName: string,
    variant: { id: string; name: string; sku: string },
    existing?: MarketplaceMappingItem,
  ) {
    setMappingTarget({
      marketplace,
      productVariantId: variant.id,
      productName,
      variantName: variant.name,
      billmintSku: variant.sku,
      existing,
    });
    setExternalSku(existing?.externalSku ?? variant.sku);
    setExternalProductId(existing?.externalProductId ?? '');
    setMappingError(undefined);
  }

  async function saveMapping() {
    if (!owner || !mappingTarget) return;
    setSavingMapping(true);
    setMappingError(undefined);
    try {
      await api('/api/marketplaces/mappings', {
        method: 'POST',
        headers: { 'X-BillMint-Owner': owner },
        body: JSON.stringify({
          marketplace: mappingTarget.marketplace,
          productVariantId: mappingTarget.productVariantId,
          externalSku: externalSku.trim(),
          externalProductId: externalProductId.trim() || null,
        }),
      });
      setMappingTarget(null);
      refreshMappings();
      refreshJobs();
    } catch (err) {
      setMappingError(err instanceof Error ? err.message : 'Could not save mapping.');
    } finally {
      setSavingMapping(false);
    }
  }

  async function removeMapping(id: string) {
    if (!owner) return;
    try {
      await api(`/api/marketplaces/mappings/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'X-BillMint-Owner': owner },
      });
      refreshMappings();
      refreshJobs();
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : 'Could not remove mapping.',
        isError: true,
      });
    }
  }

  async function submitCsvImport() {
    if (!owner) return;
    setImporting(true);
    setImportError(undefined);
    try {
      const result = await api<{
        updated: number;
        mappingsCreated: number;
        unmatchedSkus: string[];
        errors: string[];
      }>('/api/marketplaces/csv', {
        method: 'POST',
        headers: { 'X-BillMint-Owner': owner },
        body: JSON.stringify({ marketplace: importMarketplace, csv: importCsvText }),
      });
      setShowImportModal(false);
      setImportCsvText('');
      await refreshBillingResource(owner, 'products');
      refreshAll();
      setBanner({
        text: `${t('Synced')}: ${result.updated}${result.unmatchedSkus.length ? ` · Unmatched: ${result.unmatchedSkus.length}` : ''}`,
      });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not import CSV.');
    } finally {
      setImporting(false);
    }
  }

  function renderJobCard(job: MarketplaceSyncJobItem) {
    const statusVariant =
      job.status === 'synced' ? 'success' : job.status === 'failed' ? 'destructive' : 'warning';
    const statusLabel =
      job.status === 'synced' ? t('Synced') : job.status === 'failed' ? t('Failed') : t('Pending');
    return (
      <View key={job.id} className="bg-card border border-border rounded-2xl p-4 gap-2">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-2 flex-1 min-w-0">
            <Badge variant={job.marketplace === 'amazon' ? 'warning' : 'primary'} className="shrink-0">
              {job.marketplace === 'amazon' ? t('Amazon') : t('Myntra')}
            </Badge>
            <Text className="text-sm font-semibold text-foreground flex-1" numberOfLines={1}>
              {job.productName} ({job.variantName})
            </Text>
          </View>
          <Badge variant={statusVariant} className="shrink-0">
            {statusLabel}
          </Badge>
        </View>
        <View className="flex-row items-center justify-between">
          <Text className="text-xs text-muted-foreground">
            SKU: {job.externalSku}
            {job.externalProductId ? ` · ${job.externalProductId}` : ''}
          </Text>
          <Text className="text-sm font-bold text-foreground">
            {t('Target qty: {qty}', { qty: job.targetQuantity })}
          </Text>
        </View>
        {job.lastError && <Text className="text-xs text-destructive">{job.lastError}</Text>}
        {job.status === 'failed' && (
          <View className="pt-1">
            <Button
              size="sm"
              variant="outline"
              loading={syncing}
              onPress={() => handleSyncNow([job.id])}
            >
              {t('Retry')}
            </Button>
          </View>
        )}
      </View>
    );
  }

  return (
    <ScreenWrapper contentClassName="pb-12">
      <Header title={t('Marketplace Sync')} />

      <View className="px-4 gap-4">
        {!online && (
          <View className="bg-muted border border-border rounded-2xl p-4">
            <Text className="text-sm text-muted-foreground">
              {t('Reconnect to manage marketplace sync.')}
            </Text>
          </View>
        )}

        {/* Segmented tabs (avoid conditional shadow-sm for Android NativeWind stability) */}
        <View className="flex-row bg-muted p-1 rounded-2xl gap-1">
          {([
            ['queue', t('Sync Queue')],
            ['mappings', t('SKU Map')],
            ['connections', t('Connections')],
          ] as const).map(([key, label]) => (
            <Pressable
              key={key}
              onPress={() => setActiveTab(key)}
              className={`flex-1 py-2.5 rounded-xl items-center ${
                activeTab === key ? 'bg-primary' : 'bg-transparent'
              }`}
            >
              <Text
                className={`text-sm font-medium text-center w-full ${
                  activeTab === key ? 'text-white' : 'text-foreground'
                }`}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>

        {banner && (
          <View
            className={`rounded-2xl p-3 border ${
              banner.isError
                ? 'bg-destructive-light border-destructive'
                : 'bg-primary-light border-primary'
            }`}
          >
            <Text className={`text-sm ${banner.isError ? 'text-destructive' : 'text-primary'}`}>
              {banner.text}
            </Text>
          </View>
        )}

        {activeTab === 'queue' && (
          <View className="gap-4">
            <View className="flex-row gap-3">
              <SummaryPill
                label={t('Pending')}
                value={summary.pending}
                textColor={colors.light.warning}
                bgColor={colors.light.warningLight}
              />
              <SummaryPill
                label={t('Synced')}
                value={summary.synced}
                textColor={colors.light.success}
                bgColor={colors.light.successLight}
              />
              <SummaryPill
                label={t('Failed')}
                value={summary.failed}
                textColor={colors.light.destructive}
                bgColor={colors.light.destructiveLight}
              />
            </View>

            <View className="gap-2">
              <Button
                onPress={() => handleSyncNow()}
                loading={syncing}
                disabled={!online || !(jobs && jobs.length)}
              >
                {t('Sync Now')}
              </Button>
              <View className="flex-row gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  loading={exporting === 'amazon'}
                  disabled={!online}
                  onPress={() => handleExportCsv('amazon')}
                >
                  {t('Export Amazon CSV')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  loading={exporting === 'myntra'}
                  disabled={!online}
                  onPress={() => handleExportCsv('myntra')}
                >
                  {t('Export Myntra CSV')}
                </Button>
              </View>
              <Button
                variant="outline"
                size="sm"
                disabled={!online}
                onPress={() => {
                  setImportError(undefined);
                  setShowImportModal(true);
                }}
              >
                {t('Import Stock CSV')}
              </Button>
            </View>

            {jobs && jobs.length > 0 ? (
              <View className="gap-3">{jobs.map(renderJobCard)}</View>
            ) : (
              <View className="bg-card border border-border rounded-2xl p-6 items-center gap-3">
                <Text className="text-sm text-muted-foreground text-center">
                  {t('No sync jobs yet. Map a product variant to Amazon or Myntra to start syncing stock.')}
                </Text>
                <Button size="sm" onPress={() => setActiveTab('mappings')}>
                  {t('Map SKU')}
                </Button>
              </View>
            )}
          </View>
        )}

        {activeTab === 'mappings' && (
          <View className="gap-3">
            <Input
              placeholder={t('Search')}
              accessibilityLabel={t('Search')}
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {filteredProducts.length === 0 ? (
              <View className="bg-card border border-border rounded-2xl p-6 items-center">
                <Text className="text-sm text-muted-foreground">{t('No products in inventory yet.')}</Text>
              </View>
            ) : (
              filteredProducts.map((product) => (
                <View key={product.id} className="bg-card border border-border rounded-2xl p-4 gap-3">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-base font-bold text-foreground">{product.name}</Text>
                    <Text className="text-xs text-muted-foreground">{product.sku}</Text>
                  </View>
                  {product.variants.map((variant) => {
                    const amazonMap = mappingLookup.get(`${variant.id}:amazon`);
                    const myntraMap = mappingLookup.get(`${variant.id}:myntra`);
                    return (
                      <View
                        key={variant.id}
                        className="border-t border-border pt-3 gap-2"
                      >
                        <View className="flex-row items-center justify-between">
                          <Text className="text-sm font-semibold text-foreground">
                            {variant.name} · {variant.sku}
                          </Text>
                          <Text className="text-xs text-muted-foreground">
                            {t('Stock: {qty}', { qty: variantStock(variant) })}
                          </Text>
                        </View>
                        <View className="flex-row gap-2">
                          <View className="flex-1 bg-muted rounded-xl p-2.5 gap-1.5">
                            <Text className="text-xs font-semibold text-foreground">{t('Amazon')}</Text>
                            {amazonMap ? (
                              <>
                                <Text className="text-xs text-primary font-medium" numberOfLines={1}>
                                  {amazonMap.externalSku}
                                </Text>
                                <View className="flex-row gap-2">
                                  <Pressable
                                    onPress={() => openMappingModal('amazon', product.name, variant, amazonMap)}
                                  >
                                    <Text className="text-xs font-semibold text-primary">{t('Edit')}</Text>
                                  </Pressable>
                                  <Pressable onPress={() => removeMapping(amazonMap.id)}>
                                    <Text className="text-xs font-semibold text-destructive">{t('Remove')}</Text>
                                  </Pressable>
                                </View>
                              </>
                            ) : (
                              <Pressable
                                onPress={() => openMappingModal('amazon', product.name, variant)}
                              >
                                <Text className="text-xs font-semibold text-primary">+ {t('Map SKU')}</Text>
                              </Pressable>
                            )}
                          </View>

                          <View className="flex-1 bg-muted rounded-xl p-2.5 gap-1.5">
                            <Text className="text-xs font-semibold text-foreground">{t('Myntra')}</Text>
                            {myntraMap ? (
                              <>
                                <Text className="text-xs text-primary font-medium" numberOfLines={1}>
                                  {myntraMap.externalSku}
                                </Text>
                                <View className="flex-row gap-2">
                                  <Pressable
                                    onPress={() => openMappingModal('myntra', product.name, variant, myntraMap)}
                                  >
                                    <Text className="text-xs font-semibold text-primary">{t('Edit')}</Text>
                                  </Pressable>
                                  <Pressable onPress={() => removeMapping(myntraMap.id)}>
                                    <Text className="text-xs font-semibold text-destructive">{t('Remove')}</Text>
                                  </Pressable>
                                </View>
                              </>
                            ) : (
                              <Pressable
                                onPress={() => openMappingModal('myntra', product.name, variant)}
                              >
                                <Text className="text-xs font-semibold text-primary">+ {t('Map SKU')}</Text>
                              </Pressable>
                            )}
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              ))
            )}
          </View>
        )}

        {activeTab === 'connections' && owner && (
          <View className="gap-4">
            {(connections ?? []).map((connection) => (
              <ConnectionCard
                key={connection.marketplace}
                connection={connection}
                owner={owner}
                onSaved={refreshConnections}
              />
            ))}
          </View>
        )}
      </View>

      {/* SKU Mapping Modal */}
      <Modal
        visible={Boolean(mappingTarget)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setMappingTarget(null)}
      >
        <ScreenWrapper>
          <Header
            title={
              mappingTarget
                ? `${mappingTarget.marketplace === 'amazon' ? t('Amazon') : t('Myntra')} · ${t('Map SKU')}`
                : t('Map SKU')
            }
            onBack={() => setMappingTarget(null)}
          />
          {mappingTarget && (
            <View className="px-4 gap-4">
              <View className="bg-muted rounded-2xl p-3">
                <Text className="text-sm font-semibold text-foreground">
                  {mappingTarget.productName} ({mappingTarget.variantName})
                </Text>
                <Text className="text-xs text-muted-foreground">{mappingTarget.billmintSku}</Text>
              </View>
              <Input
                label={
                  mappingTarget.marketplace === 'amazon' ? t('Amazon Seller SKU') : t('Myntra SKU')
                }
                accessibilityLabel={
                  mappingTarget.marketplace === 'amazon' ? t('Amazon Seller SKU') : t('Myntra SKU')
                }
                value={externalSku}
                onChangeText={setExternalSku}
                autoCapitalize="characters"
                autoCorrect={false}
              />
              <Input
                label={
                  mappingTarget.marketplace === 'amazon'
                    ? t('ASIN (optional)')
                    : t('Style ID (optional)')
                }
                accessibilityLabel={
                  mappingTarget.marketplace === 'amazon'
                    ? t('ASIN (optional)')
                    : t('Style ID (optional)')
                }
                value={externalProductId}
                onChangeText={setExternalProductId}
                autoCapitalize="characters"
                autoCorrect={false}
              />
              {mappingError && <Text className="text-sm text-destructive">{mappingError}</Text>}
              <Button onPress={saveMapping} loading={savingMapping} disabled={!externalSku.trim()}>
                {t('Save Mapping')}
              </Button>
            </View>
          )}
        </ScreenWrapper>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        visible={showImportModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowImportModal(false)}
      >
        <ScreenWrapper>
          <Header title={t('Import Stock CSV')} onBack={() => setShowImportModal(false)} />
          <View className="px-4 gap-4">
            <View className="flex-row gap-2">
              {(['amazon', 'myntra'] as const).map((mkt) => (
                <Pressable
                  key={mkt}
                  onPress={() => setImportMarketplace(mkt)}
                  className={`flex-1 py-2.5 rounded-xl border items-center ${
                    importMarketplace === mkt ? 'bg-primary border-primary' : 'bg-muted border-border'
                  }`}
                >
                  <Text
                    className={`text-sm font-semibold ${
                      importMarketplace === mkt ? 'text-white' : 'text-foreground'
                    }`}
                  >
                    {mkt === 'amazon' ? t('Amazon') : t('Myntra')}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View className="gap-1.5">
              <Text className="text-sm font-medium text-foreground">{t('Paste CSV stock feed')}</Text>
              <TextInput
                multiline
                numberOfLines={8}
                value={importCsvText}
                onChangeText={setImportCsvText}
                placeholder={
                  importMarketplace === 'amazon'
                    ? 'sku,quantity,asin\nAMZ-KURTI-L,12,B09XYZ1234'
                    : 'sku_code,style_id,inventory_count\nMYN-KURTI-L,STY101,12'
                }
                placeholderTextColor="#94a3b8"
                textAlignVertical="top"
                autoCapitalize="none"
                autoCorrect={false}
                className="bg-card border border-border rounded-2xl p-3.5 text-sm text-foreground min-h-[160px]"
              />
            </View>

            {importError && <Text className="text-sm text-destructive">{importError}</Text>}

            <Button
              onPress={submitCsvImport}
              loading={importing}
              disabled={!importCsvText.trim()}
            >
              {t('Import CSV')}
            </Button>
          </View>
        </ScreenWrapper>
      </Modal>
    </ScreenWrapper>
  );
}
