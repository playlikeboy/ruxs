import { describe, expect, it } from "bun:test";
import { csvLine } from "@/lib/csv-export";
import { PRODUCT_CSV_HEADERS, parseProductImportCsv } from "@/features/store/csv";
import {
  ADMIN_COLUMNS,
  ADMIN_EXPORT_RESOURCES,
  MERCHANT_COLUMNS,
  MERCHANT_EXPORT_RESOURCES,
  SELLER_COLUMNS,
  SELLER_EXPORT_RESOURCES,
  shortName,
  type ApplicationRow,
  type BookingRow,
  type DeliveryRow,
  type HouseholdRow,
  type InvoiceRow,
  type KidsBookingRow,
  type KidsEnrollmentRow,
  type LedgerRow,
  type MerchantCustomerRow,
  type PaymentRow,
  type PayoutBalanceRow,
  type PayoutRow,
  type ShopOrderRow,
  type StockMoveRow,
  type StoreAuditRow,
  type StoreCouponRow,
  type StoreCustomerRow,
  type StoreOrderRow,
  type StoreProductRow,
  type StoreReturnRow,
  type StoreReviewRow,
  type SubscriptionRow,
  type TicketRow,
  type VendorReviewRow,
  type VendorRow,
} from "./columns";

// 2026-12-05 14:03:22 IST
const T = new Date("2026-12-05T08:33:22Z");
const key = { id: "id-1", ck: "2026-12-05 08:33:22.123456+00" };

const shopOrder: ShopOrderRow = {
  ...key,
  number: "RX-1001",
  createdAt: T,
  status: "delivered",
  paymentMode: "cod",
  paymentStatus: "paid",
  vendorName: "Annapurna Tiffin",
  vendorSlug: "annapurna-tiffin",
  customerName: "Priya Sharma",
  customerPhone: "+919876543210",
  address: "Flat 304, Tower B, Green Acres",
  deliverOn: "2026-12-06",
  slot: "lunch",
  subtotalPaise: 17000,
  discountPaise: 1050,
  gstPaise: 5,
  deliveryFeePaise: 2000,
  totalPaise: 17955,
  notes: "=cmd()",
  cancelReason: null,
  deliveredAt: T,
  items: [
    { name: "Veg Thali", qty: 2 },
    { name: "Curd", qty: 1 },
  ],
};

const booking: BookingRow = {
  ...key,
  number: "BK-1019-4K7Q",
  startsAt: T,
  endsAt: new Date(T.getTime() + 3_600_000),
  status: "confirmed",
  vendorName: "Fit With Ravi",
  vendorSlug: "fit-with-ravi",
  customerName: "Priya Sharma",
  customerPhone: "9876543210",
  serviceName: null,
  mode: "home",
  address: null,
  pricePaise: 49900,
  paymentMode: "online",
  paymentStatus: "paid",
  notes: null,
  cancelReason: null,
  createdAt: T,
};

const invoice: InvoiceRow = {
  ...key,
  number: "RX-202611-0007",
  period: "2026-11",
  status: "partially_paid",
  vendorName: "Annapurna Tiffin",
  vendorSlug: "annapurna-tiffin",
  customerName: "Priya Sharma",
  customerPhone: "9876543210",
  flat: "304",
  tower: "B",
  society: "Green Acres",
  openingPaise: -500,
  chargesPaise: 255000,
  paymentsPaise: 200000,
  closingPaise: 54500,
  paidAt: null,
  createdAt: T,
};

const ticket: TicketRow = {
  ...key,
  number: "TK-20261017-7B3FA",
  createdAt: T,
  status: "open",
  priority: "high",
  category: "order_dispute",
  subject: "Missing item",
  description: "Line one\nLine two",
  userName: "Priya Sharma",
  userPhone: "9876543210",
  userEmail: "priya@example.com",
  vendorName: "Annapurna Tiffin",
  adminNotes: "internal: called the store",
  resolution: null,
  resolvedAt: null,
};

const payout: PayoutRow = {
  ...key,
  requestedAt: T,
  status: "paid",
  vendorName: "Annapurna Tiffin",
  upiVpa: "annapurna@upi",
  amountPaise: 1234567,
  period: "2026-11",
  reference: "UTR123",
  note: null,
  processedAt: T,
};

const kidsBooking: KidsBookingRow = {
  ...key,
  number: "KBK-202612-AB12",
  startsAt: T,
  endsAt: T,
  bookingStatus: "confirmed",
  paymentStatus: "paid",
  vendorName: "Little Coders",
  serviceTitle: "Scratch basics",
  childName: "Aarav",
  childClass: "Class 3",
  guardianName: "Priya Sharma",
  guardianPhone: "9876543210",
  deliveryMode: "studio",
  pricePaise: 60000,
  materialFeePaise: 15050,
  cancellationReason: null,
  createdAt: T,
};

const kidsEnrollment: KidsEnrollmentRow = {
  ...key,
  createdAt: T,
  workshopTitle: "Winter robotics camp",
  vendorName: "Little Coders",
  childName: "Aarav",
  childClass: null,
  guardianName: null,
  guardianPhone: "9876543210",
  status: "confirmed",
  paymentStatus: "unpaid",
  pricePaise: 249900,
  cancellationReason: null,
};

const household: HouseholdRow = {
  ...key,
  name: "Priya Sharma",
  phone: "9876543210",
  email: null,
  flat: "304",
  tower: "B",
  floor: "3",
  society: "Green Acres",
  landmark: null,
  area: "Morabadi",
  city: "Ranchi",
  createdAt: T,
  orders: 4,
  stores: 2,
};

const vendor: VendorRow = {
  ...key,
  name: "Annapurna Tiffin",
  slug: "annapurna-tiffin",
  vendorType: "tiffin",
  categoryId: "tiffin",
  status: "active",
  plan: "free",
  phone: "9876500000",
  loginId: "annapurna-tiffin",
  upiVpa: "annapurna@upi",
  city: "Ranchi",
  area: "Morabadi",
  acceptingOrders: true,
  commissionBps: 250,
  gstBps: 500,
  discountBps: 0,
  deliveryFeePaise: 2000,
  minOrderPaise: 9900,
  createdAt: T,
  products: 12,
  customers: 40,
};

const application: ApplicationRow = {
  ...key,
  createdAt: T,
  status: "new",
  businessName: "Sharma Dairy",
  ownerName: "R. Sharma",
  phone: "9876511111",
  email: null,
  categoryLabel: null,
  categoryId: "milk",
  area: "Doranda",
  city: "Ranchi",
  details: "@weekends only",
  adminNotes: null,
  vendorId: null,
};

const balance: PayoutBalanceRow = {
  ...key,
  vendorName: "Annapurna Tiffin",
  vendorSlug: "annapurna-tiffin",
  upiVpa: "annapurna@upi",
  availablePaise: 105000,
  pendingPaise: 5000,
  requestedPaise: 0,
  withdrawnPaise: 900000,
  feePaise: 2625,
};

const storeProduct: StoreProductRow = {
  ...key,
  sku: "RS-ROBO-001",
  name: 'Line-follower robot kit, "Pro"',
  categoryId: "robotics",
  pricePaise: 149900,
  mrpPaise: null,
  stock: 20,
  lowStockAt: 5,
  gstBps: 1800,
  ageMin: 8,
  ageMax: null,
  brand: "RUXs",
  tagline: "Build a robot",
  description: "Two lines\nof text",
  skills: ["STEM", "Problem solving"],
  boxContents: ["1 chassis", "2 motors"],
  safetyNotes: null,
  weightGrams: 450,
  images: ["https://img.example/a.png"],
  isFeatured: false,
  isActive: true,
  slug: "line-follower-robot-kit",
};

const storeOrder: StoreOrderRow = {
  ...key,
  orderNumber: "RS-2612-0042",
  placedAt: null,
  createdAt: T,
  status: "placed",
  paymentMode: "cod",
  paymentStatus: "unpaid",
  customerName: "Priya Sharma",
  phone: "98765 43210",
  address: "Flat 1, Test Society",
  shipCity: "Mumbai",
  shipState: "maharashtra",
  shipPincode: "400001",
  subtotalPaise: 149900,
  deliveryFeePaise: 4900,
  discountPaise: 10000,
  couponCode: "DIWALI",
  totalPaise: 144800,
  partnerName: "North Hub",
  partnerRef: null,
  courier: null,
  trackingNumber: null,
  deliveredAt: null,
  items: [{ name: "Robot kit", qty: 1 }],
};

const stockMove: StockMoveRow = { ...key, createdAt: T, sku: "RS-ROBO-001", productName: "Robot kit", reason: "order", delta: -2, stockAfter: 18, orderNumber: "RS-2612-0042", note: null };
const storeCustomer: StoreCustomerRow = { ...key, name: "Priya Sharma", phone: "9876543210", city: "Mumbai", state: null, orders: 3, spentPaise: 434400, allOrders: 4, lastOrderAt: T };
const coupon: StoreCouponRow = {
  ...key,
  code: "DIWALI",
  description: "10% off",
  kind: "percent",
  value: 1000,
  minOrderPaise: 49900,
  maxDiscountPaise: 20000,
  usageLimit: null,
  perUserLimit: 1,
  startsAt: null,
  endsAt: T,
  isActive: true,
  state: "live",
  uses: 7,
  discountGivenPaise: 70000,
  createdAt: T,
};
const storeReview: StoreReviewRow = { ...key, updatedAt: T, createdAt: T, status: "pending", rating: 4, productName: "Robot kit", customerName: null, orderNumber: "RS-2612-0042", title: "Good", body: "-- nice" };
const storeReturn: StoreReturnRow = {
  ...key,
  createdAt: T,
  status: "requested",
  orderNumber: "RS-2612-0042",
  customerName: "Priya Sharma",
  phone: "9876543210",
  orderTotalPaise: 144800,
  paymentMode: "online",
  paymentStatus: "paid",
  reason: "Broken motor",
  adminNote: null,
  approvedAt: null,
  rejectedAt: null,
  receivedAt: null,
  refundedAt: null,
};
const audit: StoreAuditRow = { ...key, createdAt: T, actorUserId: "user-1", action: "export.orders", entity: "export", entityId: null, data: { status: "open", rows: 12 } };

const delivery: DeliveryRow = {
  ...key,
  serviceDate: "2026-12-05",
  shift: "lunch",
  status: "delivered",
  customerName: "Priya Sharma",
  flat: "304",
  tower: "B",
  society: "Green Acres",
  productName: "Veg Thali",
  qty: 2,
  unitPricePaise: 8500,
  deliveredAt: T,
  failedReason: null,
};
const merchantCustomer: MerchantCustomerRow = { ...key, name: "Priya Sharma", phone: "9876543210", flat: "304", tower: "B", floor: "3", society: "Green Acres", userId: "u1", createdAt: T, balancePaise: -12550 };
const subscription: SubscriptionRow = {
  ...key,
  customerName: "Priya Sharma",
  flat: "304",
  tower: "B",
  society: "Green Acres",
  productName: "Veg Thali",
  shift: "lunch",
  qty: 1,
  pricePaise: 8500,
  days: ["mon", "wed", "fri"],
  startsOn: "2026-11-01",
  endsOn: null,
  createdAt: T,
};
const ledger: LedgerRow = { ...key, createdAt: T, customerName: "Priya Sharma", flat: "304", tower: "B", society: "Green Acres", type: "payment", amountPaise: -50000, notes: "UPI", invoiceNumber: null };
const payment: PaymentRow = { ...key, paidAt: T, customerName: "Priya Sharma", purpose: "booking", orderNumber: null, bookingNumber: "BK-1019-4K7Q", amountPaise: 49900, razorpayPaymentId: "pay_ABC" };
const vendorReview: VendorReviewRow = { ...key, updatedAt: T, rating: 5, authorName: "Priya Sharma", comment: "Great", reply: null, repliedAt: null, isHidden: false };

/** header → cell, as the export would write them. */
function cells<R>(cols: { headers: readonly string[]; row(r: R): unknown[] }, row: R): Record<string, unknown> {
  const values = cols.row(row);
  expect(values).toHaveLength(cols.headers.length);
  return Object.fromEntries(cols.headers.map((h, i) => [h, values[i]]));
}

const IST = "2026-12-05 14:03:22";

describe("admin export columns", () => {
  it("orders", () => {
    const c = cells(ADMIN_COLUMNS.orders, shopOrder);
    expect(c).toMatchObject({
      order_number: "RX-1001",
      placed_at_ist: IST,
      store: "Annapurna Tiffin",
      store_slug: "annapurna-tiffin",
      customer_phone: "+919876543210",
      items: "2 x Veg Thali | 1 x Curd",
      units: 3,
      subtotal: "170.00",
      discount: "10.50",
      gst: "0.05",
      delivery_fee: "20.00",
      total: "179.55",
      delivered_at_ist: IST,
    });
    // A note that looks like a formula is written as text.
    expect(csvLine(ADMIN_COLUMNS.orders.row(shopOrder))).toContain(",'=cmd(),");
  });

  it("bookings", () => {
    expect(cells(ADMIN_COLUMNS.bookings, booking)).toMatchObject({
      booking_number: "BK-1019-4K7Q",
      starts_at_ist: IST,
      ends_at_ist: "2026-12-05 15:03:22",
      store: "Fit With Ravi",
      service: null,
      price: "499.00",
      payment_status: "paid",
    });
  });

  it("households", () => {
    expect(cells(ADMIN_COLUMNS.households, household)).toMatchObject({ name: "Priya Sharma", phone: "9876543210", joined_at_ist: IST, app_orders: 4, stores: 2 });
  });

  it("vendors: money in rupees, rates in basis points, no login user id", () => {
    const c = cells(ADMIN_COLUMNS.vendors, vendor);
    expect(c).toMatchObject({ store: "Annapurna Tiffin", commission_bps: 250, delivery_fee: "20.00", min_order: "99.00", accepting_orders: true, products: 12, customers: 40 });
    expect(ADMIN_COLUMNS.vendors.headers).not.toContain("login_user_id");
  });

  it("invoices: signed opening balance", () => {
    expect(cells(ADMIN_COLUMNS.invoices, invoice)).toMatchObject({
      invoice_number: "RX-202611-0007",
      period: "2026-11",
      opening: "-5.00",
      charges: "2550.00",
      payments: "2000.00",
      closing: "545.00",
      paid_at_ist: "",
    });
  });

  it("tickets include the operator's notes and the household's contact", () => {
    const c = cells(ADMIN_COLUMNS.tickets, ticket);
    expect(c).toMatchObject({ ticket_number: "TK-20261017-7B3FA", household_phone: "9876543210", admin_notes: "internal: called the store" });
    expect(csvLine(ADMIN_COLUMNS.tickets.row(ticket))).toContain('"Line one\nLine two"');
  });

  it("applications", () => {
    const c = cells(ADMIN_COLUMNS.applications, application);
    expect(c).toMatchObject({ applied_at_ist: IST, business_name: "Sharma Dairy", category: "milk", store_created: false });
    expect(csvLine(ADMIN_COLUMNS.applications.row(application))).toContain("'@weekends only");
  });

  it("payout requests and balances", () => {
    expect(cells(ADMIN_COLUMNS["payout-requests"], payout)).toMatchObject({ payout_id: "id-1", amount: "12345.67", reference: "UTR123", processed_at_ist: IST });
    expect(cells(ADMIN_COLUMNS["payout-balances"], balance)).toMatchObject({ available: "1050.00", pending_delivery: "50.00", requested: "0.00", withdrawn: "9000.00", ruxs_commission: "26.25" });
  });

  it("kids bookings and enrollments", () => {
    expect(cells(ADMIN_COLUMNS["kids-bookings"], kidsBooking)).toMatchObject({ class: "Scratch basics", child: "Aarav", guardian_phone: "9876543210", price: "600.00", material_fee: "150.50" });
    expect(cells(ADMIN_COLUMNS["kids-enrollments"], kidsEnrollment)).toMatchObject({ workshop: "Winter robotics camp", enrolled_at_ist: IST, price: "2499.00", guardian_phone: "9876543210" });
  });
});

describe("seller export columns", () => {
  it("products round-trip through the product import", () => {
    expect(SELLER_COLUMNS.products.headers).toEqual([...PRODUCT_CSV_HEADERS]);
    const csv = csvLine(SELLER_COLUMNS.products.headers) + csvLine(SELLER_COLUMNS.products.row(storeProduct));
    const parsed = parseProductImportCsv(csv);
    expect(parsed.fatal).toBeNull();
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows[0]).toMatchObject({
      sku: "RS-ROBO-001",
      fields: { name: 'Line-follower robot kit, "Pro"', pricePaise: 149900, stock: 20, skills: ["STEM", "Problem solving"], isActive: true, isFeatured: false },
    });
  });

  it("orders: COD still to collect, placed time falls back to created", () => {
    expect(cells(SELLER_COLUMNS.orders, storeOrder)).toMatchObject({
      order_number: "RS-2612-0042",
      placed_at_ist: IST,
      items: "1 x Robot kit",
      units: 1,
      subtotal: "1499.00",
      discount: "100.00",
      total: "1448.00",
      cod_to_collect: "1448.00",
      partner: "North Hub",
    });
    expect(cells(SELLER_COLUMNS.orders, { ...storeOrder, paymentStatus: "paid" }).cod_to_collect).toBe("0.00");
  });

  it("inventory, customers, coupons, reviews, returns, audit", () => {
    expect(cells(SELLER_COLUMNS.inventory, stockMove)).toMatchObject({ changed_at_ist: IST, sku: "RS-ROBO-001", change: -2, stock_after: 18 });
    expect(cells(SELLER_COLUMNS.customers, storeCustomer)).toMatchObject({ booked_orders: 3, spent: "4344.00", all_orders: 4, last_order_at_ist: IST });
    expect(cells(SELLER_COLUMNS.coupons, coupon)).toMatchObject({ code: "DIWALI", percent_off_bps: 1000, flat_off: null, min_order: "499.00", max_discount: "200.00", discount_given: "700.00" });
    expect(cells(SELLER_COLUMNS.coupons, { ...coupon, kind: "flat", value: 5000 })).toMatchObject({ percent_off_bps: null, flat_off: "50.00" });
    expect(cells(SELLER_COLUMNS.reviews, storeReview)).toMatchObject({ rating: 4, product: "Robot kit", body: "-- nice" });
    expect(csvLine(SELLER_COLUMNS.reviews.row(storeReview))).toContain(",'-- nice,");
    expect(cells(SELLER_COLUMNS.returns, storeReturn)).toMatchObject({ requested_at_ist: IST, order_total: "1448.00", reason: "Broken motor", refunded_at_ist: "" });
    expect(cells(SELLER_COLUMNS.audit, audit)).toMatchObject({ at_ist: IST, action: "export.orders", data: '{"status":"open","rows":12}' });
    expect(cells(SELLER_COLUMNS.audit, { ...audit, data: {} }).data).toBe("");
  });
});

describe("merchant export columns", () => {
  it("orders carry no store columns", () => {
    const c = cells(MERCHANT_COLUMNS.orders, shopOrder);
    expect(c).toMatchObject({ order_number: "RX-1001", customer: "Priya Sharma", total: "179.55" });
    expect(MERCHANT_COLUMNS.orders.headers).not.toContain("store");
  });

  it("deliveries, customers, subscriptions", () => {
    expect(cells(MERCHANT_COLUMNS.deliveries, delivery)).toMatchObject({ service_date: "2026-12-05", address: "304, B, Green Acres", qty: 2, unit_price: "85.00", amount: "170.00" });
    expect(cells(MERCHANT_COLUMNS.customers, merchantCustomer)).toMatchObject({ customer: "Priya Sharma", from_app: true, balance_due: "-125.50", added_at_ist: IST });
    expect(cells(MERCHANT_COLUMNS.subscriptions, subscription)).toMatchObject({ product: "Veg Thali", unit_price: "85.00", days: "mon wed fri", ends_on: null });
  });

  it("bills, khata, payments, payouts", () => {
    expect(cells(MERCHANT_COLUMNS.bills, invoice)).toMatchObject({ invoice_number: "RX-202611-0007", closing: "545.00" });
    expect(MERCHANT_COLUMNS.bills.headers).not.toContain("store");
    const l = cells(MERCHANT_COLUMNS.ledger, ledger);
    expect(l).toMatchObject({ at_ist: IST, type: "payment", amount: "-500.00" });
    // A negative amount stays a number in the sheet: no apostrophe guard.
    expect(csvLine(MERCHANT_COLUMNS.ledger.row(ledger))).toContain(",payment,-500.00,");
    expect(cells(MERCHANT_COLUMNS.payments, payment)).toMatchObject({ paid_at_ist: IST, reference: "BK-1019-4K7Q", amount: "499.00" });
    expect(cells(MERCHANT_COLUMNS.payouts, payout)).toMatchObject({ amount: "12345.67", status: "paid" });
    expect(MERCHANT_COLUMNS.payouts.headers).not.toContain("upi_vpa");
  });

  it("bookings, kids bookings and enrollments leave out guardian phones", () => {
    expect(cells(MERCHANT_COLUMNS.bookings, booking)).toMatchObject({ booking_number: "BK-1019-4K7Q", customer_phone: "9876543210", price: "499.00" });
    expect(cells(MERCHANT_COLUMNS["kids-bookings"], kidsBooking)).toMatchObject({ child: "Aarav", guardian: "Priya Sharma", price: "600.00" });
    expect(cells(MERCHANT_COLUMNS["kids-enrollments"], kidsEnrollment)).toMatchObject({ workshop: "Winter robotics camp", status: "confirmed" });
    expect(MERCHANT_COLUMNS["kids-bookings"].headers).not.toContain("guardian_phone");
    expect(MERCHANT_COLUMNS["kids-enrollments"].headers).not.toContain("guardian_phone");
  });

  it("tickets hide RUXs's notes and the household's phone and email", () => {
    const line = csvLine(MERCHANT_COLUMNS.tickets.row(ticket));
    expect(MERCHANT_COLUMNS.tickets.headers).toEqual(["ticket_number", "created_at_ist", "status", "priority", "category", "subject", "description", "household", "resolution", "resolved_at_ist"]);
    expect(line).not.toContain("internal: called the store");
    expect(line).not.toContain("9876543210");
    expect(line).not.toContain("priya@example.com");
  });

  it("reviews show the short public name", () => {
    expect(cells(MERCHANT_COLUMNS.reviews, vendorReview)).toMatchObject({ author: "Priya S.", rating: 5, hidden_by_ruxs: false });
    expect(shortName("  ")).toBe("RUXs");
    expect(shortName("Asha")).toBe("Asha");
  });
});

describe("every export", () => {
  const all = { ...prefix("admin", ADMIN_COLUMNS), ...prefix("seller", SELLER_COLUMNS), ...prefix("merchant", MERCHANT_COLUMNS) };
  function prefix(p: string, o: Record<string, { headers: readonly string[] }>) {
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [`${p}/${k}`, v.headers]));
  }

  it("has unique snake_case headers", () => {
    for (const [name, headers] of Object.entries(all)) {
      expect(new Set(headers).size, name).toBe(headers.length);
      for (const h of headers) expect(h, name).toMatch(/^[a-z][a-z0-9_]*$/);
    }
  });

  it("never names a secret column", () => {
    const secret = /token|hash|password|secret|client_key|login_user|razorpay_order|idempotency/;
    for (const [name, headers] of Object.entries(all)) for (const h of headers) expect(secret.test(h), `${name}.${h}`).toBe(false);
  });

  it("is listed for its route", () => {
    expect(ADMIN_EXPORT_RESOURCES).toEqual(Object.keys(ADMIN_COLUMNS) as typeof ADMIN_EXPORT_RESOURCES);
    expect(SELLER_EXPORT_RESOURCES).toContain("orders");
    expect(MERCHANT_EXPORT_RESOURCES).toContain("ledger");
  });
});
