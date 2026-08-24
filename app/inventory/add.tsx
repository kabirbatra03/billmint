import { useState, useCallback } from 'react';
import { Alert } from 'react-native';
import { View, Text, Pressable, TextInput, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useNavigation } from 'expo-router';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Camera, Send, ChevronDown, ChevronRight, Sparkles } from '@/components/ui/icons';
import { colors } from '@/constants/colors';
import { categories, type Category } from '@/constants/mockData';

type TabMode = 'AI' | 'Form';
type ProductType = 'Free Size / Single' | 'Has Sizes' | 'Has Colours' | 'Custom Variants';
type Unit = 'pcs' | 'kg' | 'm' | 'box';
type GstRate = '0%' | '5%' | '12%' | '18%' | '28%';

const productTypes: ProductType[] = [
  'Free Size / Single',
  'Has Sizes',
  'Has Colours',
  'Custom Variants',
];

const units: Unit[] = ['pcs', 'kg', 'm', 'box'];
const gstRates: GstRate[] = ['0%', '5%', '12%', '18%', '28%'];

const aiExamples = [
  '“Add 50 Banarasi kurtis in size L and XL, cost ₹1200, selling ₹2499.”',
  '“Purchased 30 Linen shirts size M and L at ₹950 each, sell at ₹1899.”',
  '“Restock Cotton printed kurtis 20 pieces all sizes, cost ₹650, MRP ₹1299.”',
];

function Toggle({
  options,
  value,
  onChange,
}: {
  options: readonly string[];
  value: string;
  onChange: (value: any) => void;
}) {
  return (
    <View className="flex-row bg-muted rounded-full p-1">
      {options.map((option) => {
        const active = value === option;
        return (
          <Pressable
            key={option}
            onPress={() => onChange(option)}
            className={`flex-1 py-2 rounded-full items-center justify-center ${
              active ? 'bg-card shadow-sm' : ''
            }`}
          >
            <Text className={`text-sm font-semibold ${active ? 'text-primary' : 'text-muted-foreground'}`}>
              {option}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ChipGroup<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {options.map((option) => {
        const active = value === option;
        return (
          <Pressable
            key={option}
            onPress={() => onChange(option)}
            className={`px-4 py-2 rounded-full border ${
              active ? 'bg-primary border-primary' : 'bg-card border-border'
            }`}
          >
            <Text className={`text-sm font-medium ${active ? 'text-white' : 'text-foreground'}`}>
              {option}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function AddItemScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<TabMode>('AI');

  const goBackSafe = useCallback(() => {
    if (navigation.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/stock' as any);
    }
  }, [navigation, router]);

  // AI state
  const [aiInput, setAiInput] = useState('');
  const [parsedPreview, setParsedPreview] = useState<string | null>(null);

  // Form state
  const [productName, setProductName] = useState('');
  const [category, setCategory] = useState<Category>('Kurtis');
  const [productType, setProductType] = useState<ProductType>('Has Sizes');
  const [openingStock, setOpeningStock] = useState('');
  const [unit, setUnit] = useState<Unit>('pcs');
  const [costPrice, setCostPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [gstRate, setGstRate] = useState<GstRate>('5%');
  const [supplierName, setSupplierName] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const [hsn, setHsn] = useState('');
  const [reorder, setReorder] = useState('');
  const [barcode, setBarcode] = useState('');

  const handleAiSend = () => {
    if (!aiInput.trim()) return;
    setParsedPreview(
      `Parsed: ${aiInput.trim().slice(0, 60)}${
        aiInput.trim().length > 60 ? '…' : ''
      } — review details before saving.`
    );
  };

  const handleSave = () => {
    Alert.alert('Saved', 'Item saved to inventory.', [
      { text: 'OK', onPress: goBackSafe },
    ]);
  };

  return (
    <ScreenWrapper scroll={false}>
      <Header title="Add Item" />

      <View className="flex-1">
        <ScrollView className="flex-1" contentContainerClassName="p-4 pb-28 gap-5">
          <Toggle options={['AI', 'Form']} value={mode} onChange={setMode} />

          {mode === 'AI' ? (
            <View className="gap-5">
              <Card className="bg-success-light border-success/20 gap-3">
                <Text className="text-success font-semibold text-sm">Try saying:</Text>
                {aiExamples.map((example) => (
                  <Pressable
                    key={example}
                    onPress={() => setAiInput(example.replace(/[“”]/g, ''))}
                    className="active:opacity-70"
                  >
                    <Text className="text-success text-sm leading-5">{example}</Text>
                  </Pressable>
                ))}
              </Card>

              <View className="gap-2">
                <Text className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Describe what you purchased
                </Text>
                <View className="flex-row items-start gap-2 bg-card border border-border rounded-2xl p-3">
                  <TextInput
                    className="flex-1 text-foreground text-base leading-5"
                    placeholder="Add 50 Banarasi kurtis..."
                    placeholderTextColor="#94a3b8"
                    multiline
                    numberOfLines={4}
                    value={aiInput}
                    onChangeText={setAiInput}
                  />
                  <Pressable
                    onPress={handleAiSend}
                    className="w-10 h-10 rounded-full bg-primary items-center justify-center active:opacity-90"
                  >
                    <Send size={18} color="#fff" />
                  </Pressable>
                </View>
              </View>

              {parsedPreview && (
                <Card className="border-primary/20 gap-2">
                  <View className="flex-row items-center gap-2">
                    <Sparkles size={18} color={colors.light.primary} />
                    <Text className="text-foreground font-semibold">Parsed preview</Text>
                  </View>
                  <Text className="text-muted-foreground text-sm">{parsedPreview}</Text>
                  <View className="h-20 rounded-xl bg-muted items-center justify-center">
                    <Text className="text-muted-foreground text-sm">
                      Product preview placeholder
                    </Text>
                  </View>
                </Card>
              )}
            </View>
          ) : (
            <View className="gap-5">
              {/* Photo Upload */}
              <Pressable className="h-36 rounded-2xl border-2 border-dashed border-border bg-muted items-center justify-center gap-2 active:opacity-80">
                <Camera size={32} color={colors.light.mutedForeground} />
                <Text className="text-muted-foreground font-medium">Upload image</Text>
              </Pressable>

              <Input
                label="Product Name"
                placeholder="e.g. Banarasi Silk Kurti"
                value={productName}
                onChangeText={setProductName}
              />

              <View className="gap-2">
                <Text className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Category
                </Text>
                <ChipGroup
                  options={categories.filter((c) => c !== 'All') as unknown as Category[]}
                  value={category}
                  onChange={setCategory}
                />
              </View>

              <View className="gap-2">
                <Text className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Product Type
                </Text>
                <ChipGroup options={productTypes} value={productType} onChange={setProductType} />
              </View>

              <View className="flex-row gap-3">
                <Input
                  label="Opening Stock"
                  placeholder="0"
                  keyboardType="number-pad"
                  value={openingStock}
                  onChangeText={setOpeningStock}
                  containerClassName="flex-1"
                />
                <View className="flex-1 gap-2">
                  <Text className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Unit
                  </Text>
                  <ChipGroup options={units} value={unit} onChange={setUnit} />
                </View>
              </View>

              <View className="flex-row gap-3">
                <Input
                  label="Cost Price (₹)"
                  placeholder="0"
                  keyboardType="number-pad"
                  value={costPrice}
                  onChangeText={setCostPrice}
                  containerClassName="flex-1"
                />
                <Input
                  label="Selling Price (₹)"
                  placeholder="0"
                  keyboardType="number-pad"
                  value={sellingPrice}
                  onChangeText={setSellingPrice}
                  containerClassName="flex-1"
                />
              </View>

              <View className="gap-2">
                <Text className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  GST Rate
                </Text>
                <ChipGroup options={gstRates} value={gstRate} onChange={setGstRate} />
              </View>

              <Input
                label="Supplier Name"
                placeholder="e.g. Fabrics Wholesale"
                value={supplierName}
                onChangeText={setSupplierName}
              />

              {/* More Details Accordion */}
              <Pressable
                onPress={() => setMoreOpen((v) => !v)}
                className="flex-row items-center justify-between py-2 active:opacity-80"
              >
                <Text className="text-sm font-semibold text-foreground">More Details</Text>
                {moreOpen ? (
                  <ChevronDown size={20} color={colors.light.mutedForeground} />
                ) : (
                  <ChevronRight size={20} color={colors.light.mutedForeground} />
                )}
              </Pressable>

              {moreOpen && (
                <View className="gap-4">
                  <Input
                    label="HSN Code"
                    placeholder="6104"
                    keyboardType="number-pad"
                    value={hsn}
                    onChangeText={setHsn}
                  />
                  <Input
                    label="Reorder Level"
                    placeholder="10"
                    keyboardType="number-pad"
                    value={reorder}
                    onChangeText={setReorder}
                  />
                  <Input
                    label="Barcode / SKU"
                    placeholder="Scan or type barcode"
                    value={barcode}
                    onChangeText={setBarcode}
                  />
                </View>
              )}
            </View>
          )}
        </ScrollView>

        {/* Sticky Save Button */}
        <View
          className="absolute bottom-0 left-0 right-0 px-4 pt-4 bg-card border-t border-border"
          style={{ paddingBottom: insets.bottom + 16 }}
        >
          <Button onPress={handleSave} className="bg-success rounded-full">
            Save to Inventory
          </Button>
        </View>
      </View>
    </ScreenWrapper>
  );
}
