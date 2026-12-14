import { View, Text } from 'react-native';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'primary' | 'success' | 'warning' | 'destructive' | 'secondary';
  className?: string;
}

export function Badge({ children, variant = 'primary', className }: BadgeProps) {
  const styles = {
    primary: 'bg-primary-light text-primary',
    success: 'bg-success-light text-success',
    warning: 'bg-warning-light text-warning',
    destructive: 'bg-destructive-light text-destructive',
    secondary: 'bg-muted text-muted-foreground',
  };

  const content = typeof children === 'string' ? children.replace(/ /g, '\u00A0') : children;

  return (
    <View className={cn('px-2.5 py-1 rounded-full self-start', styles[variant], className)}>
      <Text
        textBreakStrategy="simple"
        className={cn('text-xs font-medium', styles[variant].split(' ')[1])}
      >
        {content}
      </Text>
    </View>
  );
}
