const states = new Map([
  ['01', 'Jammu and Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'],
  ['04', 'Chandigarh'], ['05', 'Uttarakhand'], ['06', 'Haryana'], ['07', 'Delhi'],
  ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'], ['10', 'Bihar'], ['11', 'Sikkim'],
  ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'], ['15', 'Mizoram'],
  ['16', 'Tripura'], ['17', 'Meghalaya'], ['18', 'Assam'], ['19', 'West Bengal'],
  ['20', 'Jharkhand'], ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'],
  ['24', 'Gujarat'], ['26', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['27', 'Maharashtra'], ['29', 'Karnataka'], ['30', 'Goa'], ['31', 'Lakshadweep'],
  ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'],
  ['35', 'Andaman and Nicobar Islands'], ['36', 'Telangana'], ['37', 'Andhra Pradesh'],
  ['38', 'Ladakh'], ['97', 'Other Territory'],
]);

export const gstStates = [...states];

export function gstStateName(code: string) {
  return states.get(code);
}

export function gstinStateCode(gstin: string) {
  const code = gstin.slice(0, 2);
  if (gstin.length !== 15 || !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin) ||
    !gstStateName(code)) return undefined;

  const radix = 36;
  let sum = 0;
  for (let index = 0; index < 14; index++) {
    const product = parseInt(gstin[index], radix) * (index % 2 + 1);
    sum += Math.floor(product / radix) + product % radix;
  }
  const checkValue = (radix - sum % radix) % radix;
  return checkValue === parseInt(gstin[14], radix) ? code : undefined;
}

export function invoiceGstRows({
  shopGstin, shopStateCode, placeOfSupply, taxAmount,
}: {
  shopGstin: string | null;
  shopStateCode: string | null;
  placeOfSupply: string | null;
  taxAmount: number;
}) {
  if (!shopGstin || !shopStateCode || !placeOfSupply) return [['GST', taxAmount]] as const;
  if (shopStateCode !== placeOfSupply) return [['IGST', taxAmount]] as const;
  const paise = Math.round(taxAmount * 100);
  const central = Math.ceil(paise / 2);
  return [['CGST', central / 100], ['SGST', (paise - central) / 100]] as const;
}
