import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { colors, radius } from '@/theme/tokens';
import { Text } from './text';
import { Icon } from './icon';

export interface ComboboxProps {
  value: string;
  onChangeText: (t: string) => void;
  /** Known values to suggest (e.g. existing categories). */
  options: string[];
  placeholder?: string;
  icon?: string;
}

/**
 * Searchable text input with create-on-type. Suggests matching `options` as you
 * type; if what you typed matches none, offers to use it as a new value. No
 * separate "create" step — the typed text IS the value.
 */
export function Combobox({ value, onChangeText, options, placeholder, icon = 'tag' }: ComboboxProps) {
  const [focused, setFocused] = useState(false);
  const q = value.trim().toLowerCase();
  const matches = options.filter((o) => o.toLowerCase().includes(q)).slice(0, 6);
  const exact = options.some((o) => o.toLowerCase() === q);
  const showCreate = q.length > 0 && !exact;
  const open = focused && (matches.length > 0 || showCreate);

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.tintSlate, borderWidth: 1, borderColor: focused ? colors.teal : colors.border, borderRadius: radius.md, borderCurve: 'continuous', paddingHorizontal: 14, height: 52 }}>
        <Icon name={icon} size={18} color={colors.textTertiary} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          placeholder={placeholder}
          placeholderTextColor={colors.textTertiary}
          autoCapitalize="words"
          autoCorrect={false}
          style={{ flex: 1, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15, color: colors.textPrimary }}
        />
        {value.length > 0 ? (
          <Pressable onPress={() => onChangeText('')} hitSlop={8}>
            <Icon name="x" size={16} color={colors.textTertiary} />
          </Pressable>
        ) : null}
      </View>

      {open ? (
        <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, borderCurve: 'continuous', overflow: 'hidden' }}>
          {showCreate ? (
            <Row icon="plus" label={`Create “${value.trim()}”`} accent onPress={() => setFocused(false)} />
          ) : null}
          {matches.map((o) => (
            <Row
              key={o}
              icon={o.toLowerCase() === q ? 'check' : undefined}
              label={o}
              onPress={() => {
                onChangeText(o);
                setFocused(false);
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Row({ label, icon, accent, onPress }: { label: string; icon?: string; accent?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 0.5, borderTopColor: colors.border }}
    >
      {icon ? <Icon name={icon} size={16} color={accent ? colors.teal : colors.textTertiary} /> : <View style={{ width: 16 }} />}
      <Text variant="body" color={accent ? colors.teal : colors.textPrimary}>
        {label}
      </Text>
    </Pressable>
  );
}
