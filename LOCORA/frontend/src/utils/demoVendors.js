const VENDORS_STORAGE_KEY = "locora-vendors";

const DEMO_VENDOR_DETAILS = [
  ["Himalayan Hearth", "Restaurant", "photo-1517248135467-4c7edcad34c4", 4.8],
  ["Spice Route Kitchen", "Restaurant", "photo-1555939594-58d7cb561ad1", 4.6],
  ["The Little Thali", "Restaurant", "photo-1504674900247-0877df9cc836", 4.7],
  ["Green Bowl Cafe", "Restaurant", "photo-1512621776951-a57141f2eefd", 4.5],
  ["Momo Junction", "Restaurant", "photo-1546069901-ba9599a7e63c", 4.9],
  ["Old Town Bistro", "Restaurant", "photo-1555396273-367ea4eb4db5", 4.4],
  ["Saffron Table", "Restaurant", "photo-1559339352-11d035aa65de", 4.7],
  ["Roasted Bean Coffee", "Restaurant", "photo-1552566626-52f8b828add9", 4.6],
  ["Market Lane Bakery", "Restaurant", "photo-1551218808-94e220e084d2", 4.8],
  ["Courtyard Kitchen", "Restaurant", "photo-1414235077428-338989a2e8c0", 4.5],
  ["Juniper Boutique", "Retail", "photo-1441986300917-64674bd600d8", 4.6],
  ["Thread & Loom", "Retail", "photo-1441984904996-e0b6ba687e04", 4.8],
  ["Copper Leaf Gifts", "Retail", "photo-1490481651871-ab68de25d43d", 4.4],
  ["The Local Edit", "Retail", "photo-1483985988355-763728e1935b", 4.7],
  ["Pine & Paper", "Retail", "photo-1542291026-7eec264c27ff", 4.5],
  ["Sunday Market Goods", "Retail", "photo-1503342217505-b0a15ec3261c", 4.6],
  ["Wildflower Home", "Retail", "photo-1512436991641-6745cdb1723f", 4.9],
  ["Mountain Supply Co.", "Retail", "photo-1473181488821-2d23949a045a", 4.3],
  ["Kindred Hair Studio", "Service", "photo-1560066984-138dadb4c035", 4.8],
  ["Bright Path Repairs", "Service", "photo-1521737711867-e3b97375f902", 4.5],
  ["Neighbourhood Tailors", "Service", "photo-1556761175-b413da4baf72", 4.7],
  ["Little City Cleaners", "Service", "photo-1516321318423-f06f85e504b3", 4.4],
  ["Common Ground Design", "Service", "photo-1524758631624-e2822e304c36", 4.9],
  ["Good Hands Wellness", "Service", "photo-1521791136064-7986c2920216", 4.6],
  ["Cornerstone Tech Help", "Service", "photo-1519389950473-47ba0277781c", 4.5],
];

function createDemoVendors() {
  return DEMO_VENDOR_DETAILS.map(([businessName, category, photoId, rating], index) => ({
    id: `demo-vendor-${String(index + 1).padStart(2, "0")}`,
    businessName,
    category,
    imageUrl: `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=900&q=85`,
    rating,
    status: "APPROVED",
    isDemo: true,
  }));
}

export function ensureDemoVendors() {
  const savedVendors = JSON.parse(
    localStorage.getItem(VENDORS_STORAGE_KEY) || "[]"
  );
  if (!Array.isArray(savedVendors)) {
    throw new Error("Saved vendor data is invalid.");
  }

  const existingIds = new Set(savedVendors.map((vendor) => vendor.id));
  const missingDemoVendors = createDemoVendors().filter(
    (vendor) => !existingIds.has(vendor.id)
  );

  if (missingDemoVendors.length > 0) {
    const updatedVendors = [...savedVendors, ...missingDemoVendors];
    localStorage.setItem(VENDORS_STORAGE_KEY, JSON.stringify(updatedVendors));
    return updatedVendors;
  }

  return savedVendors;
}
