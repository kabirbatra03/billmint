import { Pressable, Text, ActivityIndicator } from 'react-native';
import { colors } from '@/constants/colors';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface ButtonProps {
  children: React.ReactNode;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  textClassName?: string;
}

export function Button({
  children,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled,
  loading,
  className,
  textClassName,
}: ButtonProps) {
  const baseStyles = 'items-center justify-center rounded-2xl font-semibold active:opacity-90';

  const variantStyles = {
    primary: 'bg-primary',
    secondary: 'bg-muted',
    outline: 'bg-card border border-border',
    ghost: 'bg-transparent',
    danger: 'bg-destructive',
    success: 'bg-success',
  };

  const sizeStyles = {
    sm: 'px-4 py-2.5',
    md: 'px-6 py-3.5',
    lg: 'px-6 py-4',
  };

  const textStyles = {
    primary: 'text-primary-foreground',
    secondary: 'text-secondary-foreground',
    outline: 'text-foreground',
    ghost: 'text-primary',
    danger: 'text-destructive-foreground',
    success: 'text-success-foreground',
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      className={cn(
        baseStyles,
        variantStyles[variant],
        sizeStyles[size],
        (disabled || loading) && 'opacity-50',
        className
      )}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' || variant === 'success' ? '#ffffff' : colors.light.primary} />
      ) : (
        <Text className={cn(textStyles[variant], 'font-semibold', textClassName)}>{children}</Text>
      )}
    </Pressable>
  );
}
