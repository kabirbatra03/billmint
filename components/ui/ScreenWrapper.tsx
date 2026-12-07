import { View, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { OfflineBillingBanner } from '@/components/OfflineBillingBanner';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface ScreenWrapperProps {
  children: React.ReactNode;
  scroll?: boolean;
  className?: string;
  contentClassName?: string;
}

export function ScreenWrapper({
  children,
  scroll = true,
  className,
  contentClassName,
}: ScreenWrapperProps) {
  const insets = useSafeAreaInsets();
  const Wrapper = scroll ? ScrollView : View;

  return (
    <View className={cn('flex-1 bg-background font-sans', className)} style={{ paddingTop: insets.top }}>
      <OfflineBillingBanner />
      <Wrapper
        className="flex-1"
        contentContainerClassName={cn('pb-6', contentClassName)}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </Wrapper>
    </View>
  );
}
