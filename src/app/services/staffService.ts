import { doc, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import { fmtSlashDateTime, newId } from '../firebase/format';
import { runGuarded } from '../firebase/guards';
import type {
  AccessPermission,
  Employee,
  EmployeePaymentRecord,
  EmployeeWorkRecord,
  RateItem,
} from '../types/models';

export function parseRateItems(rateItemsJson: string, fallbackRate: number): RateItem[] {
  try {
    const parsed = JSON.parse(rateItemsJson || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed
        .map((r) => ({
          name: String(r?.name || '').trim(),
          rate: Math.max(0, Number(r?.rate) || 0),
        }))
        .filter((r) => r.name.length > 0);
    }
  } catch {
    // Fallback below
  }
  const base = Number(fallbackRate) || 0;
  if (base > 0) {
    return [{ name: 'Standard', rate: base }];
  }
  return [];
}

/**
 * Matches Android StaffPages.kt format: "SizeLabel: Client Name / Suit ID"
 */
export function splitSuitType(suitType: string): { label: string; clientOrSuitId: string } {
  const raw = (suitType || '').trim();
  const sepIdx = raw.indexOf(': ');
  if (sepIdx >= 0) {
    return {
      label: raw.slice(0, sepIdx).trim(),
      clientOrSuitId: raw.slice(sepIdx + 2).trim(),
    };
  }
  return { label: raw, clientOrSuitId: '' };
}

export function combineSuitType(label: string, clientOrSuitId: string): string {
  const cleanLabel = (label || '').trim() || 'Suit';
  const cleanClient = (clientOrSuitId || '').trim();
  return cleanClient ? `${cleanLabel}: ${cleanClient}` : cleanLabel;
}

export function stripClosedTag(notes: string): string {
  const n = (notes || '').trim();
  if (!n || n.startsWith('Closed on ')) return '';
  return n.replace(/\s*\[Closed Period on [^\]]+\]/g, '').trim();
}

export async function saveEmployee(
  ownerId: string,
  data: {
    id?: string;
    name: string;
    phoneOrEmail: string;
    role: string;
    defaultPieceRate: number;
    notes: string;
    rateItems: RateItem[];
    wagePermission: AccessPermission;
    isCycleOpen?: boolean;
    createdAt?: number;
  }
): Promise<string | null> {
  return runGuarded(`save_emp_${data.id || 'new'}`, async () => {
    const id = data.id || newId();
    const now = Date.now();
    const cleanRates = (data.rateItems || [])
      .map((r) => ({ name: r.name.trim(), rate: Math.max(0, Number(r.rate) || 0) }))
      .filter((r) => r.name.length > 0 && r.rate > 0);
    const derivedDefault =
      cleanRates.length > 0
        ? cleanRates[0].rate
        : Math.max(0, Number(data.defaultPieceRate) || 0);
    const payload: Employee = {
      id,
      userId: ownerId,
      name: data.name.trim(),
      phoneOrEmail: data.phoneOrEmail.trim(),
      role: data.role.trim() || 'Helper',
      defaultPieceRate: derivedDefault,
      notes: data.notes.trim(),
      createdAt: data.createdAt || now,
      rateItemsJson: JSON.stringify(cleanRates),
      isCycleOpen: data.isCycleOpen !== undefined ? data.isCycleOpen : true,
      wagePermission: data.wagePermission || 'ADD_ONLY',
      updatedAt: now,
      isSynced: true,
      isDeleted: false,
    };
    await setDoc(doc(db, 'users', ownerId, 'employees', id), payload, { merge: true });
    return id;
  });
}

export async function updateEmployeePermission(
  ownerId: string,
  employeeId: string,
  wagePermission: AccessPermission
): Promise<void> {
  await runGuarded(`emp_perm_${employeeId}`, async () => {
    await setDoc(
      doc(db, 'users', ownerId, 'employees', employeeId),
      { wagePermission, updatedAt: Date.now(), isSynced: true },
      { merge: true }
    );
  });
}

export async function softDeleteEmployee(
  ownerId: string,
  employeeId: string,
  workRecords: EmployeeWorkRecord[] = [],
  paymentRecords: EmployeePaymentRecord[] = []
): Promise<void> {
  await runGuarded(`del_emp_${employeeId}`, async () => {
    const now = Date.now();
    const refs = [
      doc(db, 'users', ownerId, 'employees', employeeId),
      ...workRecords
        .filter((w) => !w.isDeleted && w.employeeId === employeeId)
        .map((w) => doc(db, 'users', ownerId, 'employee_work_records', w.id)),
      ...paymentRecords
        .filter((p) => !p.isDeleted && p.employeeId === employeeId)
        .map((p) => doc(db, 'users', ownerId, 'employee_payment_records', p.id)),
    ];
    for (let i = 0; i < refs.length; i += 400) {
      const batch = writeBatch(db);
      refs.slice(i, i + 400).forEach((ref) => {
        batch.set(ref, { isDeleted: true, updatedAt: now, isSynced: true }, { merge: true });
      });
      await batch.commit();
    }
  });
}

export async function saveWorkRecord(params: {
  ownerId: string;
  isSubUser: boolean;
  userEmail?: string | null;
  wagePermission?: AccessPermission;
  employee: Employee;
  id?: string;
  suitType: string;
  piecesCount: number;
  ratePaid: number;
  date?: number;
  notes: string;
}): Promise<string | null> {
  if (params.isSubUser) {
    if (params.wagePermission === 'NONE') throw new Error('Wage logging blocked by owner.');
    if (params.id && params.wagePermission !== 'ADD_AND_EDIT') {
      throw new Error('Only Add New Wages is allowed.');
    }
    const emailMatch =
      (params.employee.phoneOrEmail || '').trim().toLowerCase() ===
      (params.userEmail || '').trim().toLowerCase();
    if (!emailMatch) {
      throw new Error('You can only log work for your own employee record.');
    }
  }
  return runGuarded(`save_work_${params.id || params.employee.id}`, async () => {
    const id = params.id || newId();
    const qty = Math.max(1, Number(params.piecesCount) || 1);
    const rate = Math.max(0, Number(params.ratePaid) || 0);
    const now = Date.now();
    const payload: EmployeeWorkRecord = {
      id,
      userId: params.ownerId,
      employeeId: params.employee.id,
      suitType: params.suitType.trim() || 'Suit',
      piecesCount: qty,
      ratePaid: rate,
      totalAmount: qty * rate,
      date: params.date || now,
      notes: params.notes.trim(),
      isClosed: false,
      updatedAt: now,
      isSynced: true,
      isDeleted: false,
    };
    await setDoc(doc(db, 'users', params.ownerId, 'employee_work_records', id), payload, { merge: true });
    return id;
  });
}

export async function softDeleteWorkRecord(
  ownerId: string,
  isSubUser: boolean,
  recordId: string
): Promise<void> {
  if (isSubUser) throw new Error('Helpers cannot delete work records.');
  await runGuarded(`del_work_${recordId}`, async () => {
    await setDoc(
      doc(db, 'users', ownerId, 'employee_work_records', recordId),
      { isDeleted: true, updatedAt: Date.now(), isSynced: true },
      { merge: true }
    );
  });
}

export async function saveEmployeePaymentRecord(params: {
  ownerId: string;
  isSubUser: boolean;
  id?: string;
  employeeId: string;
  paymentType: 'PAYMENT' | 'ADVANCE';
  amount: number;
  date?: number;
  notes: string;
}): Promise<string | null> {
  if (params.isSubUser) throw new Error('Helpers cannot add or edit payments/advances.');
  return runGuarded(`save_emp_pay_${params.id || params.employeeId}`, async () => {
    const id = params.id || newId();
    const now = Date.now();
    const payload: EmployeePaymentRecord = {
      id,
      userId: params.ownerId,
      employeeId: params.employeeId,
      paymentType: params.paymentType,
      amount: Math.max(0, Number(params.amount) || 0),
      date: params.date || now,
      notes: params.notes.trim(),
      isClosed: false,
      updatedAt: now,
      isSynced: true,
      isDeleted: false,
    };
    await setDoc(doc(db, 'users', params.ownerId, 'employee_payment_records', id), payload, { merge: true });
    return id;
  });
}

export async function softDeleteEmployeePaymentRecord(
  ownerId: string,
  isSubUser: boolean,
  recordId: string
): Promise<void> {
  if (isSubUser) throw new Error('Helpers cannot delete payment records.');
  await runGuarded(`del_emp_pay_${recordId}`, async () => {
    await setDoc(
      doc(db, 'users', ownerId, 'employee_payment_records', recordId),
      { isDeleted: true, updatedAt: Date.now(), isSynced: true },
      { merge: true }
    );
  });
}

export async function closeEmployeePeriod(params: {
  ownerId: string;
  isSubUser: boolean;
  employeeId: string;
  workRecords: EmployeeWorkRecord[];
  paymentRecords: EmployeePaymentRecord[];
}): Promise<void> {
  if (params.isSubUser) throw new Error('Only the shop owner can close a wage cycle.');
  await runGuarded(`close_cycle_${params.employeeId}`, async () => {
    const now = Date.now();
    const formatted = fmtSlashDateTime(now);
    const batch = writeBatch(db);

    params.workRecords
      .filter((w) => !w.isDeleted && w.employeeId === params.employeeId && !w.isClosed)
      .forEach((w) => {
        const nextNotes = w.notes?.trim()
          ? `${w.notes.trim()} [Closed Period on ${formatted}]`
          : `Closed on ${formatted}`;
        batch.set(
          doc(db, 'users', params.ownerId, 'employee_work_records', w.id),
          { isClosed: true, notes: nextNotes, updatedAt: now, isSynced: true },
          { merge: true }
        );
      });

    params.paymentRecords
      .filter((p) => !p.isDeleted && p.employeeId === params.employeeId && !p.isClosed)
      .forEach((p) => {
        const nextNotes = p.notes?.trim()
          ? `${p.notes.trim()} [Closed Period on ${formatted}]`
          : `Closed on ${formatted}`;
        batch.set(
          doc(db, 'users', params.ownerId, 'employee_payment_records', p.id),
          { isClosed: true, notes: nextNotes, updatedAt: now, isSynced: true },
          { merge: true }
        );
      });

    batch.set(
      doc(db, 'users', params.ownerId, 'employees', params.employeeId),
      { isCycleOpen: false, updatedAt: now, isSynced: true },
      { merge: true }
    );

    await batch.commit();
  });
}

export async function openEmployeePeriod(
  ownerId: string,
  isSubUser: boolean,
  employeeId: string
): Promise<void> {
  if (isSubUser) throw new Error('Only the shop owner can reopen a wage cycle.');
  await runGuarded(`open_cycle_${employeeId}`, async () => {
    await setDoc(
      doc(db, 'users', ownerId, 'employees', employeeId),
      { isCycleOpen: true, updatedAt: Date.now(), isSynced: true },
      { merge: true }
    );
  });
}

export interface StaffLedgerRow {
  id: string;
  kind: 'WORK' | 'PAYMENT' | 'ADVANCE';
  title: string;
  subtitle: string;
  amount: number;
  date: number;
  isClosed: boolean;
  runningBalance: number;
  rawWork?: EmployeeWorkRecord;
  rawPayment?: EmployeePaymentRecord;
}

/**
 * Computes running balance oldest→newest (date asc, then id asc) across ALL non-deleted records,
 * and returns newest-first for display.
 */
export function buildStaffLedgerRows(
  workRecords: EmployeeWorkRecord[],
  paymentRecords: EmployeePaymentRecord[]
): StaffLedgerRow[] {
  const combined: Omit<StaffLedgerRow, 'runningBalance'>[] = [];

  workRecords.filter((w) => !w.isDeleted).forEach((w) => {
    combined.push({
      id: w.id,
      kind: 'WORK',
      title: `${w.suitType || 'Suit'} ×${w.piecesCount}`,
      subtitle: stripClosedTag(w.notes),
      amount: w.totalAmount,
      date: w.date,
      isClosed: Boolean(w.isClosed),
      rawWork: w,
    });
  });

  paymentRecords.filter((p) => !p.isDeleted).forEach((p) => {
    combined.push({
      id: p.id,
      kind: p.paymentType === 'ADVANCE' ? 'ADVANCE' : 'PAYMENT',
      title: p.paymentType === 'ADVANCE' ? 'Advance Paid' : 'Wage Payment',
      subtitle: stripClosedTag(p.notes),
      amount: p.amount,
      date: p.date,
      isClosed: Boolean(p.isClosed),
      rawPayment: p,
    });
  });

  combined.sort((a, b) => (a.date !== b.date ? a.date - b.date : a.id.localeCompare(b.id)));

  let running = 0;
  const withBal: StaffLedgerRow[] = combined.map((row) => {
    if (row.kind === 'WORK') running += row.amount;
    else running -= row.amount;
    return { ...row, runningBalance: running };
  });

  return withBal.reverse();
}
