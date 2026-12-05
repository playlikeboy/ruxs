/**
 * Column sets for every CSV export: stable header names and one pure row
 * mapper per list. No database here, so each mapper is unit tested.
 * Money is rupees with two decimals (from integer paise); times are India time.
 * Never add secrets here: no link tokens, login user ids, payment order ids.
 */
import { csvColumns, istDateTime, paiseToRupees as rs } from "@/lib/csv-export";
import { PRODUCT_CSV_HEADERS } from "@/features/store/csv";

/** Every exported row carries its keyset cursor: `ck` is the sort column as exact text. */
export interface Keyed {
  id: string;
  ck: string;
}

type D = Date | null;
type S = string | null;
const at = istDateTime;

export interface ItemLine {
  name: string;
  qty: number;
}
const itemsText = (items: ItemLine[]) => items.map((i) => `${i.qty} x ${i.name}`).join(" | ");
const units = (items: ItemLine[]) => items.reduce((n, i) => n + i.qty, 0);
const flatText = (r: { flat: S; tower: S; society: S }) => [r.flat, r.tower, r.society].filter(Boolean).join(", ");

// ─── Shared shapes (admin sees every store; a merchant sees only its own) ───

export interface ShopOrderRow extends Keyed {
  number: string;
  createdAt: Date;
  status: string;
  paymentMode: string;
  paymentStatus: string;
  vendorName: string;
  vendorSlug: string;
  customerName: string;
  customerPhone: string;
  address: string;
  deliverOn: string;
  slot: string;
  subtotalPaise: number;
  discountPaise: number;
  gstPaise: number;
  deliveryFeePaise: number;
  totalPaise: number;
  notes: S;
  cancelReason: S;
  deliveredAt: D;
  items: ItemLine[];
}

const shopOrderCore = {
  order_number: (r: ShopOrderRow) => r.number,
  placed_at_ist: (r: ShopOrderRow) => at(r.createdAt),
  status: (r: ShopOrderRow) => r.status,
  payment_mode: (r: ShopOrderRow) => r.paymentMode,
  payment_status: (r: ShopOrderRow) => r.paymentStatus,
};
const shopOrderRest = {
  customer: (r: ShopOrderRow) => r.customerName,
  customer_phone: (r: ShopOrderRow) => r.customerPhone,
  address: (r: ShopOrderRow) => r.address,
  deliver_on: (r: ShopOrderRow) => r.deliverOn,
  slot: (r: ShopOrderRow) => r.slot,
  items: (r: ShopOrderRow) => itemsText(r.items),
  units: (r: ShopOrderRow) => units(r.items),
  subtotal: (r: ShopOrderRow) => rs(r.subtotalPaise),
  discount: (r: ShopOrderRow) => rs(r.discountPaise),
  gst: (r: ShopOrderRow) => rs(r.gstPaise),
  delivery_fee: (r: ShopOrderRow) => rs(r.deliveryFeePaise),
  total: (r: ShopOrderRow) => rs(r.totalPaise),
  notes: (r: ShopOrderRow) => r.notes,
  cancel_reason: (r: ShopOrderRow) => r.cancelReason,
  delivered_at_ist: (r: ShopOrderRow) => at(r.deliveredAt),
};

export interface BookingRow extends Keyed {
  number: string;
  startsAt: Date;
  endsAt: Date;
  status: string;
  vendorName: string;
  vendorSlug: string;
  customerName: string;
  customerPhone: string;
  serviceName: S;
  mode: string;
  address: S;
  pricePaise: number;
  paymentMode: string;
  paymentStatus: string;
  notes: S;
  cancelReason: S;
  createdAt: Date;
}

const bookingCore = {
  booking_number: (r: BookingRow) => r.number,
  starts_at_ist: (r: BookingRow) => at(r.startsAt),
  ends_at_ist: (r: BookingRow) => at(r.endsAt),
  status: (r: BookingRow) => r.status,
};
const bookingRest = {
  customer: (r: BookingRow) => r.customerName,
  customer_phone: (r: BookingRow) => r.customerPhone,
  service: (r: BookingRow) => r.serviceName,
  mode: (r: BookingRow) => r.mode,
  address: (r: BookingRow) => r.address,
  price: (r: BookingRow) => rs(r.pricePaise),
  payment_mode: (r: BookingRow) => r.paymentMode,
  payment_status: (r: BookingRow) => r.paymentStatus,
  notes: (r: BookingRow) => r.notes,
  cancel_reason: (r: BookingRow) => r.cancelReason,
  booked_at_ist: (r: BookingRow) => at(r.createdAt),
};

export interface InvoiceRow extends Keyed {
  number: string;
  period: string;
  status: string;
  vendorName: string;
  vendorSlug: string;
  customerName: string;
  customerPhone: string;
  flat: string;
  tower: string;
  society: string;
  openingPaise: number;
  chargesPaise: number;
  paymentsPaise: number;
  closingPaise: number;
  paidAt: D;
  createdAt: Date;
}

const invoiceCore = {
  invoice_number: (r: InvoiceRow) => r.number,
  period: (r: InvoiceRow) => r.period,
  status: (r: InvoiceRow) => r.status,
};
const invoiceRest = {
  customer: (r: InvoiceRow) => r.customerName,
  customer_phone: (r: InvoiceRow) => r.customerPhone,
  flat: (r: InvoiceRow) => r.flat,
  tower: (r: InvoiceRow) => r.tower,
  society: (r: InvoiceRow) => r.society,
  opening: (r: InvoiceRow) => rs(r.openingPaise),
  charges: (r: InvoiceRow) => rs(r.chargesPaise),
  payments: (r: InvoiceRow) => rs(r.paymentsPaise),
  closing: (r: InvoiceRow) => rs(r.closingPaise),
  paid_at_ist: (r: InvoiceRow) => at(r.paidAt),
  created_at_ist: (r: InvoiceRow) => at(r.createdAt),
};

export interface TicketRow extends Keyed {
  number: string;
  createdAt: Date;
  status: string;
  priority: string;
  category: string;
  subject: string;
  description: string;
  userName: string;
  userPhone: string;
  userEmail: S;
  vendorName: S;
  adminNotes: S;
  resolution: S;
  resolvedAt: D;
}

const ticketCore = {
  ticket_number: (r: TicketRow) => r.number,
  created_at_ist: (r: TicketRow) => at(r.createdAt),
  status: (r: TicketRow) => r.status,
  priority: (r: TicketRow) => r.priority,
  category: (r: TicketRow) => r.category,
  subject: (r: TicketRow) => r.subject,
  description: (r: TicketRow) => r.description,
  household: (r: TicketRow) => r.userName,
};

export interface PayoutRow extends Keyed {
  requestedAt: Date;
  status: string;
  vendorName: string;
  upiVpa: string;
  amountPaise: number;
  period: S;
  reference: S;
  note: S;
  processedAt: D;
}

export interface KidsBookingRow extends Keyed {
  number: string;
  startsAt: Date;
  endsAt: Date;
  bookingStatus: string;
  paymentStatus: string;
  vendorName: string;
  serviceTitle: S;
  childName: string;
  childClass: S;
  guardianName: S;
  guardianPhone: S;
  deliveryMode: string;
  pricePaise: number;
  materialFeePaise: number;
  cancellationReason: S;
  createdAt: Date;
}

const kidsBookingCore = {
  booking_number: (r: KidsBookingRow) => r.number,
  starts_at_ist: (r: KidsBookingRow) => at(r.startsAt),
  ends_at_ist: (r: KidsBookingRow) => at(r.endsAt),
  status: (r: KidsBookingRow) => r.bookingStatus,
  payment_status: (r: KidsBookingRow) => r.paymentStatus,
};
const kidsBookingRest = {
  class: (r: KidsBookingRow) => r.serviceTitle,
  child: (r: KidsBookingRow) => r.childName,
  child_class: (r: KidsBookingRow) => r.childClass,
  guardian: (r: KidsBookingRow) => r.guardianName,
};
const kidsBookingTail = {
  mode: (r: KidsBookingRow) => r.deliveryMode,
  price: (r: KidsBookingRow) => rs(r.pricePaise),
  material_fee: (r: KidsBookingRow) => rs(r.materialFeePaise),
  cancel_reason: (r: KidsBookingRow) => r.cancellationReason,
  booked_at_ist: (r: KidsBookingRow) => at(r.createdAt),
};

export interface KidsEnrollmentRow extends Keyed {
  createdAt: Date;
  workshopTitle: string;
  vendorName: string;
  childName: string;
  childClass: S;
  guardianName: S;
  guardianPhone: S;
  status: string;
  paymentStatus: string;
  pricePaise: number;
  cancellationReason: S;
}

const kidsEnrollmentCore = {
  enrolled_at_ist: (r: KidsEnrollmentRow) => at(r.createdAt),
  workshop: (r: KidsEnrollmentRow) => r.workshopTitle,
};
const kidsEnrollmentRest = {
  child: (r: KidsEnrollmentRow) => r.childName,
  child_class: (r: KidsEnrollmentRow) => r.childClass,
  guardian: (r: KidsEnrollmentRow) => r.guardianName,
};
const kidsEnrollmentTail = {
  status: (r: KidsEnrollmentRow) => r.status,
  payment_status: (r: KidsEnrollmentRow) => r.paymentStatus,
  price: (r: KidsEnrollmentRow) => rs(r.pricePaise),
  cancel_reason: (r: KidsEnrollmentRow) => r.cancellationReason,
};

// ─── Admin ───────────────────────────────────────────────────────────

export interface HouseholdRow extends Keyed {
  name: string;
  phone: string;
  email: S;
  flat: string;
  tower: string;
  floor: string;
  society: string;
  landmark: S;
  area: string;
  city: string;
  createdAt: Date;
  orders: number;
  stores: number;
}

export interface VendorRow extends Keyed {
  name: string;
  slug: string;
  vendorType: string;
  categoryId: S;
  status: string;
  plan: string;
  phone: string;
  loginId: S;
  upiVpa: string;
  city: string;
  area: string;
  acceptingOrders: boolean;
  commissionBps: number;
  gstBps: number;
  discountBps: number;
  deliveryFeePaise: number;
  minOrderPaise: number;
  createdAt: Date;
  products: number;
  customers: number;
}

export interface ApplicationRow extends Keyed {
  createdAt: Date;
  status: string;
  businessName: string;
  ownerName: string;
  phone: string;
  email: S;
  categoryLabel: S;
  categoryId: string;
  area: string;
  city: string;
  details: S;
  adminNotes: S;
  vendorId: S;
}

export interface PayoutBalanceRow extends Keyed {
  vendorName: string;
  vendorSlug: string;
  upiVpa: string;
  availablePaise: number;
  pendingPaise: number;
  requestedPaise: number;
  withdrawnPaise: number;
  feePaise: number;
}

export const ADMIN_COLUMNS = {
  orders: csvColumns<ShopOrderRow>({
    ...shopOrderCore,
    store: (r) => r.vendorName,
    store_slug: (r) => r.vendorSlug,
    ...shopOrderRest,
  }),
  bookings: csvColumns<BookingRow>({
    ...bookingCore,
    store: (r) => r.vendorName,
    store_slug: (r) => r.vendorSlug,
    ...bookingRest,
  }),
  households: csvColumns<HouseholdRow>({
    name: (r) => r.name,
    phone: (r) => r.phone,
    email: (r) => r.email,
    flat: (r) => r.flat,
    tower: (r) => r.tower,
    floor: (r) => r.floor,
    society: (r) => r.society,
    landmark: (r) => r.landmark,
    area: (r) => r.area,
    city: (r) => r.city,
    joined_at_ist: (r) => at(r.createdAt),
    app_orders: (r) => r.orders,
    stores: (r) => r.stores,
  }),
  vendors: csvColumns<VendorRow>({
    store: (r) => r.name,
    store_slug: (r) => r.slug,
    vendor_type: (r) => r.vendorType,
    category: (r) => r.categoryId,
    status: (r) => r.status,
    plan: (r) => r.plan,
    phone: (r) => r.phone,
    login_id: (r) => r.loginId,
    upi_vpa: (r) => r.upiVpa,
    city: (r) => r.city,
    area: (r) => r.area,
    accepting_orders: (r) => r.acceptingOrders,
    commission_bps: (r) => r.commissionBps,
    gst_bps: (r) => r.gstBps,
    discount_bps: (r) => r.discountBps,
    delivery_fee: (r) => rs(r.deliveryFeePaise),
    min_order: (r) => rs(r.minOrderPaise),
    products: (r) => r.products,
    customers: (r) => r.customers,
    created_at_ist: (r) => at(r.createdAt),
  }),
  invoices: csvColumns<InvoiceRow>({
    ...invoiceCore,
    store: (r) => r.vendorName,
    store_slug: (r) => r.vendorSlug,
    ...invoiceRest,
  }),
  tickets: csvColumns<TicketRow>({
    ...ticketCore,
    household_phone: (r) => r.userPhone,
    household_email: (r) => r.userEmail,
    store: (r) => r.vendorName,
    admin_notes: (r) => r.adminNotes,
    resolution: (r) => r.resolution,
    resolved_at_ist: (r) => at(r.resolvedAt),
  }),
  applications: csvColumns<ApplicationRow>({
    applied_at_ist: (r) => at(r.createdAt),
    status: (r) => r.status,
    business_name: (r) => r.businessName,
    owner_name: (r) => r.ownerName,
    phone: (r) => r.phone,
    email: (r) => r.email,
    category: (r) => r.categoryLabel ?? r.categoryId,
    area: (r) => r.area,
    city: (r) => r.city,
    details: (r) => r.details,
    admin_notes: (r) => r.adminNotes,
    store_created: (r) => r.vendorId != null,
  }),
  "payout-requests": csvColumns<PayoutRow>({
    payout_id: (r) => r.id,
    requested_at_ist: (r) => at(r.requestedAt),
    status: (r) => r.status,
    store: (r) => r.vendorName,
    upi_vpa: (r) => r.upiVpa,
    amount: (r) => rs(r.amountPaise),
    period: (r) => r.period,
    reference: (r) => r.reference,
    note: (r) => r.note,
    processed_at_ist: (r) => at(r.processedAt),
  }),
  "payout-balances": csvColumns<PayoutBalanceRow>({
    store: (r) => r.vendorName,
    store_slug: (r) => r.vendorSlug,
    upi_vpa: (r) => r.upiVpa,
    available: (r) => rs(r.availablePaise),
    pending_delivery: (r) => rs(r.pendingPaise),
    requested: (r) => rs(r.requestedPaise),
    withdrawn: (r) => rs(r.withdrawnPaise),
    ruxs_commission: (r) => rs(r.feePaise),
  }),
  "kids-bookings": csvColumns<KidsBookingRow>({
    ...kidsBookingCore,
    store: (r) => r.vendorName,
    ...kidsBookingRest,
    guardian_phone: (r) => r.guardianPhone,
    ...kidsBookingTail,
  }),
  "kids-enrollments": csvColumns<KidsEnrollmentRow>({
    ...kidsEnrollmentCore,
    store: (r) => r.vendorName,
    ...kidsEnrollmentRest,
    guardian_phone: (r) => r.guardianPhone,
    ...kidsEnrollmentTail,
  }),
};

// ─── Seller portal (RUXs Store) ──────────────────────────────────────

export interface StoreProductRow extends Keyed {
  sku: string;
  name: string;
  categoryId: string;
  pricePaise: number;
  mrpPaise: number | null;
  stock: number;
  lowStockAt: number;
  gstBps: number;
  ageMin: number;
  ageMax: number | null;
  brand: S;
  tagline: S;
  description: S;
  skills: string[];
  boxContents: string[];
  safetyNotes: S;
  weightGrams: number | null;
  images: string[];
  isFeatured: boolean;
  isActive: boolean;
  slug: string;
}

export interface StoreOrderRow extends Keyed {
  orderNumber: string;
  placedAt: D;
  createdAt: Date;
  status: string;
  paymentMode: string;
  paymentStatus: string;
  customerName: string;
  phone: string;
  address: string;
  shipCity: S;
  shipState: S;
  shipPincode: S;
  subtotalPaise: number;
  deliveryFeePaise: number;
  discountPaise: number;
  couponCode: S;
  totalPaise: number;
  partnerName: S;
  partnerRef: S;
  courier: S;
  trackingNumber: S;
  deliveredAt: D;
  items: ItemLine[];
}

export interface StockMoveRow extends Keyed {
  createdAt: Date;
  sku: string;
  productName: string;
  reason: string;
  delta: number;
  stockAfter: number;
  orderNumber: S;
  note: S;
}

export interface StoreCustomerRow extends Keyed {
  name: S;
  phone: S;
  city: S;
  state: S;
  orders: number;
  spentPaise: number;
  allOrders: number;
  lastOrderAt: D;
}

export interface StoreCouponRow extends Keyed {
  code: string;
  description: string;
  kind: string;
  value: number;
  minOrderPaise: number;
  maxDiscountPaise: number | null;
  usageLimit: number | null;
  perUserLimit: number | null;
  startsAt: D;
  endsAt: D;
  isActive: boolean;
  state: string;
  uses: number;
  discountGivenPaise: number;
  createdAt: Date;
}

export interface StoreReviewRow extends Keyed {
  updatedAt: Date;
  createdAt: Date;
  status: string;
  rating: number;
  productName: string;
  customerName: S;
  orderNumber: S;
  title: S;
  body: S;
}

export interface StoreReturnRow extends Keyed {
  createdAt: Date;
  status: string;
  orderNumber: string;
  customerName: string;
  phone: string;
  orderTotalPaise: number;
  paymentMode: string;
  paymentStatus: string;
  reason: string;
  adminNote: S;
  approvedAt: D;
  rejectedAt: D;
  receivedAt: D;
  refundedAt: D;
}

export interface StoreAuditRow extends Keyed {
  createdAt: Date;
  actorUserId: string;
  action: string;
  entity: string;
  entityId: S;
  data: Record<string, unknown>;
}

/** Same columns as the product import, so a file can be exported, edited and imported again. */
const storeProductCells: { [K in (typeof PRODUCT_CSV_HEADERS)[number]]: (r: StoreProductRow) => string | number | boolean | null } = {
  sku: (r) => r.sku,
  name: (r) => r.name,
  category: (r) => r.categoryId,
  price: (r) => rs(r.pricePaise),
  mrp: (r) => rs(r.mrpPaise),
  stock: (r) => r.stock,
  low_stock_at: (r) => r.lowStockAt,
  gst_bps: (r) => r.gstBps,
  age_min: (r) => r.ageMin,
  age_max: (r) => r.ageMax,
  brand: (r) => r.brand,
  tagline: (r) => r.tagline,
  description: (r) => r.description,
  skills: (r) => r.skills.join(" | "),
  box_contents: (r) => r.boxContents.join(" | "),
  safety_notes: (r) => r.safetyNotes,
  weight_grams: (r) => r.weightGrams,
  images: (r) => r.images.join(" | "),
  featured: (r) => r.isFeatured,
  active: (r) => r.isActive,
  slug: (r) => r.slug,
};

export const SELLER_COLUMNS = {
  products: csvColumns<StoreProductRow>(Object.fromEntries(PRODUCT_CSV_HEADERS.map((h) => [h, storeProductCells[h]]))),
  /** INTERNAL: names the fulfilment partner, so this file stays inside the seller portal. */
  orders: csvColumns<StoreOrderRow>({
    order_number: (r) => r.orderNumber,
    placed_at_ist: (r) => at(r.placedAt ?? r.createdAt),
    status: (r) => r.status,
    payment_mode: (r) => r.paymentMode,
    payment_status: (r) => r.paymentStatus,
    customer: (r) => r.customerName,
    phone: (r) => r.phone,
    address: (r) => r.address,
    city: (r) => r.shipCity,
    state: (r) => r.shipState,
    pincode: (r) => r.shipPincode,
    items: (r) => itemsText(r.items),
    units: (r) => units(r.items),
    subtotal: (r) => rs(r.subtotalPaise),
    delivery_fee: (r) => rs(r.deliveryFeePaise),
    discount: (r) => rs(r.discountPaise),
    coupon: (r) => r.couponCode,
    total: (r) => rs(r.totalPaise),
    cod_to_collect: (r) => rs(r.paymentMode === "cod" && r.paymentStatus === "unpaid" ? r.totalPaise : 0),
    partner: (r) => r.partnerName,
    partner_ref: (r) => r.partnerRef,
    courier: (r) => r.courier,
    tracking_number: (r) => r.trackingNumber,
    delivered_at_ist: (r) => at(r.deliveredAt),
  }),
  inventory: csvColumns<StockMoveRow>({
    changed_at_ist: (r) => at(r.createdAt),
    sku: (r) => r.sku,
    product: (r) => r.productName,
    reason: (r) => r.reason,
    change: (r) => r.delta,
    stock_after: (r) => r.stockAfter,
    order_number: (r) => r.orderNumber,
    note: (r) => r.note,
  }),
  customers: csvColumns<StoreCustomerRow>({
    customer: (r) => r.name,
    phone: (r) => r.phone,
    city: (r) => r.city,
    state: (r) => r.state,
    booked_orders: (r) => r.orders,
    spent: (r) => rs(r.spentPaise),
    all_orders: (r) => r.allOrders,
    last_order_at_ist: (r) => at(r.lastOrderAt),
  }),
  coupons: csvColumns<StoreCouponRow>({
    code: (r) => r.code,
    description: (r) => r.description,
    kind: (r) => r.kind,
    percent_off_bps: (r) => (r.kind === "percent" ? r.value : null),
    flat_off: (r) => (r.kind === "flat" ? rs(r.value) : null),
    min_order: (r) => rs(r.minOrderPaise),
    max_discount: (r) => rs(r.maxDiscountPaise),
    usage_limit: (r) => r.usageLimit,
    per_user_limit: (r) => r.perUserLimit,
    starts_at_ist: (r) => at(r.startsAt),
    ends_at_ist: (r) => at(r.endsAt),
    active: (r) => r.isActive,
    state: (r) => r.state,
    uses: (r) => r.uses,
    discount_given: (r) => rs(r.discountGivenPaise),
    created_at_ist: (r) => at(r.createdAt),
  }),
  reviews: csvColumns<StoreReviewRow>({
    updated_at_ist: (r) => at(r.updatedAt),
    status: (r) => r.status,
    rating: (r) => r.rating,
    product: (r) => r.productName,
    customer: (r) => r.customerName,
    order_number: (r) => r.orderNumber,
    title: (r) => r.title,
    body: (r) => r.body,
    created_at_ist: (r) => at(r.createdAt),
  }),
  returns: csvColumns<StoreReturnRow>({
    requested_at_ist: (r) => at(r.createdAt),
    status: (r) => r.status,
    order_number: (r) => r.orderNumber,
    customer: (r) => r.customerName,
    phone: (r) => r.phone,
    order_total: (r) => rs(r.orderTotalPaise),
    payment_mode: (r) => r.paymentMode,
    payment_status: (r) => r.paymentStatus,
    reason: (r) => r.reason,
    admin_note: (r) => r.adminNote,
    approved_at_ist: (r) => at(r.approvedAt),
    rejected_at_ist: (r) => at(r.rejectedAt),
    received_at_ist: (r) => at(r.receivedAt),
    refunded_at_ist: (r) => at(r.refundedAt),
  }),
  audit: csvColumns<StoreAuditRow>({
    at_ist: (r) => at(r.createdAt),
    actor_user_id: (r) => r.actorUserId,
    action: (r) => r.action,
    entity: (r) => r.entity,
    entity_id: (r) => r.entityId,
    data: (r) => (Object.keys(r.data ?? {}).length ? JSON.stringify(r.data) : ""),
  }),
};

// ─── Merchant panel (one vendor's own rows) ──────────────────────────

export interface DeliveryRow extends Keyed {
  serviceDate: string;
  shift: string;
  status: string;
  customerName: string;
  flat: string;
  tower: string;
  society: string;
  productName: string;
  qty: number;
  unitPricePaise: number;
  deliveredAt: D;
  failedReason: S;
}

export interface MerchantCustomerRow extends Keyed {
  name: string;
  phone: string;
  flat: string;
  tower: string;
  floor: string;
  society: string;
  userId: S;
  createdAt: Date;
  balancePaise: number;
}

export interface SubscriptionRow extends Keyed {
  customerName: string;
  flat: string;
  tower: string;
  society: string;
  productName: string;
  shift: string;
  qty: number;
  pricePaise: number;
  days: string[];
  startsOn: string;
  endsOn: S;
  createdAt: Date;
}

export interface LedgerRow extends Keyed {
  createdAt: Date;
  customerName: string;
  flat: string;
  tower: string;
  society: string;
  type: string;
  amountPaise: number;
  notes: S;
  invoiceNumber: S;
}

export interface PaymentRow extends Keyed {
  paidAt: D;
  customerName: string;
  purpose: string;
  orderNumber: S;
  bookingNumber: S;
  amountPaise: number;
  razorpayPaymentId: S;
}

export interface VendorReviewRow extends Keyed {
  updatedAt: Date;
  rating: number;
  authorName: string;
  comment: S;
  reply: S;
  repliedAt: D;
  isHidden: boolean;
}

/** "Priya Sharma" → "Priya S.", the same short name the storefront shows. */
export function shortName(full: string): string {
  const parts = full.trim().split(/\s+/);
  const first = parts[0] || "RUXs";
  return first + (parts.length > 1 ? ` ${parts[parts.length - 1]!.charAt(0).toUpperCase()}.` : "");
}

export const MERCHANT_COLUMNS = {
  orders: csvColumns<ShopOrderRow>({ ...shopOrderCore, ...shopOrderRest }),
  deliveries: csvColumns<DeliveryRow>({
    service_date: (r) => r.serviceDate,
    shift: (r) => r.shift,
    status: (r) => r.status,
    customer: (r) => r.customerName,
    address: (r) => flatText(r),
    product: (r) => r.productName,
    qty: (r) => r.qty,
    unit_price: (r) => rs(r.unitPricePaise),
    amount: (r) => rs(r.unitPricePaise * r.qty),
    delivered_at_ist: (r) => at(r.deliveredAt),
    failed_reason: (r) => r.failedReason,
  }),
  customers: csvColumns<MerchantCustomerRow>({
    customer: (r) => r.name,
    phone: (r) => r.phone,
    flat: (r) => r.flat,
    tower: (r) => r.tower,
    floor: (r) => r.floor,
    society: (r) => r.society,
    from_app: (r) => r.userId != null,
    balance_due: (r) => rs(r.balancePaise),
    added_at_ist: (r) => at(r.createdAt),
  }),
  subscriptions: csvColumns<SubscriptionRow>({
    customer: (r) => r.customerName,
    address: (r) => flatText(r),
    product: (r) => r.productName,
    shift: (r) => r.shift,
    qty: (r) => r.qty,
    unit_price: (r) => rs(r.pricePaise),
    days: (r) => r.days.join(" "),
    starts_on: (r) => r.startsOn,
    ends_on: (r) => r.endsOn,
    created_at_ist: (r) => at(r.createdAt),
  }),
  bills: csvColumns<InvoiceRow>({ ...invoiceCore, ...invoiceRest }),
  ledger: csvColumns<LedgerRow>({
    at_ist: (r) => at(r.createdAt),
    customer: (r) => r.customerName,
    address: (r) => flatText(r),
    type: (r) => r.type,
    amount: (r) => rs(r.amountPaise),
    notes: (r) => r.notes,
    invoice_number: (r) => r.invoiceNumber,
  }),
  bookings: csvColumns<BookingRow>({ ...bookingCore, ...bookingRest }),
  payments: csvColumns<PaymentRow>({
    paid_at_ist: (r) => at(r.paidAt),
    customer: (r) => r.customerName,
    purpose: (r) => r.purpose,
    reference: (r) => r.orderNumber ?? r.bookingNumber,
    amount: (r) => rs(r.amountPaise),
    razorpay_payment_id: (r) => r.razorpayPaymentId,
  }),
  payouts: csvColumns<PayoutRow>({
    requested_at_ist: (r) => at(r.requestedAt),
    status: (r) => r.status,
    amount: (r) => rs(r.amountPaise),
    period: (r) => r.period,
    reference: (r) => r.reference,
    note: (r) => r.note,
    processed_at_ist: (r) => at(r.processedAt),
  }),
  /** No admin notes and no household phone or email: the store sees what its disputes page shows. */
  tickets: csvColumns<TicketRow>({
    ...ticketCore,
    resolution: (r) => r.resolution,
    resolved_at_ist: (r) => at(r.resolvedAt),
  }),
  reviews: csvColumns<VendorReviewRow>({
    updated_at_ist: (r) => at(r.updatedAt),
    rating: (r) => r.rating,
    author: (r) => shortName(r.authorName),
    comment: (r) => r.comment,
    reply: (r) => r.reply,
    replied_at_ist: (r) => at(r.repliedAt),
    hidden_by_ruxs: (r) => r.isHidden,
  }),
  "kids-bookings": csvColumns<KidsBookingRow>({ ...kidsBookingCore, ...kidsBookingRest, ...kidsBookingTail }),
  "kids-enrollments": csvColumns<KidsEnrollmentRow>({ ...kidsEnrollmentCore, ...kidsEnrollmentRest, ...kidsEnrollmentTail }),
};

export type AdminExportResource = keyof typeof ADMIN_COLUMNS;
export type SellerExportResource = keyof typeof SELLER_COLUMNS;
export type MerchantExportResource = keyof typeof MERCHANT_COLUMNS;

const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
export const ADMIN_EXPORT_RESOURCES = keys(ADMIN_COLUMNS);
export const SELLER_EXPORT_RESOURCES = keys(SELLER_COLUMNS);
export const MERCHANT_EXPORT_RESOURCES = keys(MERCHANT_COLUMNS);
