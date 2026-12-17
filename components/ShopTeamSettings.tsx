import { useCallback, useEffect, useState } from 'react';
import { View, Text, Switch } from 'react-native';
import { api } from '@/lib/api';
import { useBillingSession } from '@/lib/billing-session';
import { clearBillingCache } from '@/lib/offline-billing';
import {
  formatJoinCode,
  isJoinCode,
  normalizeJoinCode,
  type ShopContext,
  type ShopInviteItem,
  type StaffMemberItem,
} from '@/lib/shop-access';
import { useCartStore } from '@/store/cartStore';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';

function PermissionToggle({
  label,
  subtitle,
  value,
  disabled,
  onValueChange,
}: {
  label: string;
  subtitle?: string;
  value: boolean;
  disabled?: boolean;
  onValueChange: (next: boolean) => void;
}) {
  return (
    <View className="flex-row items-center justify-between gap-3 py-1.5">
      <View className="flex-1">
        <Text className="text-sm font-medium text-foreground">{label}</Text>
        {subtitle && <Text className="text-xs text-muted-foreground">{subtitle}</Text>}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ false: '#e2e8f0', true: '#ccfbf1' }}
        thumbColor={value ? '#0d9488' : '#f8fafc'}
        ios_backgroundColor="#e2e8f0"
      />
    </View>
  );
}

export function ShopTeamSettings() {
  const { t } = useLanguage();
  const { owner, online, shop, joinCodeError, clearJoinCodeError, refreshShop } = useBillingSession();

  const [shopName, setShopName] = useState(shop?.shopName ?? '');
  const [savingName, setSavingName] = useState(false);
  const [nameSaved, setNameSaved] = useState(false);
  const [nameError, setNameError] = useState<string>();

  const [members, setMembers] = useState<StaffMemberItem[]>([]);
  const [invites, setInvites] = useState<ShopInviteItem[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [teamError, setTeamError] = useState<string>();

  const [inviteBill, setInviteBill] = useState(true);
  const [inviteInventory, setInviteInventory] = useState(false);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [inviteError, setInviteError] = useState<string>();
  const [busyId, setBusyId] = useState<string>();

  const [joinCode, setJoinCode] = useState('');
  const [joiningShop, setJoiningShop] = useState(false);
  const [joinError, setJoinError] = useState<string>();

  useEffect(() => {
    setShopName(shop?.shopName ?? '');
  }, [shop?.shopName]);

  const loadTeam = useCallback(async () => {
    if (!online || !shop?.permissions.canManageShop) return;
    setLoadingTeam(true);
    setTeamError(undefined);
    try {
      const response = await api<{ members: StaffMemberItem[]; invites: ShopInviteItem[] }>('/api/shop/members');
      setMembers(response.members);
      setInvites(response.invites);
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : t('Could not load team details.'));
    } finally {
      setLoadingTeam(false);
    }
  }, [online, shop?.permissions.canManageShop, t]);

  useEffect(() => {
    void loadTeam();
  }, [loadTeam]);

  const handleSaveShopName = async () => {
    const trimmed = shopName.trim();
    if (!trimmed) {
      setNameError(t('Enter a shop name.'));
      return;
    }
    setSavingName(true);
    setNameError(undefined);
    setNameSaved(false);
    try {
      await api<{ shop: ShopContext }>('/api/shop/me', {
        method: 'PATCH',
        body: JSON.stringify({ name: trimmed }),
      });
      await refreshShop();
      setNameSaved(true);
    } catch (err) {
      setNameError(err instanceof Error ? err.message : t('Could not save shop name.'));
    } finally {
      setSavingName(false);
    }
  };

  const handleCreateInvite = async () => {
    if (!inviteBill && !inviteInventory) {
      setInviteError(t('Select Billing, Inventory, or both.'));
      return;
    }
    setCreatingInvite(true);
    setInviteError(undefined);
    try {
      const response = await api<{ invite: ShopInviteItem }>('/api/shop/invites', {
        method: 'POST',
        body: JSON.stringify({ canBill: inviteBill, canInventory: inviteInventory }),
      });
      setInvites((current) => [response.invite, ...current]);
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : t('Could not create join code.'));
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    setBusyId(inviteId);
    setInviteError(undefined);
    try {
      await api(`/api/shop/invites/${inviteId}`, { method: 'DELETE' });
      setInvites((current) => current.filter((item) => item.id !== inviteId));
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : t('Could not revoke join code.'));
    } finally {
      setBusyId(undefined);
    }
  };

  const handleToggleMemberPermission = async (
    member: StaffMemberItem,
    field: 'canBill' | 'canInventory',
    nextValue: boolean,
  ) => {
    const canBill = field === 'canBill' ? nextValue : member.canBill;
    const canInventory = field === 'canInventory' ? nextValue : member.canInventory;
    if (!canBill && !canInventory) {
      setTeamError(t('Select Billing, Inventory, or both.'));
      return;
    }
    setBusyId(member.userId);
    setTeamError(undefined);
    try {
      const response = await api<{ member: StaffMemberItem }>(`/api/shop/members/${member.userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ canBill, canInventory }),
      });
      setMembers((current) =>
        current.map((item) => (item.userId === member.userId ? response.member : item))
      );
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : t('Could not update staff permissions.'));
    } finally {
      setBusyId(undefined);
    }
  };

  const handleRemoveMember = async (member: StaffMemberItem) => {
    setBusyId(member.userId);
    setTeamError(undefined);
    try {
      await api(`/api/shop/members/${member.userId}`, { method: 'DELETE' });
      setMembers((current) => current.filter((item) => item.userId !== member.userId));
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : t('Could not remove staff member.'));
    } finally {
      setBusyId(undefined);
    }
  };

  const handleJoinShop = async () => {
    const clean = normalizeJoinCode(joinCode);
    if (!isJoinCode(clean)) {
      setJoinError(t('Enter a valid 6-digit join code.'));
      return;
    }
    setJoiningShop(true);
    setJoinError(undefined);
    clearJoinCodeError();
    try {
      await api<{ shop: ShopContext }>('/api/shop/join', {
        method: 'POST',
        body: JSON.stringify({ code: clean }),
      });
      if (owner) await clearBillingCache(owner);
      useCartStore.getState().clearCart();
      setJoinCode('');
      await refreshShop();
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : t('Could not join shop.'));
    } finally {
      setJoiningShop(false);
    }
  };

  const staffMembers = members.filter((member) => member.role === 'staff');

  return (
    <View className="gap-4">
      {!online && (
        <View className="bg-card border border-border rounded-2xl p-4">
          <Text className="text-sm text-muted-foreground">
            {t('Reconnect to manage your shop team and join codes.')}
          </Text>
        </View>
      )}

      {online && (
        <>
          <View className="bg-card border border-border rounded-2xl p-4 gap-3">
            <Input
              label={t('Shop Name')}
              accessibilityLabel={t('Shop Name')}
              value={shopName}
              onChangeText={(value) => {
                setShopName(value);
                setNameSaved(false);
                setNameError(undefined);
              }}
              editable={!savingName}
              error={nameError}
            />
            <Button
              onPress={handleSaveShopName}
              loading={savingName}
              disabled={!shopName.trim() || shopName.trim() === (shop?.shopName ?? '')}
            >
              {t('Save shop name')}
            </Button>
            {nameSaved && (
              <Text className="text-sm text-muted-foreground">{t('Shop name saved.')}</Text>
            )}
          </View>

          <View className="bg-card border border-border rounded-2xl p-4 gap-3">
            <View className="gap-1">
              <Text className="text-base font-semibold text-foreground">{t('Invite Staff (Free 6-digit Code)')}</Text>
              <Text className="text-xs text-muted-foreground">
                {t('Share a 6-digit code with your employee to sign up and join your shop. Codes expire in 24 hours.')}
              </Text>
            </View>

            <PermissionToggle
              label={t('Billing')}
              subtitle={t('Scan items, checkout & manage udhaar')}
              value={inviteBill}
              disabled={creatingInvite}
              onValueChange={setInviteBill}
            />
            <PermissionToggle
              label={t('Inventory')}
              subtitle={t('Scan, add & update stock')}
              value={inviteInventory}
              disabled={creatingInvite}
              onValueChange={setInviteInventory}
            />

            {inviteError && <Text className="text-sm text-destructive">{inviteError}</Text>}

            <Button
              onPress={handleCreateInvite}
              loading={creatingInvite}
              disabled={!inviteBill && !inviteInventory}
            >
              {t('Generate 6-digit join code')}
            </Button>

            {invites.length > 0 && (
              <View className="gap-2 pt-2 border-t border-border">
                <Text className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {t('Active Join Codes')}
                </Text>
                {invites.map((invite) => (
                  <View
                    key={invite.id}
                    className="flex-row items-center justify-between gap-3 bg-muted/60 rounded-xl px-3 py-2.5"
                  >
                    <View className="flex-1 gap-1">
                      <Text className="text-lg font-bold tracking-widest text-foreground">
                        {formatJoinCode(invite.code)}
                      </Text>
                      <View className="flex-row flex-wrap gap-1.5">
                        {invite.canBill && <Badge variant="success">{t('Billing')}</Badge>}
                        {invite.canInventory && <Badge variant="secondary">{t('Inventory')}</Badge>}
                      </View>
                    </View>
                    <Button
                      variant="outline"
                      size="sm"
                      loading={busyId === invite.id}
                      onPress={() => handleRevokeInvite(invite.id)}
                    >
                      {t('Revoke')}
                    </Button>
                  </View>
                ))}
              </View>
            )}
          </View>

          <View className="bg-card border border-border rounded-2xl p-4 gap-3">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-semibold text-foreground">{t('Staff Members')}</Text>
              <Badge variant="secondary">{String(staffMembers.length)}</Badge>
            </View>

            {teamError && <Text className="text-sm text-destructive">{teamError}</Text>}

            {loadingTeam && members.length === 0 ? (
              <Text className="text-sm text-muted-foreground">{t('Loading team…')}</Text>
            ) : staffMembers.length === 0 ? (
              <Text className="text-sm text-muted-foreground">
                {t('No staff members yet. Generate a 6-digit join code above to add employees.')}
              </Text>
            ) : (
              <View className="gap-3">
                {staffMembers.map((member) => (
                  <View
                    key={member.userId}
                    className="border border-border rounded-xl p-3 gap-2"
                  >
                    <View className="flex-row items-center justify-between gap-2">
                      <View className="flex-1">
                        <Text className="text-sm font-semibold text-foreground">{member.name}</Text>
                        <Text className="text-xs text-muted-foreground">{member.email}</Text>
                      </View>
                      <Button
                        variant="danger"
                        size="sm"
                        loading={busyId === member.userId}
                        onPress={() => handleRemoveMember(member)}
                      >
                        {t('Remove')}
                      </Button>
                    </View>

                    <PermissionToggle
                      label={t('Billing')}
                      value={member.canBill}
                      disabled={busyId === member.userId}
                      onValueChange={(next) => handleToggleMemberPermission(member, 'canBill', next)}
                    />
                    <PermissionToggle
                      label={t('Inventory')}
                      value={member.canInventory}
                      disabled={busyId === member.userId}
                      onValueChange={(next) => handleToggleMemberPermission(member, 'canInventory', next)}
                    />
                  </View>
                ))}
              </View>
            )}
          </View>

          {shop?.canJoinShop && (
            <View className="bg-card border border-border rounded-2xl p-4 gap-3">
              <View className="gap-1">
                <Text className="text-base font-semibold text-foreground">{t('Join Another Shop')}</Text>
                <Text className="text-xs text-muted-foreground">
                  {t('Have a 6-digit join code from a shop owner? Enter it here to join their team.')}
                </Text>
              </View>
              <Input
                label={t('Shop Join Code')}
                placeholder="000000"
                value={joinCode}
                onChangeText={(value) => {
                  setJoinCode(normalizeJoinCode(value));
                  setJoinError(undefined);
                }}
                keyboardType="number-pad"
                maxLength={6}
                error={joinError ?? joinCodeError}
              />
              <Button onPress={handleJoinShop} loading={joiningShop} disabled={!joinCode.trim()}>
                {joiningShop ? t('Joining shop...') : t('Join Shop')}
              </Button>
            </View>
          )}
        </>
      )}
    </View>
  );
}
