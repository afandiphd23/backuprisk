/**
 * Human-readable display names for FHL category codes.
 * Keys are the raw codes as they appear in the parsed rows.
 */
export const CATEGORY_NAMES: Record<string, string> = {
  FHL: 'Flight House Loading',
  MBI: 'Master Bill Info',
  HBS: 'House Bill Summary',
  TXT: 'Commodity Description',
  HTS: 'HTS Tariff Code',
  OCI: 'Other Customs Info',
  SHP: 'Shipper',
  CNE: 'Consignee',
  CVD: 'Customs Value Declaration',
  ISC: 'In-bond / Split Consignment',
  SPH: 'Special Handling',
  NTF: 'Notification',
  OSI: 'Other Service Info',
  RCT: 'Rate / Charge',
  SSR: 'Special Service Request',
  DIM: 'Dimensions',
  WGT: 'Weight',
  REF: 'Reference',
  PKG: 'Package Info',
  FBL: 'Freight Bill',
};

/** Return the human-readable label for a category code, or the code itself if unknown. */
export function categoryName(code: string): string {
  return CATEGORY_NAMES[code] ?? code;
}

/**
 * Return a formatted label showing both the name and the code.
 * e.g. "Shipper (SHP)"
 */
export function categoryLabel(code: string): string {
  const name = CATEGORY_NAMES[code];
  return name ? `${name} (${code})` : code;
}
