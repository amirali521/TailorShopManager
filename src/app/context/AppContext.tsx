import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import type {
  AccessPermission,
  AllowedHelper,
  AppNotification,
  B2bCatalogItem,
  B2bCustomBuyer,
  B2bInvite,
  B2bLedgerEntry,
  B2bLink,
  Customer,
  CustomerMeasurement,
  Employee,
  EmployeePaymentRecord,
  EmployeeWorkRecord,
  HelperInvite,
  HelperLink,
  InventoryItem,
  LedgerRecord,
  MatchedContact,
  MeasurementField,
  MeasurementValue,
  OrderRecord,
  PaymentRecord,
  PublicBranding,
  SizingTemplate,
  UserProfile,
} from '../types/models';
import { normalizePermission } from '../types/models';
import {
  cleanShopValue,
  PLACEHOLDER_ADDRESSES,
  PLACEHOLDER_PHONES,
  PLACEHOLDER_SHOP_NAMES,
} from '../firebase/format';

interface AppContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  branding: PublicBranding | null;
  ownerShopName: string;
  ownerDisplayName: string;
  ownerPhone: string;
  ownerAddress: string;
  isSubUser: boolean;
  activeOwnerId: string;
  helperLink: HelperLink | null;
  wagePermission: AccessPermission;
  b2bPermission: AccessPermission;
  isB2bVisible: boolean;
  isOnline: boolean;
  syncStatus: 'synced' | 'syncing' | 'offline';
  theme: 'light' | 'dark';
  toggleTheme: () => void;

  // PIN lock state (local preference)
  pinEnabled: boolean;
  pinCode: string;
  isPinLocked: boolean;
  unlockPin: (code: string) => boolean;
  configurePin: (enabled: boolean, code?: string) => void;

  // Toast notifier
  toast: string | null;
  showToast: (msg: string) => void;

  // Live collections scoped to activeOwnerId
  customers: Customer[];
  templates: SizingTemplate[];
  fields: MeasurementField[];
  customerMeasurements: CustomerMeasurement[];
  measurementValues: MeasurementValue[];
  inventory: InventoryItem[];
  ledgers: LedgerRecord[];
  orders: OrderRecord[];
  payments: PaymentRecord[];
  employees: Employee[];
  employeeWork: EmployeeWorkRecord[];
  employeePayments: EmployeePaymentRecord[];
  b2bCatalog: B2bCatalogItem[];
  b2bCustomBuyers: B2bCustomBuyer[];
  allowedHelpers: AllowedHelper[];

  // Cross-shop collections
  notifications: AppNotification[];
  unreadCount: number;
  b2bLinks: B2bLink[];
  sellerEntries: B2bLedgerEntry[];
  buyerEntries: B2bLedgerEntry[];
  b2bInvitesSent: B2bInvite[];
  b2bInvitesReceived: B2bInvite[];
  helperInvitesSent: HelperInvite[];
  helperInvitesReceived: HelperInvite[];
  blockedUids: Set<string>;
  blockedByUids: Set<string>;
  matchedContacts: MatchedContact[];

  // Cross-tab deep links (e.g. from Inventory -> Record)
  pendingOpenCustomerLedger: string | null;
  setPendingOpenCustomerLedger: (customerId: string | null) => void;
  pendingB2bPartner: { id: string; name: string; isReadOnlyBuyer: boolean } | null;
  setPendingB2bPartner: (partner: { id: string; name: string; isReadOnlyBuyer: boolean } | null) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const THEME_KEY = 'tsm_atelier_theme';
const PIN_ENABLED_KEY = 'tsm_pin_enabled';
const PIN_CODE_KEY = 'tsm_pin_code';

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [branding, setBranding] = useState<PublicBranding | null>(null);
  const [ownerBranding, setOwnerBranding] = useState<PublicBranding | null>(null);
  const [helperLink, setHelperLink] = useState<HelperLink | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [pinEnabled, setPinEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PIN_ENABLED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [pinCode, setPinCode] = useState<string>(() => {
    try {
      return localStorage.getItem(PIN_CODE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [isPinLocked, setIsPinLocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PIN_ENABLED_KEY) === 'true' && Boolean(localStorage.getItem(PIN_CODE_KEY));
    } catch {
      return false;
    }
  });

  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [toast, setToast] = useState<string | null>(null);

  // Collections
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [templates, setTemplates] = useState<SizingTemplate[]>([]);
  const [fields, setFields] = useState<MeasurementField[]>([]);
  const [customerMeasurements, setCustomerMeasurements] = useState<CustomerMeasurement[]>([]);
  const [measurementValues, setMeasurementValues] = useState<MeasurementValue[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [ledgers, setLedgers] = useState<LedgerRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [employeeWork, setEmployeeWork] = useState<EmployeeWorkRecord[]>([]);
  const [employeePayments, setEmployeePayments] = useState<EmployeePaymentRecord[]>([]);
  const [b2bCatalog, setB2bCatalog] = useState<B2bCatalogItem[]>([]);
  const [b2bCustomBuyers, setB2bCustomBuyers] = useState<B2bCustomBuyer[]>([]);
  const [allowedHelpers, setAllowedHelpers] = useState<AllowedHelper[]>([]);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [b2bLinks, setB2bLinks] = useState<B2bLink[]>([]);
  const [sellerEntries, setSellerEntries] = useState<B2bLedgerEntry[]>([]);
  const [buyerEntries, setBuyerEntries] = useState<B2bLedgerEntry[]>([]);
  const [b2bInvitesSent, setB2bInvitesSent] = useState<B2bInvite[]>([]);
  const [b2bInvitesReceived, setB2bInvitesReceived] = useState<B2bInvite[]>([]);
  const [helperInvitesSent, setHelperInvitesSent] = useState<HelperInvite[]>([]);
  const [helperInvitesReceived, setHelperInvitesReceived] = useState<HelperInvite[]>([]);
  const [blockedUids, setBlockedUids] = useState<Set<string>>(new Set());
  const [blockedByUids, setBlockedByUids] = useState<Set<string>>(new Set());
  const [matchedContacts, setMatchedContacts] = useState<MatchedContact[]>([]);
  const [pendingOpenCustomerLedger, setPendingOpenCustomerLedger] = useState<string | null>(null);
  const [pendingB2bPartner, setPendingB2bPartner] = useState<{ id: string; name: string; isReadOnlyBuyer: boolean } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const unlockPin = useCallback(
    (code: string) => {
      if (code === pinCode) {
        setIsPinLocked(false);
        return true;
      }
      return false;
    },
    [pinCode]
  );

  const configurePin = useCallback((enabled: boolean, code?: string) => {
    const nextCode = code !== undefined ? code : pinCode;
    setPinEnabled(enabled);
    if (code !== undefined) setPinCode(nextCode);
    setIsPinLocked(false);
    try {
      localStorage.setItem(PIN_ENABLED_KEY, String(enabled));
      if (code !== undefined) localStorage.setItem(PIN_CODE_KEY, nextCode);
    } catch {
      // ignore
    }
  }, [pinCode]);

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setProfile(null);
        setBranding(null);
        setHelperLink(null);
        setOwnerBranding(null);
        setCustomers([]);
        setTemplates([]);
        setFields([]);
        setCustomerMeasurements([]);
        setMeasurementValues([]);
        setInventory([]);
        setLedgers([]);
        setOrders([]);
        setPayments([]);
        setEmployees([]);
        setEmployeeWork([]);
        setEmployeePayments([]);
        setB2bCatalog([]);
        setB2bCustomBuyers([]);
        setAllowedHelpers([]);
        setNotifications([]);
        setB2bLinks([]);
        setSellerEntries([]);
        setBuyerEntries([]);
        setB2bInvitesSent([]);
        setB2bInvitesReceived([]);
        setHelperInvitesSent([]);
        setHelperInvitesReceived([]);
        setBlockedUids(new Set());
        setBlockedByUids(new Set());
        setMatchedContacts([]);
        setPendingOpenCustomerLedger(null);
        setPendingB2bPartner(null);
      }
    });
    return () => unsub();
  }, []);

  const isSubUser = Boolean(user && helperLink && helperLink.ownerId && helperLink.ownerId !== user.uid);
  const activeOwnerId = user ? (isSubUser && helperLink ? helperLink.ownerId : user.uid) : '';
  const wagePermission: AccessPermission = isSubUser
    ? normalizePermission(helperLink?.wagePermission)
    : 'ADD_AND_EDIT';
  const b2bPermission: AccessPermission = isSubUser
    ? normalizePermission(helperLink?.b2bPermission)
    : 'ADD_AND_EDIT';

  // User-level listeners (profile, branding, helper_links, notifications, blocks, matched_contacts, invites)
  useEffect(() => {
    if (!user) {
      setMatchedContacts([]);
      return;
    }
    const uid = user.uid;
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(doc(db, 'users', uid), (snap) => {
        if (snap.exists()) setProfile({ uid, ...(snap.data() as Omit<UserProfile, 'uid'>) });
        else setProfile({ uid, email: user.email || '', personalName: user.displayName || '' });
      }, () => {})
    );

    unsubs.push(
      onSnapshot(doc(db, 'users', uid, 'public_meta', 'branding'), (snap) => {
        setBranding(snap.exists() ? (snap.data() as PublicBranding) : null);
      }, () => {})
    );

    unsubs.push(
      onSnapshot(doc(db, 'helper_links', uid), (snap) => {
        if (snap.exists()) {
          const d = snap.data() as HelperLink;
          setHelperLink({
            ...d,
            wagePermission: normalizePermission(d.wagePermission),
            b2bPermission: normalizePermission(d.b2bPermission),
          });
        } else {
          setHelperLink(null);
        }
      }, () => setHelperLink(null))
    );

    unsubs.push(
      onSnapshot(collection(db, 'users', uid, 'notifications'), (snap) => {
        const list: AppNotification[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }));
        list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setNotifications(list);
      }, () => {})
    );

    unsubs.push(
      onSnapshot(collection(db, 'users', uid, 'blocks'), (snap) => {
        const s = new Set<string>();
        snap.forEach((d) => s.add(d.id));
        setBlockedUids(s);
      }, () => {})
    );

    unsubs.push(
      onSnapshot(collection(db, 'users', uid, 'blocked_by'), (snap) => {
        const s = new Set<string>();
        snap.forEach((d) => s.add(d.id));
        setBlockedByUids(s);
      }, () => {})
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'users', uid, 'matched_contacts'),
        (snap) => {
          const list: MatchedContact[] = [];
          snap.forEach((d) => {
            const raw = d.data() as Partial<MatchedContact>;
            const appUserId = (raw.appUserId || d.id || '').trim();
            if (!appUserId || appUserId === uid) return;
            list.push({
              appUserId,
              name: typeof raw.name === 'string' ? raw.name : '',
              phone: typeof raw.phone === 'string' ? raw.phone : '',
              normalizedPhone: typeof raw.normalizedPhone === 'string' ? raw.normalizedPhone : '',
              proprietorName: typeof raw.proprietorName === 'string' ? raw.proprietorName : '',
              isAppUser: raw.isAppUser !== false,
              syncedFromDevice: Boolean(raw.syncedFromDevice),
              updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0,
            });
          });
          setMatchedContacts(list);
        },
        () => {
          setMatchedContacts([]);
        }
      )
    );

    unsubs.push(
      onSnapshot(query(collection(db, 'b2b_invites'), where('requesterId', '==', uid)), (snap) => {
        const list: B2bInvite[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<B2bInvite, 'id'>) }));
        setB2bInvitesSent(list);
      }, () => {})
    );

    unsubs.push(
      onSnapshot(query(collection(db, 'b2b_invites'), where('targetId', '==', uid)), (snap) => {
        const list: B2bInvite[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<B2bInvite, 'id'>) }));
        setB2bInvitesReceived(list);
      }, () => {})
    );

    unsubs.push(
      onSnapshot(query(collection(db, 'helper_invites'), where('ownerId', '==', uid)), (snap) => {
        const list: HelperInvite[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<HelperInvite, 'id'>) }));
        setHelperInvitesSent(list);
      }, () => {})
    );

    unsubs.push(
      onSnapshot(query(collection(db, 'helper_invites'), where('helperUid', '==', uid)), (snap) => {
        const list: HelperInvite[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<HelperInvite, 'id'>) }));
        setHelperInvitesReceived(list);
      }, () => {})
    );

    unsubs.push(
      onSnapshot(query(collection(db, 'b2b_entries'), where('buyerId', '==', uid)), (snap) => {
        const list: B2bLedgerEntry[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<B2bLedgerEntry, 'id'>) }));
        setBuyerEntries(list);
      }, () => {})
    );

    return () => {
      unsubs.forEach((fn) => fn());
      setMatchedContacts([]);
    };
  }, [user]);

  // Shop-scoped listeners (activeOwnerId)
  useEffect(() => {
    if (!user || !activeOwnerId) return;
    const ownerId = activeOwnerId;
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(doc(db, 'users', ownerId, 'public_meta', 'branding'), (snap) => {
        setOwnerBranding(snap.exists() ? (snap.data() as PublicBranding) : null);
      }, () => {})
    );

    const listenSoft = <T extends { id: string; isDeleted?: boolean }>(
      subcol: string,
      setter: (items: T[]) => void
    ) => {
      unsubs.push(
        onSnapshot(collection(db, 'users', ownerId, subcol), (snap) => {
          const list: T[] = [];
          snap.forEach((d) => {
            const item = { id: d.id, ...(d.data() as Omit<T, 'id'>) } as T;
            if (!item.isDeleted) list.push(item);
          });
          setter(list);
        }, () => {})
      );
    };

    listenSoft<Customer>('customers', (list) => {
      list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      setCustomers(list);
    });
    listenSoft<SizingTemplate>('sizing_templates', (list) => {
      list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      setTemplates(list);
    });
    listenSoft<MeasurementField>('measurement_fields', (list) => {
      list.sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));
      setFields(list);
    });
    listenSoft<CustomerMeasurement>('customer_measurements', (list) => {
      list.sort((a, b) => (b.date || 0) - (a.date || 0));
      setCustomerMeasurements(list);
    });
    listenSoft<MeasurementValue>('measurement_values', setMeasurementValues);
    listenSoft<InventoryItem>('inventory_items', (list) => {
      list.sort((a, b) => a.name.localeCompare(b.name));
      setInventory(list);
    });
    listenSoft<LedgerRecord>('ledger_records', setLedgers);
    listenSoft<OrderRecord>('order_records', (list) => {
      list.sort((a, b) => (b.orderDate || 0) - (a.orderDate || 0));
      setOrders(list);
    });
    listenSoft<PaymentRecord>('payment_records', (list) => {
      list.sort((a, b) => (b.paymentDate || 0) - (a.paymentDate || 0));
      setPayments(list);
    });
    listenSoft<Employee>('employees', (list) => {
      list.sort((a, b) => a.name.localeCompare(b.name));
      setEmployees(list);
    });
    listenSoft<EmployeeWorkRecord>('employee_work_records', (list) => {
      list.sort((a, b) => (b.date || 0) - (a.date || 0));
      setEmployeeWork(list);
    });
    listenSoft<EmployeePaymentRecord>('employee_payment_records', (list) => {
      list.sort((a, b) => (b.date || 0) - (a.date || 0));
      setEmployeePayments(list);
    });

    unsubs.push(
      onSnapshot(collection(db, 'users', ownerId, 'b2b_items'), (snap) => {
        const list: B2bCatalogItem[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<B2bCatalogItem, 'id'>) }));
        list.sort((a, b) => a.name.localeCompare(b.name));
        setB2bCatalog(list);
      }, () => {})
    );

    unsubs.push(
      onSnapshot(collection(db, 'users', ownerId, 'b2b_custom_buyers'), (snap) => {
        const list: B2bCustomBuyer[] = [];
        snap.forEach((d) => {
          const raw = d.data() as Partial<B2bCustomBuyer>;
          const id = (raw.id || d.id || '').trim();
          const name = (raw.name || '').trim();
          if (!id || !name) return;
          list.push({
            id,
            ownerId: (raw.ownerId || ownerId).trim(),
            name,
            phone: (raw.phone || '').trim(),
            createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : 0,
            updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0,
          });
        });
        list.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
        setB2bCustomBuyers(list);
      }, () => {})
    );

    unsubs.push(
      onSnapshot(collection(db, 'users', ownerId, 'allowed_helpers'), (snap) => {
        const list: AllowedHelper[] = [];
        snap.forEach((d) => {
          const h = d.data() as AllowedHelper;
          list.push({
            ...h,
            helperUid: h.helperUid || d.id,
            wagePermission: normalizePermission(h.wagePermission),
            b2bPermission: normalizePermission(h.b2bPermission),
          });
        });
        setAllowedHelpers(list);
      }, () => {})
    );

    unsubs.push(
      onSnapshot(query(collection(db, 'b2b_links'), where('participants', 'array-contains', ownerId)), (snap) => {
        const list: B2bLink[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<B2bLink, 'id'>) }));
        setB2bLinks(list);
      }, () => {})
    );

    unsubs.push(
      onSnapshot(query(collection(db, 'b2b_entries'), where('sellerId', '==', ownerId)), (snap) => {
        const list: B2bLedgerEntry[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<B2bLedgerEntry, 'id'>) }));
        setSellerEntries(list);
      }, () => {})
    );

    return () => unsubs.forEach((fn) => fn());
  }, [user, activeOwnerId]);

  const ownerShopName = useMemo(() => {
    if (isSubUser && helperLink) {
      return (
        cleanShopValue(ownerBranding?.shopName, PLACEHOLDER_SHOP_NAMES) ||
        cleanShopValue(helperLink.ownerShopName, PLACEHOLDER_SHOP_NAMES) ||
        helperLink.ownerName ||
        'Partner Shop'
      );
    }
    return (
      cleanShopValue(branding?.shopName, PLACEHOLDER_SHOP_NAMES) ||
      cleanShopValue(profile?.shopName, PLACEHOLDER_SHOP_NAMES) ||
      profile?.personalName ||
      profile?.ownerName ||
      user?.displayName ||
      'Tailor Shop'
    );
  }, [isSubUser, helperLink, ownerBranding, branding, profile, user]);

  const ownerDisplayName = useMemo(() => {
    if (isSubUser && helperLink) {
      return ownerBranding?.ownerName || helperLink.ownerName || 'Shop Owner';
    }
    return (
      branding?.ownerName ||
      profile?.ownerName ||
      profile?.personalName ||
      user?.displayName ||
      'Proprietor'
    );
  }, [isSubUser, helperLink, ownerBranding, branding, profile, user]);

  const ownerPhone = useMemo(() => {
    if (isSubUser) return cleanShopValue(ownerBranding?.shopPhone, PLACEHOLDER_PHONES);
    return (
      cleanShopValue(branding?.shopPhone, PLACEHOLDER_PHONES) ||
      cleanShopValue(profile?.shopPhone, PLACEHOLDER_PHONES) ||
      (profile?.phone || '').trim()
    );
  }, [isSubUser, ownerBranding, branding, profile]);

  const ownerAddress = useMemo(() => {
    if (isSubUser) return cleanShopValue(ownerBranding?.shopAddress, PLACEHOLDER_ADDRESSES);
    return (
      cleanShopValue(branding?.shopAddress, PLACEHOLDER_ADDRESSES) ||
      cleanShopValue(profile?.shopAddress, PLACEHOLDER_ADDRESSES) ||
      (profile?.address || '').trim()
    );
  }, [isSubUser, ownerBranding, branding, profile]);

  const isB2bVisible = useMemo(() => {
    if (isSubUser) {
      return b2bPermission === 'ADD_ONLY' || b2bPermission === 'ADD_AND_EDIT';
    }
    return Boolean(
      profile?.b2bEnabled ||
        b2bLinks.length > 0 ||
        buyerEntries.length > 0 ||
        sellerEntries.length > 0 ||
        b2bCustomBuyers.length > 0
    );
  }, [
    isSubUser,
    b2bPermission,
    profile?.b2bEnabled,
    b2bLinks.length,
    buyerEntries.length,
    sellerEntries.length,
    b2bCustomBuyers.length,
  ]);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.isRead).length, [notifications]);

  const value: AppContextValue = {
    authReady,
    user,
    profile,
    branding,
    ownerShopName,
    ownerDisplayName,
    ownerPhone,
    ownerAddress,
    isSubUser,
    activeOwnerId,
    helperLink,
    wagePermission,
    b2bPermission,
    isB2bVisible,
    isOnline,
    syncStatus: isOnline ? 'synced' : 'offline',
    theme,
    toggleTheme,
    pinEnabled,
    pinCode,
    isPinLocked,
    unlockPin,
    configurePin,
    toast,
    showToast,
    customers,
    templates,
    fields,
    customerMeasurements,
    measurementValues,
    inventory,
    ledgers,
    orders,
    payments,
    employees,
    employeeWork,
    employeePayments,
    b2bCatalog,
    b2bCustomBuyers,
    allowedHelpers,
    notifications,
    unreadCount,
    b2bLinks,
    sellerEntries,
    buyerEntries,
    b2bInvitesSent,
    b2bInvitesReceived,
    helperInvitesSent,
    helperInvitesReceived,
    blockedUids,
    blockedByUids,
    matchedContacts,
    pendingOpenCustomerLedger,
    setPendingOpenCustomerLedger,
    pendingB2bPartner,
    setPendingB2bPartner,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
