import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Shield,
  Plus,
  Minus,
  Pencil,
  Trash2,
  Receipt,
  Lock,
  Unlock,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  fmtShortDate,
  formatCompactAmount,
  getPeriodBounds,
  type PeriodFilter,
} from '../firebase/format';
import {
  buildStaffLedgerRows,
  closeEmployeePeriod,
  openEmployeePeriod,
  parseRateItems,
  saveEmployee,
  saveEmployeePaymentRecord,
  saveWorkRecord,
  softDeleteEmployee,
  softDeleteEmployeePaymentRecord,
  softDeleteWorkRecord,
  updateEmployeePermission,
} from '../services/staffService';
import type {
  AccessPermission,
  Employee,
  EmployeePaymentRecord,
  EmployeeWorkRecord,
} from '../types/models';
import { permissionLabel } from '../types/models';
import {
  CompactButton,
  CompactInput,
  ConfirmDialog,
  EmptyState,
  FilterPill24,
  ModalSheet,
} from '../components/CompactUI';
import { ReceiptModal, type ReceiptPayload } from '../components/ReceiptModal';

export const StaffPage: React.FC<{ helperMode?: boolean }> = ({ helperMode = false }) => {
  const {
    user,
    activeOwnerId,
    isSubUser,
    wagePermission,
    ownerShopName,
    employees,
    employeeWork,
    employeePayments,
    showToast,
  } = useApp();

  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [period, setPeriod] = useState<PeriodFilter>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'WORK' | 'PAYMENT' | 'ADVANCE'>('ALL');
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');

  // Add/Edit Staff Modal
  const [empModal, setEmpModal] = useState<{ open: boolean; editing: Employee | null }>({ open: false, editing: null });
  const [eName, setEName] = useState('');
  const [eContact, setEContact] = useState('');
  const [eRole, setERole] = useState('Helper');
  const [eDefaultRate, setEDefaultRate] = useState('400');
  const [ePerm, setEPerm] = useState<AccessPermission>('ADD_ONLY');
  const [eBusy, setEBusy] = useState(false);

  // Log Work Modal
  const [workModal, setWorkModal] = useState<{ open: boolean; editing: EmployeeWorkRecord | null }>({ open: false, editing: null });
  const [wSizeName, setWSizeName] = useState('Large Size');
  const [wPieces, setWPieces] = useState(1);
  const [wRate, setWRate] = useState('400');
  const [wNotes, setWNotes] = useState('');
  const [wBusy, setWBusy] = useState(false);

  // Pay / Advance Modal
  const [payModal, setPayModal] = useState<{ open: boolean; editing: EmployeePaymentRecord | null }>({ open: false, editing: null });
  const [pType, setPType] = useState<'PAYMENT' | 'ADVANCE'>('PAYMENT');
  const [pAmount, setPAmount] = useState('');
  const [pNotes, setPNotes] = useState('');
  const [pBusy, setPBusy] = useState(false);

  const [delEmp, setDelEmp] = useState<Employee | null>(null);
  const [cycleBusy, setCycleBusy] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptPayload | null>(null);

  // In helper mode, find matching employee by email
  const matchedHelperEmp = useMemo(() => {
    if (!helperMode || !user?.email) return null;
    const mail = user.email.trim().toLowerCase();
    return employees.find((e) => (e.phoneOrEmail || '').trim().toLowerCase() === mail) || null;
  }, [helperMode, user?.email, employees]);

  const activeEmp = helperMode
    ? matchedHelperEmp
    : employees.find((e) => e.id === selectedEmpId) || null;

  const getEmpTotals = (empId: string) => {
    const wks = employeeWork.filter((w) => !w.isDeleted && w.employeeId === empId);
    const pays = employeePayments.filter((p) => !p.isDeleted && p.employeeId === empId);
    const totalEarned = wks.reduce((s, w) => s + w.totalAmount, 0);
    const totalPaid = pays.filter((p) => p.paymentType === 'PAYMENT').reduce((s, p) => s + p.amount, 0);
    const totalAdvance = pays.filter((p) => p.paymentType === 'ADVANCE').reduce((s, p) => s + p.amount, 0);
    const netBalance = totalEarned - (totalPaid + totalAdvance);
    return { totalEarned, totalPaid, totalAdvance, netBalance, wks, pays };
  };

  const openLogWork = (emp: Employee, editing: EmployeeWorkRecord | null = null) => {
    const rates = parseRateItems(emp.rateItemsJson, emp.defaultPieceRate);
    if (editing) {
      setWSizeName(editing.suitType);
      setWPieces(editing.piecesCount);
      setWRate(String(editing.ratePaid));
      setWNotes(editing.notes || '');
    } else {
      setWSizeName(rates[0]?.name || 'Large Size');
      setWPieces(1);
      setWRate(String(rates[0]?.rate || emp.defaultPieceRate || 400));
      setWNotes('');
    }
    setWorkModal({ open: true, editing });
  };

  const handleSaveWork = async () => {
    if (!activeEmp || wBusy) return;
    setWBusy(true);
    try {
      await saveWorkRecord({
        ownerId: activeOwnerId,
        isSubUser,
        userEmail: user?.email,
        wagePermission,
        employee: activeEmp,
        id: workModal.editing?.id,
        suitType: wSizeName,
        piecesCount: wPieces,
        ratePaid: Number(wRate) || 0,
        date: workModal.editing?.date,
        notes: wNotes,
      });
      showToast(workModal.editing ? 'Work updated' : 'Work logged');
      setWorkModal({ open: false, editing: null });
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to log work');
    } finally {
      setWBusy(false);
    }
  };

  const handleSavePayment = async () => {
    if (!activeEmp || pBusy) return;
    const amt = Number(pAmount) || 0;
    if (amt <= 0) return showToast('Enter a valid amount');
    setPBusy(true);
    try {
      await saveEmployeePaymentRecord({
        ownerId: activeOwnerId,
        isSubUser,
        id: payModal.editing?.id,
        employeeId: activeEmp.id,
        paymentType: pType,
        amount: amt,
        date: payModal.editing?.date,
        notes: pNotes,
      });
      showToast(payModal.editing ? 'Record updated' : pType === 'ADVANCE' ? 'Advance recorded' : 'Payment recorded');
      setPayModal({ open: false, editing: null });
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to save payment');
    } finally {
      setPBusy(false);
    }
  };

  // ==================== DETAIL VIEW (Owner Staff Detail or Helper Wage Log) ====================
  if (activeEmp || helperMode) {
    if (!activeEmp) {
      return (
        <EmptyState
          icon={<Wallet className="w-5 h-5" />}
          title="No Matching Wage Profile"
          subtitle={`Ask the shop owner to add an employee record using your Google email (${user?.email || ''}) to log wages.`}
        />
      );
    }

    const { totalEarned, totalPaid, totalAdvance, netBalance, wks, pays } = getEmpTotals(activeEmp.id);
    const allRows = buildStaffLedgerRows(wks, pays);
    const bounds = getPeriodBounds(
      period,
      rangeStart ? new Date(rangeStart).getTime() : null,
      rangeEnd ? new Date(rangeEnd).getTime() : null
    );
    const filteredRows = allRows.filter((r) => {
      if (typeFilter !== 'ALL' && r.kind !== typeFilter) return false;
      if (bounds.start !== null && r.date < bounds.start) return false;
      if (bounds.end !== null && r.date > bounds.end) return false;
      return true;
    });

    const rates = parseRateItems(activeEmp.rateItemsJson, activeEmp.defaultPieceRate);
    const helperBannerText =
      wagePermission === 'NONE'
        ? 'Wage Logging Blocked by Owner'
        : wagePermission === 'ADD_ONLY'
        ? 'Wage Access: Add New Wages Only'
        : 'Wage Access: Add & Edit Allowed';
    const canAddWork = !helperMode || wagePermission !== 'NONE';
    const canEditWork = !helperMode || wagePermission === 'ADD_AND_EDIT';

    return (
      <div className="space-y-2.5 animate-tsm-in">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {!helperMode && (
              <button
                type="button"
                onClick={() => setSelectedEmpId(null)}
                className="w-8 h-8 rounded-full bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] flex items-center justify-center cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <h2 className="tsm-font-display text-base font-bold truncate">
                {helperMode ? 'My Wage Log' : activeEmp.name}
              </h2>
              <div className="text-[10px] text-[var(--tsm-on-surface-variant)] truncate">
                {activeEmp.role} • {activeEmp.isCycleOpen ? 'Open Cycle' : 'Cycle Closed'}
              </div>
            </div>
          </div>
          <CompactButton
            variant="outlined"
            size="xs"
            onClick={() =>
              setReceipt({
                kind: 'STAFF_STATEMENT',
                shopName: ownerShopName,
                employee: activeEmp,
                periodLabel: bounds.label,
                totalEarned,
                totalPaid,
                totalAdvance,
                netBalance,
                rows: filteredRows,
              })
            }
          >
            <Receipt className="w-3 h-3" />
            <span>Receipt</span>
          </CompactButton>
        </div>

        {helperMode && (
          <div
            className={`rounded-xl px-3 py-2 text-[11px] font-bold border ${
              wagePermission === 'NONE'
                ? 'bg-[var(--tsm-error-container)] text-[var(--tsm-error)] border-[var(--tsm-error)]/30'
                : 'bg-[var(--tsm-primary-container)]/60 text-[var(--tsm-primary)] border-[var(--tsm-primary)]/30'
            }`}
          >
            {helperBannerText}
          </div>
        )}

        {/* 3-Col Summary Strip */}
        <div className="grid grid-cols-3 gap-1.5 md:gap-3.5 text-center md:text-left">
          <div className="rounded-xl md:rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] py-2 px-1 md:p-4">
            <div className="text-[9px] md:text-[10px] font-bold uppercase text-[var(--tsm-on-surface-variant)]">Earned</div>
            <div className="tsm-font-display text-sm md:text-2xl font-bold tabular-nums md:mt-1">{formatCompactAmount(totalEarned)}</div>
          </div>
          <div className="rounded-xl md:rounded-2xl bg-[var(--tsm-tertiary-container)]/70 border border-[var(--tsm-tertiary)]/25 py-2 px-1 md:p-4">
            <div className="text-[9px] md:text-[10px] font-bold uppercase text-[var(--tsm-tertiary)]">Paid &amp; Adv</div>
            <div className="tsm-font-display text-sm md:text-2xl font-bold text-[var(--tsm-tertiary)] tabular-nums md:mt-1">
              {formatCompactAmount(totalPaid + totalAdvance)}
            </div>
          </div>
          <div
            className={`rounded-xl md:rounded-2xl border py-2 px-1 md:p-4 ${
              netBalance >= 0
                ? 'bg-[var(--tsm-primary-container)]/70 border-[var(--tsm-primary)]/30 text-[var(--tsm-primary)]'
                : 'bg-[var(--tsm-error-container)] border-[var(--tsm-error)]/30 text-[var(--tsm-error)]'
            }`}
          >
            <div className="text-[9px] md:text-[10px] font-bold uppercase">
              {helperMode
                ? netBalance >= 0
                  ? 'Wage Cash Balance'
                  : 'Outstanding Advance'
                : netBalance >= 0
                ? 'Wage Due'
                : 'Balance'}
            </div>
            <div className="tsm-font-display text-sm md:text-2xl font-bold tabular-nums md:mt-1">
              {formatCompactAmount(Math.abs(netBalance))}
            </div>
          </div>
        </div>

        {/* Owner Permission Switch & Action Row */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
          {!helperMode && !isSubUser && (
            <div className="grid grid-cols-3 gap-1 bg-[var(--tsm-surface-variant)] p-1 rounded-xl md:min-w-[300px]">
              {(['NONE', 'ADD_ONLY', 'ADD_AND_EDIT'] as AccessPermission[]).map((perm) => (
                <button
                  key={perm}
                  type="button"
                  onClick={() =>
                    void updateEmployeePermission(activeOwnerId, activeEmp.id, perm).then(() =>
                      showToast(`Permission set to ${permissionLabel(perm)}`)
                    )
                  }
                  className={`h-7 rounded-lg text-[10px] font-bold transition cursor-pointer px-2 whitespace-nowrap ${
                    activeEmp.wagePermission === perm
                      ? 'bg-[var(--tsm-surface)] text-[var(--tsm-primary)] shadow-sm'
                      : 'text-[var(--tsm-on-surface-variant)]'
                  }`}
                >
                  {permissionLabel(perm)}
                </button>
              ))}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-2 md:justify-end flex-1">
            {canAddWork && (
              <CompactButton variant="gold" size="md" className="flex-1 md:flex-none" onClick={() => openLogWork(activeEmp)}>
                <Plus className="w-3.5 h-3.5" />
                <span>Log Work</span>
              </CompactButton>
            )}
            {!helperMode && !isSubUser && (
              <>
                <CompactButton
                  variant="emerald"
                  size="md"
                  className="flex-1 md:flex-none"
                  onClick={() => {
                    setPType('PAYMENT');
                    setPAmount('');
                    setPNotes('');
                    setPayModal({ open: true, editing: null });
                  }}
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Pay / Advance</span>
                </CompactButton>
                <CompactButton
                  variant="outlined"
                  size="md"
                  disabled={cycleBusy}
                  onClick={async () => {
                    setCycleBusy(true);
                    try {
                      if (activeEmp.isCycleOpen) {
                        await closeEmployeePeriod({
                          ownerId: activeOwnerId,
                          isSubUser,
                          employeeId: activeEmp.id,
                          workRecords: wks,
                          paymentRecords: pays,
                        });
                        showToast('Cycle closed');
                      } else {
                        await openEmployeePeriod(activeOwnerId, isSubUser, activeEmp.id);
                        showToast('Cycle reopened');
                      }
                    } finally {
                      setCycleBusy(false);
                    }
                  }}
                >
                  {activeEmp.isCycleOpen ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  <span>{activeEmp.isCycleOpen ? 'Close' : 'Reopen'}</span>
                </CompactButton>
              </>
            )}
          </div>
        </div>

        {/* Period & Entry Type Pills */}
        <div className="space-y-1.5 md:flex md:items-center md:justify-between md:space-y-0 md:gap-2">
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {([
              ['ALL', 'All'],
              ['DAILY', 'Daily'],
              ['WEEKLY', 'Weekly'],
              ['MONTHLY', 'Monthly'],
              ['RANGE', 'Range'],
            ] as Array<[PeriodFilter, string]>).map(([k, lbl]) => (
              <FilterPill24 key={k} active={period === k} label={lbl} onClick={() => setPeriod(k)} />
            ))}
          </div>
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {([
              ['ALL', 'All'],
              ['WORK', 'Work'],
              ['PAYMENT', 'Paid'],
              ['ADVANCE', 'Advance'],
            ] as const).map(([k, lbl]) => (
              <FilterPill24 key={k} active={typeFilter === k} label={lbl} tone="emerald" onClick={() => setTypeFilter(k)} />
            ))}
          </div>
        </div>
        {period === 'RANGE' && (
          <div className="grid grid-cols-2 md:max-w-sm gap-1.5">
            <input
              type="date"
              value={rangeStart}
              onChange={(e) => setRangeStart(e.target.value)}
              className="h-8 px-2 rounded-lg border border-[var(--tsm-outline)] bg-[var(--tsm-surface)] text-xs"
            />
            <input
              type="date"
              value={rangeEnd}
              onChange={(e) => setRangeEnd(e.target.value)}
              className="h-8 px-2 rounded-lg border border-[var(--tsm-outline)] bg-[var(--tsm-surface)] text-xs"
            />
          </div>
        )}

        {filteredRows.length === 0 ? (
          <EmptyState
            icon={<Receipt className="w-5 h-5" />}
            title="No Records Yet"
            subtitle="Log completed pieces or record payments to build this staff ledger."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5 md:gap-2.5">
            {filteredRows.map((row) => (
              <div
                key={`${row.kind}_${row.id}`}
                className="rounded-xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold truncate">{row.title}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                        row.kind === 'WORK'
                          ? 'bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)]'
                          : row.kind === 'ADVANCE'
                          ? 'bg-[var(--tsm-amber-tint)] text-[var(--tsm-pending-amber)]'
                          : 'bg-[var(--tsm-tertiary-container)] text-[var(--tsm-tertiary)]'
                      }`}
                    >
                      {row.kind}
                    </span>
                    {row.isClosed && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[var(--tsm-surface-variant)] text-[var(--tsm-on-surface-variant)]">
                        Closed
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-[var(--tsm-on-surface-variant)] truncate">
                    {fmtShortDate(row.date)}
                    {row.subtitle ? ` • ${row.subtitle}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="text-right">
                    <div
                      className={`text-xs font-bold ${
                        row.kind === 'WORK' ? 'text-[var(--tsm-on-surface)]' : 'text-[var(--tsm-tertiary)]'
                      }`}
                    >
                      {row.kind === 'WORK' ? '+' : '-'}
                      {formatCompactAmount(row.amount)}
                    </div>
                    <div className="text-[9px] text-[var(--tsm-on-surface-variant)]">
                      Bal: {formatCompactAmount(row.runningBalance)}
                    </div>
                  </div>
                  {row.kind === 'WORK' && row.rawWork && canEditWork && (
                    <button
                      type="button"
                      onClick={() => openLogWork(activeEmp, row.rawWork || null)}
                      className="w-6 h-6 rounded-md bg-[var(--tsm-surface-variant)] flex items-center justify-center cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                  {row.kind !== 'WORK' && row.rawPayment && !helperMode && !isSubUser && (
                    <button
                      type="button"
                      onClick={() => {
                        setPType(row.rawPayment!.paymentType);
                        setPAmount(String(row.rawPayment!.amount));
                        setPNotes(row.rawPayment!.notes || '');
                        setPayModal({ open: true, editing: row.rawPayment! });
                      }}
                      className="w-6 h-6 rounded-md bg-[var(--tsm-surface-variant)] flex items-center justify-center cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Log Work Modal */}
        <ModalSheet
          open={workModal.open}
          onClose={() => !wBusy && setWorkModal({ open: false, editing: null })}
          title={workModal.editing ? 'Edit Work Log' : 'Log Work'}
          subtitle={activeEmp.name}
          maxWidth="max-w-sm"
          headerRight={
            workModal.editing && !isSubUser ? (
              <button
                type="button"
                onClick={async () => {
                  await softDeleteWorkRecord(activeOwnerId, isSubUser, workModal.editing!.id);
                  showToast('Work record deleted');
                  setWorkModal({ open: false, editing: null });
                }}
                className="w-7 h-7 rounded-full text-[var(--tsm-error)] hover:bg-[var(--tsm-error-container)] flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            ) : null
          }
          footer={
            <>
              <CompactButton variant="outlined" onClick={() => setWorkModal({ open: false, editing: null })} disabled={wBusy}>
                Cancel
              </CompactButton>
              <CompactButton variant="gold" disabled={wBusy} onClick={() => void handleSaveWork()}>
                {wBusy ? 'Saving...' : 'Save Work'}
              </CompactButton>
            </>
          }
        >
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {rates.map((r) => (
                <button
                  key={r.name}
                  type="button"
                  onClick={() => {
                    setWSizeName(r.name);
                    setWRate(String(r.rate));
                  }}
                  className={`h-7 px-2.5 rounded-full text-[11px] font-semibold border cursor-pointer ${
                    wSizeName === r.name
                      ? 'bg-[var(--tsm-primary)] text-white border-[var(--tsm-primary)]'
                      : 'bg-[var(--tsm-bg)] border-[var(--tsm-outline)]'
                  }`}
                >
                  {r.name} ({r.rate})
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setWSizeName('Custom (Ad-Hoc)');
                  setWRate('0');
                }}
                className={`h-7 px-2.5 rounded-full text-[11px] font-semibold border cursor-pointer ${
                  wSizeName === 'Custom (Ad-Hoc)'
                    ? 'bg-[var(--tsm-primary)] text-white border-[var(--tsm-primary)]'
                    : 'bg-[var(--tsm-bg)] border-[var(--tsm-outline)]'
                }`}
              >
                Custom
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold">Pieces</span>
              <div className="inline-flex items-center rounded-lg border border-[var(--tsm-outline)] bg-[var(--tsm-surface)]">
                <button
                  type="button"
                  onClick={() => setWPieces((p) => Math.max(1, p - 1))}
                  className="w-8 h-8 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-10 text-center text-xs font-bold">{wPieces}</span>
                <button
                  type="button"
                  onClick={() => setWPieces((p) => p + 1)}
                  className="w-8 h-8 flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <CompactInput label="Rate per piece" type="number" value={wRate} onChange={(e) => setWRate(e.target.value)} />
            <div className="rounded-lg bg-[var(--tsm-primary-container)]/60 px-3 py-2 flex items-center justify-between text-xs font-bold text-[var(--tsm-primary)]">
              <span>Total Wage Added</span>
              <span>{formatCompactAmount(wPieces * (Number(wRate) || 0))}</span>
            </div>
            <CompactInput label="Note (optional)" value={wNotes} onChange={(e) => setWNotes(e.target.value)} />
          </div>
        </ModalSheet>

        {/* Pay / Advance Modal */}
        <ModalSheet
          open={payModal.open}
          onClose={() => !pBusy && setPayModal({ open: false, editing: null })}
          title={payModal.editing ? 'Edit Payment / Advance' : 'Pay / Advance'}
          subtitle={activeEmp.name}
          maxWidth="max-w-sm"
          headerRight={
            payModal.editing ? (
              <button
                type="button"
                onClick={async () => {
                  await softDeleteEmployeePaymentRecord(activeOwnerId, isSubUser, payModal.editing!.id);
                  showToast('Record deleted');
                  setPayModal({ open: false, editing: null });
                }}
                className="w-7 h-7 rounded-full text-[var(--tsm-error)] hover:bg-[var(--tsm-error-container)] flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            ) : null
          }
          footer={
            <>
              <CompactButton variant="outlined" onClick={() => setPayModal({ open: false, editing: null })} disabled={pBusy}>
                Cancel
              </CompactButton>
              <CompactButton variant="emerald" disabled={pBusy} onClick={() => void handleSavePayment()}>
                {pBusy ? 'Saving...' : 'Save Record'}
              </CompactButton>
            </>
          }
        >
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1.5">
              {(['PAYMENT', 'ADVANCE'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setPType(t)}
                  className={`h-8 rounded-lg text-xs font-bold cursor-pointer ${
                    pType === t
                      ? t === 'PAYMENT'
                        ? 'tsm-grad-emerald'
                        : 'tsm-grad-amber'
                      : 'bg-[var(--tsm-surface-variant)] text-[var(--tsm-on-surface-variant)]'
                  }`}
                >
                  {t === 'PAYMENT' ? 'Wage Payment' : 'Advance'}
                </button>
              ))}
            </div>
            <CompactInput label="Amount" type="number" value={pAmount} onChange={(e) => setPAmount(e.target.value)} />
            <CompactInput label="Note (optional)" value={pNotes} onChange={(e) => setPNotes(e.target.value)} />
          </div>
        </ModalSheet>

        <ReceiptModal open={Boolean(receipt)} onClose={() => setReceipt(null)} payload={receipt} onToast={showToast} />
      </div>
    );
  }

  // ==================== STAFF STATION LIST (Owner) ====================
  const activeEmployeeIds = new Set(employees.filter((e) => !e.isDeleted).map((e) => e.id));
  const allEarned = employeeWork
    .filter((w) => !w.isDeleted && activeEmployeeIds.has(w.employeeId))
    .reduce((s, w) => s + w.totalAmount, 0);
  const allPaid = employeePayments
    .filter((p) => !p.isDeleted && activeEmployeeIds.has(p.employeeId))
    .reduce((s, p) => s + p.amount, 0);
  const allDue = allEarned - allPaid;

  return (
    <div className="space-y-3 md:space-y-4 animate-tsm-in">
      <div className="rounded-xl md:rounded-2xl bg-[var(--tsm-primary-container)]/50 border border-[var(--tsm-primary)]/30 px-3 md:px-4 py-2 md:py-3 flex items-center justify-between gap-2">
        <div className="text-[11px] md:text-xs font-semibold text-[var(--tsm-on-surface)]">
          Add Helpers from Chat (Trusted Contacts)
        </div>
        <CompactButton
          variant="gold"
          size="sm"
          onClick={() => {
            setEName('');
            setEContact('');
            setERole('Helper');
            setEDefaultRate('400');
            setEPerm('ADD_ONLY');
            setEmpModal({ open: true, editing: null });
          }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Staff</span>
        </CompactButton>
      </div>

      {/* Tablet / Desktop Summary KPI Strip */}
      <div className="hidden md:grid grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-4">
          <div className="text-[10px] font-bold uppercase text-[var(--tsm-on-surface-variant)]">Staff Members</div>
          <div className="tsm-font-display text-2xl font-bold mt-1 tabular-nums">{employees.length}</div>
        </div>
        <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-4">
          <div className="text-[10px] font-bold uppercase text-[var(--tsm-on-surface-variant)]">Total Earned</div>
          <div className="tsm-font-display text-2xl font-bold mt-1 tabular-nums">{formatCompactAmount(allEarned)}</div>
        </div>
        <div className="rounded-2xl bg-[var(--tsm-tertiary-container)]/60 border border-[var(--tsm-tertiary)]/25 p-4">
          <div className="text-[10px] font-bold uppercase text-[var(--tsm-tertiary)]">Paid &amp; Advances</div>
          <div className="tsm-font-display text-2xl font-bold mt-1 tabular-nums text-[var(--tsm-tertiary)]">{formatCompactAmount(allPaid)}</div>
        </div>
        <div className={`rounded-2xl border p-4 ${allDue >= 0 ? 'bg-[var(--tsm-primary-container)]/60 border-[var(--tsm-primary)]/30 text-[var(--tsm-primary)]' : 'bg-[var(--tsm-error-container)] border-[var(--tsm-error)]/30 text-[var(--tsm-error)]'}`}>
          <div className="text-[10px] font-bold uppercase">{allDue >= 0 ? 'Net Wage Due' : 'Net Advance'}</div>
          <div className="tsm-font-display text-2xl font-bold mt-1 tabular-nums">{formatCompactAmount(Math.abs(allDue))}</div>
        </div>
      </div>

      {employees.length === 0 ? (
        <EmptyState
          icon={<Shield className="w-5 h-5" />}
          title="No Staff Members Yet"
          subtitle="Add tailors or helpers to track piecework wages, advances, and closed cycles."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 md:gap-3">
          {employees.map((emp) => {
            const { netBalance } = getEmpTotals(emp.id);
            return (
              <div
                key={emp.id}
                onClick={() => setSelectedEmpId(emp.id)}
                className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-3 md:p-4 flex items-center justify-between gap-2 cursor-pointer hover:border-[var(--tsm-primary)]/50 transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)] flex items-center justify-center shrink-0">
                    <Shield className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs md:text-sm font-bold truncate">{emp.name}</span>
                      <span className="px-1.5 py-0.5 rounded-full bg-[var(--tsm-surface-variant)] text-[9px] font-bold shrink-0">
                        {emp.role}
                      </span>
                    </div>
                    <div className="text-[10px] md:text-[11px] text-[var(--tsm-on-surface-variant)] truncate">
                      {emp.phoneOrEmail || 'No email'} • {permissionLabel(emp.wagePermission)}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                      netBalance === 0
                        ? 'bg-[var(--tsm-tertiary-container)] text-[var(--tsm-tertiary)]'
                        : netBalance > 0
                        ? 'bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)]'
                        : 'bg-[var(--tsm-error-container)] text-[var(--tsm-error)]'
                    }`}
                  >
                    {netBalance === 0 ? 'Settled' : formatCompactAmount(netBalance)}
                  </span>
                  <div className="text-[9px] text-[var(--tsm-on-surface-variant)] mt-0.5">
                    Open wages ›
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Staff Modal */}
      <ModalSheet
        open={empModal.open}
        onClose={() => !eBusy && setEmpModal({ open: false, editing: null })}
        title={empModal.editing ? 'Edit Staff Member' : 'Add Staff Member'}
        maxWidth="max-w-sm"
        footer={
          <>
            <CompactButton variant="outlined" onClick={() => setEmpModal({ open: false, editing: null })} disabled={eBusy}>
              Cancel
            </CompactButton>
            <CompactButton
              variant="gold"
              disabled={!eName.trim() || eBusy}
              onClick={async () => {
                setEBusy(true);
                try {
                  const base = Math.max(0, Number(eDefaultRate) || 400);
                  await saveEmployee(activeOwnerId, {
                    id: empModal.editing?.id,
                    name: eName,
                    phoneOrEmail: eContact,
                    role: eRole,
                    defaultPieceRate: base,
                    notes: empModal.editing?.notes || '',
                    rateItems: [
                      { name: 'Large Size', rate: base },
                      { name: 'Medium Size', rate: Math.max(0, base - 100) },
                      { name: 'Small Size', rate: Math.max(0, base - 200) },
                    ],
                    wagePermission: ePerm,
                    isCycleOpen: empModal.editing?.isCycleOpen ?? true,
                  });
                  showToast(empModal.editing ? 'Staff updated' : 'Staff added');
                  setEmpModal({ open: false, editing: null });
                } finally {
                  setEBusy(false);
                }
              }}
            >
              {eBusy ? 'Saving...' : 'Save Staff'}
            </CompactButton>
          </>
        }
      >
        <div className="space-y-3">
          <CompactInput label="Name" value={eName} onChange={(e) => setEName(e.target.value)} />
          <CompactInput label="Email or Phone (use Google email for Helper sync)" value={eContact} onChange={(e) => setEContact(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <CompactInput label="Role" value={eRole} onChange={(e) => setERole(e.target.value)} />
            <CompactInput label="Default Rate" type="number" value={eDefaultRate} onChange={(e) => setEDefaultRate(e.target.value)} />
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(['NONE', 'ADD_ONLY', 'ADD_AND_EDIT'] as AccessPermission[]).map((perm) => (
              <button
                key={perm}
                type="button"
                onClick={() => setEPerm(perm)}
                className={`h-7 rounded-lg text-[10px] font-bold border cursor-pointer ${
                  ePerm === perm
                    ? 'bg-[var(--tsm-primary)] text-white border-[var(--tsm-primary)]'
                    : 'border-[var(--tsm-outline-variant)]'
                }`}
              >
                {permissionLabel(perm)}
              </button>
            ))}
          </div>
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(delEmp)}
        title="Delete Staff Member"
        message={`Remove "${delEmp?.name}"?`}
        busy={false}
        onCancel={() => setDelEmp(null)}
        onConfirm={async () => {
          if (!delEmp) return;
          await softDeleteEmployee(activeOwnerId, delEmp.id);
          showToast('Staff removed');
          setDelEmp(null);
        }}
      />
    </div>
  );
};
