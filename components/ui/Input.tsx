import { View, Text, TextInput } from 'react-native';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { colors } from '@/constants/colors';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface InputProps extends React.ComponentProps<typeof TextInput> {
  label?: string;
  error?: string;
  containerClassName?: string;
  leftIcon?: React.ReactNode;
  variant?: 'default' | 'search';
}

export function Input({
  label,
  error,
  containerClassName,
  leftIcon,
  variant = 'default',
  className,
  ...props
}: InputProps) {
  return (
    <View className={cn('gap-2', containerClassName)}>
      {label && <Text className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</Text>}
      <View
        className={cn(
          'flex-row items-center bg-muted px-4 gap-3',
          variant === 'search' ? 'rounded-full py-3' : 'rounded-2xl py-3.5'
        )}
      >
        {leftIcon}
        <TextInput
          className={cn('flex-1 text-foreground text-base', className)}
          placeholderTextColor={colors.light.mutedForeground}
          {...props}
        />
      </View>
      {error && <Text className="text-xs text-destructive">{error}</Text>}
    </View>
  );
}
