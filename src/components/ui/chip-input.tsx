import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { colors, radius } from '@/theme/tokens';
import { Text } from './text';
import { Icon } from './icon';
import { Chip } from './chip';

export interface ChipInputProps {
  values: string[];
  onChange: (next: string[]) => void;
  /** Quick-add presets (e.g. S, M, L). Tapping toggles them in/out. */
  presets?: string[];
  placeholder?: string;
  autoCapitalize?: 'none' | 'words' | 'characters';
}

/**
 * Chip-based multi-value entry: tap presets to toggle, or type a custom value
 * and add it. Selected custom values render as removable chips. Used for a
 * product's sizes and colours.
 */
export function ChipInput({ values, onChange, presets = [], placeholder = 'Add…', autoCapitalize = 'characters' }: ChipInputProps) {
  const [draft, setDraft] = useState('');
  const has = (v: string) => values.some((x) => x.toLowerCase() === v.toLowerCase());
  const toggle = (v: string) =>
    has(v) ? onChange(values.filter((x) => x.toLowerCase() !== v.toLowerCase())) : onChange([...values, v]);
  const add = () => {
    const v = draft.trim();
    if (v && !has(v)) onChange([...values, v]);
    setDraft('');
  };
  // Selected values that aren't presets show as removable chips.
  const customs = values.filter((v) => !presets.some((p) => p.toLowerCase() === v.toLowerCase()));

  return (
    <View style={{ gap: 10 }}>
      {presets.length > 0 || customs.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {presets.map((p) => (
            <Chip key={p} label={p} active={has(p)} onPress={() => toggle(p)} />
          ))}
          {customs.map((c) => (
            <Pressable
              key={c}
              onPress={() => toggle(c)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.teal, borderColor: colors.teal, borderWidth: 1, borderRadius: radius.pill, paddingLeft: 14, paddingRight: 10, paddingVertical: 8 }}
            >
              <Text variant="captionStrong" color={colors.white} style={{ fontSize: 13 }}>
                {c}
              </Text>
              <Icon name="x" size={13} color={colors.white} />
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.tintSlate, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, borderCurve: 'continuous', paddingLeft: 14, paddingRight: 6, height: 46 }}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={add}
          blurOnSubmit={false}
          placeholder={placeholder}
          placeholderTextColor={colors.textTertiary}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          returnKeyType="done"
          style={{ flex: 1, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15, color: colors.textPrimary }}
        />
        <Pressable onPress={add} disabled={!draft.trim()} style={{ opacity: draft.trim() ? 1 : 0.4, width: 34, height: 34, borderRadius: radius.sm, backgroundColor: colors.tintTeal, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="plus" size={18} color={colors.teal} />
        </Pressable>
      </View>
    </View>
  );
}
