import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { Customer, CustomerMeasurement, MeasurementValue, SharedCustomerBundle } from '../types/models';
import { CompactButton, ModalSheet } from './CompactUI';

interface SelectMeasurementsModalProps {
  open: boolean;
  onClose: () => void;
  partnerName: string;
  customers: Customer[];
  customerMeasurements: CustomerMeasurement[];
  measurementValues: MeasurementValue[];
  onSend: (bundles: SharedCustomerBundle[]) => Promise<void>;
}

export const SelectMeasurementsModal: React.FC<SelectMeasurementsModalProps> = ({
  open,
  onClose,
  partnerName,
  customers,
  customerMeasurements,
  measurementValues,
  onSend,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => {
      const hay = `${c.name} ${c.phone} ${c.address}`.toLowerCase();
      return hay.includes(q);
    });
  }, [customers, query]);

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSend = async () => {
    if (selectedIds.size === 0 || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const bundles: SharedCustomerBundle[] = Array.from(selectedIds)
        .map((cid) => {
          const customer = customers.find((c) => c.id === cid);
          if (!customer) return null;
          const measurements = customerMeasurements.filter((m) => !m.isDeleted && m.customerId === cid);
          const mIds = new Set(measurements.map((m) => m.id));
          const values = measurementValues.filter((v) => !v.isDeleted && mIds.has(v.measurementId));
          return { customer, measurements, values };
        })
        .filter((x): x is SharedCustomerBundle => Boolean(x));

      await onSend(bundles);
      setSelectedIds(new Set());
      setQuery('');
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={() => !isSubmitting && onClose()}
      title="Select Customer Measurements"
      maxWidth="max-w-sm"
      zIndexClass="z-[150]"
      footer={
        <>
          <CompactButton variant="ghost" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </CompactButton>
          <CompactButton
            variant="gold"
            disabled={selectedIds.size === 0 || isSubmitting}
            onClick={() => void handleSend()}
          >
            {isSubmitting ? 'Saving...' : `Send (${selectedIds.size}) Sizing Cards`}
          </CompactButton>
        </>
      }
    >
      <p className="text-xs text-[var(--tsm-on-surface-variant)] leading-relaxed mb-3">
        Choose one or more customer sizing profiles to compile and share directly into{' '}
        <span className="font-semibold text-[var(--tsm-on-surface)]">{partnerName}</span>&apos;s app database.
      </p>

      <div className="relative mb-3">
        <Search className="w-4 h-4 text-[var(--tsm-on-surface-variant)] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, phone or address"
          className="w-full h-10 pl-9 pr-3 rounded-xl border border-[var(--tsm-outline)] bg-[var(--tsm-surface)] text-xs text-[var(--tsm-on-surface)] focus:outline-none focus:border-[var(--tsm-primary)]"
        />
      </div>

      <div className="divide-y divide-[var(--tsm-outline-variant)] max-h-64 overflow-y-auto -mx-1 px-1">
        {filtered.length === 0 ? (
          <p className="text-xs text-center text-[var(--tsm-on-surface-variant)] py-6">
            No matching customers found.
          </p>
        ) : (
          filtered.map((c) => {
            const checked = selectedIds.has(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => toggle(c.id)}
                className="w-full flex items-center justify-between gap-3 py-2.5 px-1 text-left hover:bg-[var(--tsm-surface-variant)]/50 rounded-lg transition cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[var(--tsm-on-surface)] truncate" dir="auto">
                    {c.name}
                  </div>
                  <div className="text-[11px] text-[var(--tsm-on-surface-variant)] truncate mt-0.5">
                    Ph: {c.phone || 'N/A'} | Address: {c.address || 'N/A'}
                  </div>
                </div>
                <span
                  className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition ${
                    checked
                      ? 'bg-[var(--tsm-primary)] border-[var(--tsm-primary)] text-white'
                      : 'border-[var(--tsm-outline)] bg-transparent'
                  }`}
                >
                  {checked && (
                    <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </span>
              </button>
            );
          })
        )}
      </div>
    </ModalSheet>
  );
};
