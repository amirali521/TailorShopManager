export type AccessPermission = 'NONE' | 'ADD_ONLY' | 'ADD_AND_EDIT';

export function normalizePermission(raw: unknown): AccessPermission {
  const val = String(raw || '').trim().toUpperCase();
  if (val === 'ADD_AND_EDIT' || val === 'MANAGE') return 'ADD_AND_EDIT';
  if (val === 'ADD_ONLY' || val === 'VIEW_ONLY') return 'ADD_ONLY';
  return 'NONE';
}

export function permissionLabel(perm: AccessPermission): string {
  switch (perm) {
    case 'ADD_AND_EDIT':
      return 'Add & Edit';
    case 'ADD_ONLY':
      return 'Add Only';
    default:
      return 'Blocked';
  }
}

export interface UserProfile {
  uid: string;
  email?: string;
  personalName?: string;
  ownerName?: string;
  phone?: string;
  address?: string;
  shopName?: string;
  shopPhone?: string;
  shopAddress?: string;
  b2bEnabled?: boolean;
}

export interface PublicBranding {
  shopName?: string;
  shopPhone?: string;
  shopAddress?: string;
  ownerName?: string;
}

export interface DirectoryOwner {
  uid: string;
  shopName?: string;
  ownerName?: string;
  personalName?: string;
  phone?: string;
  personalPhone?: string;
  address?: string;
  personalAddress?: string;
  email?: string;
}

export interface MatchedContact {
  appUserId: string;
  name: string;
  phone: string;
  normalizedPhone: string;
  proprietorName: string;
  isAppUser: boolean;
  syncedFromDevice: boolean;
  updatedAt: number;
}

export interface AppNotification {
  id: string;
  senderId: string;
  senderName: string;
  title: string;
  message: string;
  timestamp: number;
  isRead: boolean;
}

export interface Customer {
  id: string;
  userId: string;
  name: string;
  phone: string;
  address: string;
  updatedAt: number;
  isSynced: boolean;
  isDeleted: boolean;
}

export interface SizingTemplate {
  id: string;
  userId: string;
  name: string;
  updatedAt: number;
  isSynced: boolean;
  isDeleted: boolean;
}

export type MeasurementFieldType = 'TEXT' | 'NUMBER' | 'RADIO' | 'CHECKBOX';

export interface MeasurementField {
  id: string;
  userId: string;
  templateId: string;
  label: string;
  type: MeasurementFieldType;
  options: string;
  displayOrder: number;
  isDemand: boolean;
  hasSubInput: boolean;
  subInputType: MeasurementFieldType | string;
  subInputLabel: string;
  subInputOptions: string;
  subInputTargetOption: string;
  hasNoteInput: boolean;
  updatedAt: number;
  isSynced: boolean;
  isDeleted: boolean;
}

export interface CustomerMeasurement {
  id: string;
  userId: string;
  customerId: string;
  templateId: string;
  templateName: string;
  title: string;
  date: number;
  updatedAt: number;
  isSynced: boolean;
  isDeleted: boolean;
}

export interface MeasurementValue {
  id: string;
  userId: string;
  customerId: string;
  measurementId: string;
  fieldId: string;
  value: string;
  subValue: string;
  note: string;
  fieldLabel: string;
  fieldType: string;
  fieldOptions: string;
  displayOrder: number;
  isDemand: boolean;
  hasSubInput: boolean;
  subInputType: string;
  subInputLabel: string;
  subInputOptions: string;
  subInputTargetOption: string;
  hasNoteInput: boolean;
  updatedAt: number;
  isSynced: boolean;
  isDeleted: boolean;
}

export interface InventoryItem {
  id: string;
  userId: string;
  name: string;
  unitType: 'Meters' | 'Suits';
  purchasePrice: number;
  sellingPrice: number;
  stockQuantity: number;
  updatedAt: number;
  isSynced: boolean;
  isDeleted: boolean;
}

export interface LedgerRecord {
  id: string;
  userId: string;
  customerId: string;
  totalValue: number;
  amountPaid: number;
  pendingDebt: number;
  updatedAt: number;
  isSynced: boolean;
  isDeleted: boolean;
}

export type OrderStatus = 'PENDING' | 'COMPLETED' | 'RETURNED';

export interface OrderRecord {
  id: string;
  userId: string;
  customerId: string;
  ledgerId: string;
  itemName: string;
  price: number;
  quantity: number;
  orderDate: number;
  isCompleted: boolean;
  status: OrderStatus;
  updatedAt: number;
  isSynced: boolean;
  isDeleted: boolean;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  customerId: string;
  ledgerId: string;
  amountPaid: number;
  paymentDate: number;
  note: string;
  updatedAt: number;
  isSynced: boolean;
  isDeleted: boolean;
}

export interface RateItem {
  name: string;
  rate: number;
}

export interface Employee {
  id: string;
  userId: string;
  name: string;
  phoneOrEmail: string;
  role: string;
  defaultPieceRate: number;
  notes: string;
  createdAt: number;
  rateItemsJson: string;
  isCycleOpen: boolean;
  wagePermission: AccessPermission;
  updatedAt: number;
  isSynced: boolean;
  isDeleted: boolean;
}

export interface EmployeeWorkRecord {
  id: string;
  userId: string;
  employeeId: string;
  suitType: string;
  piecesCount: number;
  ratePaid: number;
  totalAmount: number;
  date: number;
  notes: string;
  isClosed: boolean;
  updatedAt: number;
  isSynced: boolean;
  isDeleted: boolean;
}

export interface EmployeePaymentRecord {
  id: string;
  userId: string;
  employeeId: string;
  paymentType: 'PAYMENT' | 'ADVANCE';
  amount: number;
  date: number;
  notes: string;
  isClosed: boolean;
  updatedAt: number;
  isSynced: boolean;
  isDeleted: boolean;
}

export interface B2bCatalogItem {
  id: string;
  ownerId: string;
  name: string;
  defaultPrice: number;
  updatedAt: number;
}

export interface B2bLineItem {
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
  inventoryItemId?: string;
  costPrice?: number;
}

export type B2bPaymentStatus = 'FULL' | 'PARTIAL' | 'PENDING' | 'PAYMENT';

export interface B2bLedgerEntry {
  id: string;
  sellerId: string;
  sellerName: string;
  buyerId: string;
  buyerName: string;
  entryType: 'ORDER' | 'PAYMENT';
  items: B2bLineItem[];
  totalAmount: number;
  paidAmount: number;
  balanceDelta: number;
  paymentStatus: B2bPaymentStatus;
  note: string;
  createdAt: number;
  updatedAt: number;
  createdByUid: string;
  createdByName: string;
}

export interface B2bInvite {
  id: string;
  requesterId: string;
  requesterName: string;
  requesterShopName: string;
  targetId: string;
  targetName: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'REMOVED';
  chatId: string;
  chatMessageId: string;
  createdAt: number;
  updatedAt: number;
}

export interface B2bLink {
  id: string;
  partnerAId: string;
  partnerAName: string;
  partnerBId: string;
  partnerBName: string;
  participants: [string, string] | string[];
  linkedAt: number;
}

export interface B2bPartnerProfile {
  uid: string;
  shopName: string;
  proprietorName: string;
  phone: string;
  address: string;
}

export const B2B_CUSTOM_BUYER_PREFIX = 'custom_';

export function isCustomB2bBuyerId(id: string): boolean {
  return (id || '').trim().startsWith(B2B_CUSTOM_BUYER_PREFIX);
}

export interface B2bCustomBuyer {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  createdAt: number;
  updatedAt: number;
}

export interface HelperInvite {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  ownerShopName: string;
  helperUid: string;
  helperEmail: string;
  helperName: string;
  wagePermission: AccessPermission;
  b2bPermission: AccessPermission;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'REMOVED';
  chatId: string;
  chatMessageId: string;
  createdAt: number;
  updatedAt: number;
}

export interface AllowedHelper {
  helperUid: string;
  helperEmail: string;
  helperName: string;
  ownerId: string;
  wagePermission: AccessPermission;
  b2bPermission: AccessPermission;
  linkedAt: number;
}

export interface HelperLink {
  helperUid: string;
  helperEmail: string;
  helperName: string;
  ownerId: string;
  ownerName: string;
  ownerShopName: string;
  wagePermission: AccessPermission;
  b2bPermission: AccessPermission;
  updatedAt: number;
}

export interface SharedCustomerBundle {
  customer: Customer;
  measurements: CustomerMeasurement[];
  values: MeasurementValue[];
}

export type ChatShareStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'removed';

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  receiverId: string;
  content: string;
  timestamp: number;
  type: 'text' | 'measurements' | 'helper_request' | 'b2b_request';
  customerNames?: string[];
  sharedCustomers?: SharedCustomerBundle[];
  shareStatus?: ChatShareStatus;
  wagePermission?: AccessPermission | string;
  b2bPermission?: AccessPermission | string;
  helperInviteId?: string;
  b2bInviteId?: string;
}

export interface CreateOrderLine {
  label: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  isStitching?: boolean;
  associatedInventoryItemId?: string;
}

export function getB2bSummaryText(entry: B2bLedgerEntry): string {
  if (entry.entryType === 'PAYMENT') {
    return entry.note?.trim() ? `Payment • ${entry.note.trim()}` : 'Cash Payment';
  }
  const joined = (entry.items || [])
    .map((line) => {
      const q = Math.abs(line.quantity % 1) < 0.0001 ? String(Math.round(line.quantity)) : line.quantity.toFixed(1);
      return `${line.name} ×${q}`;
    })
    .join(', ');
  return joined || entry.note?.trim() || 'Material Supply';
}

export function getPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function b2bPartnerIdFor(link: B2bLink, myShopOwnerId: string): string {
  return link.partnerAId === myShopOwnerId ? link.partnerBId : link.partnerAId;
}

export function b2bPartnerNameFor(link: B2bLink, myShopOwnerId: string): string {
  return link.partnerAId === myShopOwnerId
    ? (link.partnerBName || 'Partner Shop')
    : (link.partnerAName || 'Partner Shop');
}

export const GLOBAL_NOTES_FIELD_ID = 'global_notes_field';
