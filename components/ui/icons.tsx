import type { ColorValue } from 'react-native';
import { Text } from 'react-native';

interface IconProps {
  size?: number;
  color?: ColorValue;
}

function Icon({ children, size = 24, color = '#000' }: IconProps & { children: string }) {
  return (
    <Text className="font-bold" style={{ fontSize: size, color, lineHeight: size * 1.1 }}>
      {children}
    </Text>
  );
}

export function Home({ size, color }: IconProps) {
  return <Icon size={size} color={color}>⌂</Icon>;
}

export function Stock({ size, color }: IconProps) {
  return <Icon size={size} color={color}>🧊</Icon>;
}

export function Scan({ size, color }: IconProps) {
  return <Icon size={size} color={color}>⦿</Icon>;
}

export function Cart({ size, color }: IconProps) {
  return <Icon size={size} color={color}>🛒</Icon>;
}

export function More({ size, color }: IconProps) {
  return <Icon size={size} color={color}>⋯</Icon>;
}

export function Settings({ size, color }: IconProps) {
  return <Icon size={size} color={color}>⚙</Icon>;
}

export function User({ size, color }: IconProps) {
  return <Icon size={size} color={color}>👤</Icon>;
}

export function Search({ size, color }: IconProps) {
  return <Icon size={size} color={color}>🔍</Icon>;
}

export function Plus({ size, color }: IconProps) {
  return <Icon size={size} color={color}>＋</Icon>;
}

export function ArrowLeft({ size, color }: IconProps) {
  return <Icon size={size} color={color}>←</Icon>;
}

export function ArrowRight({ size, color }: IconProps) {
  return <Icon size={size} color={color}>→</Icon>;
}

export function Close({ size, color }: IconProps) {
  return <Icon size={size} color={color}>✕</Icon>;
}

export function X({ size, color }: IconProps) {
  return <Icon size={size} color={color}>✕</Icon>;
}

export function Check({ size, color }: IconProps) {
  return <Icon size={size} color={color}>✓</Icon>;
}

export function Star({ size, color }: IconProps) {
  return <Icon size={size} color={color}>★</Icon>;
}

export function Camera({ size, color }: IconProps) {
  return <Icon size={size} color={color}>📷</Icon>;
}

export function Barcode({ size, color }: IconProps) {
  return <Icon size={size} color={color}>▮</Icon>;
}

export function Sparkles({ size, color }: IconProps) {
  return <Icon size={size} color={color}>✨</Icon>;
}

export function FileText({ size, color }: IconProps) {
  return <Icon size={size} color={color}>📝</Icon>;
}

export function Package({ size, color }: IconProps) {
  return <Icon size={size} color={color}>📦</Icon>;
}

export function Users({ size, color }: IconProps) {
  return <Icon size={size} color={color}>👥</Icon>;
}

export function WhatsApp({ size, color }: IconProps) {
  return <Icon size={size} color={color}>💬</Icon>;
}

export function Mail({ size, color }: IconProps) {
  return <Icon size={size} color={color}>✉</Icon>;
}

export function Message({ size, color }: IconProps) {
  return <Icon size={size} color={color}>💬</Icon>;
}

export function Share({ size, color }: IconProps) {
  return <Icon size={size} color={color}>↗</Icon>;
}

export function Copy({ size, color }: IconProps) {
  return <Icon size={size} color={color}>⎘</Icon>;
}

export function Warning({ size, color }: IconProps) {
  return <Icon size={size} color={color}>⚠</Icon>;
}

export function TrendUp({ size, color }: IconProps) {
  return <Icon size={size} color={color}>↗</Icon>;
}

export function Chart({ size, color }: IconProps) {
  return <Icon size={size} color={color}>📊</Icon>;
}

export function Bell({ size, color }: IconProps) {
  return <Icon size={size} color={color}>🔔</Icon>;
}

export function Globe({ size, color }: IconProps) {
  return <Icon size={size} color={color}>🌐</Icon>;
}

export function Shield({ size, color }: IconProps) {
  return <Icon size={size} color={color}>🛡</Icon>;
}

export function Help({ size, color }: IconProps) {
  return <Icon size={size} color={color}>?</Icon>;
}

export function LogOut({ size, color }: IconProps) {
  return <Icon size={size} color={color}>↪</Icon>;
}

export function ChevronRight({ size, color }: IconProps) {
  return <Icon size={size} color={color}>›</Icon>;
}

export function ChevronDown({ size, color }: IconProps) {
  return <Icon size={size} color={color}>⌄</Icon>;
}

export function Lock({ size, color }: IconProps) {
  return <Icon size={size} color={color}>🔒</Icon>;
}

export function Eye({ size, color }: IconProps) {
  return <Icon size={size} color={color}>👁</Icon>;
}

export function EyeOff({ size, color }: IconProps) {
  return <Icon size={size} color={color}>🙈</Icon>;
}

export function Minus({ size, color }: IconProps) {
  return <Icon size={size} color={color}>−</Icon>;
}

export function QrCode({ size, color }: IconProps) {
  return <Icon size={size} color={color}>▣</Icon>;
}

export function Send({ size, color }: IconProps) {
  return <Icon size={size} color={color}>➤</Icon>;
}

export function Mic({ size, color }: IconProps) {
  return <Icon size={size} color={color}>🎤</Icon>;
}

export function RefreshCw({ size, color }: IconProps) {
  return <Icon size={size} color={color}>↻</Icon>;
}

export function Wallet({ size, color }: IconProps) {
  return <Icon size={size} color={color}>👛</Icon>;
}
