import { doc, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import { newId } from '../firebase/format';
import { runGuarded } from '../firebase/guards';
import type {
  Customer,
  CustomerMeasurement,
  MeasurementField,
  MeasurementFieldType,
  MeasurementValue,
  SizingTemplate,
} from '../types/models';

export async function saveCustomer(
  ownerId: string,
  data: { id?: string; name: string; phone: string; address: string },
  options?: { isSubUser?: boolean }
): Promise<string | null> {
  if (options?.isSubUser && data.id) {
    throw new Error('Helpers cannot edit existing customer records.');
  }
  const opKey = `save_customer_${data.id || 'new'}_${data.name.trim()}`;
  return runGuarded(opKey, async () => {
    const id = data.id || newId();
    const now = Date.now();
    const payload: Customer = {
      id,
      userId: ownerId,
      name: data.name.trim(),
      phone: data.phone.trim(),
      address: data.address.trim(),
      updatedAt: now,
      isSynced: true,
      isDeleted: false,
    };
    await setDoc(doc(db, 'users', ownerId, 'customers', id), payload, { merge: true });
    return id;
  });
}

export async function softDeleteCustomer(
  ownerId: string,
  customerId: string,
  options?: { isSubUser?: boolean }
): Promise<void> {
  if (options?.isSubUser) {
    throw new Error('Helpers cannot delete customer records.');
  }
  await runGuarded(`del_customer_${customerId}`, async () => {
    await setDoc(
      doc(db, 'users', ownerId, 'customers', customerId),
      { isDeleted: true, updatedAt: Date.now(), isSynced: true },
      { merge: true }
    );
  });
}

export async function saveSizingTemplate(
  ownerId: string,
  data: { id?: string; name: string },
  options?: { isSubUser?: boolean }
): Promise<string | null> {
  if (options?.isSubUser) {
    throw new Error('Helpers cannot modify sizing templates.');
  }
  return runGuarded(`save_template_${data.id || 'new'}`, async () => {
    const id = data.id || newId();
    const payload: SizingTemplate = {
      id,
      userId: ownerId,
      name: data.name.trim(),
      updatedAt: Date.now(),
      isSynced: true,
      isDeleted: false,
    };
    await setDoc(doc(db, 'users', ownerId, 'sizing_templates', id), payload, { merge: true });
    return id;
  });
}

export async function softDeleteTemplate(
  ownerId: string,
  templateId: string,
  options?: { isSubUser?: boolean; isDefault?: boolean }
): Promise<void> {
  if (options?.isSubUser) {
    throw new Error('Helpers cannot delete sizing templates.');
  }
  if (options?.isDefault || templateId.startsWith('default_shalwar_kameez_template_')) {
    throw new Error('Default template cannot be deleted.');
  }
  await runGuarded(`del_template_${templateId}`, async () => {
    await setDoc(
      doc(db, 'users', ownerId, 'sizing_templates', templateId),
      { isDeleted: true, updatedAt: Date.now(), isSynced: true },
      { merge: true }
    );
  });
}

export async function saveMeasurementField(
  ownerId: string,
  field: {
    id?: string;
    templateId: string;
    label: string;
    type: MeasurementFieldType;
    options: string;
    displayOrder: number;
    isDemand: boolean;
    hasSubInput: boolean;
    subInputType: MeasurementFieldType;
    subInputLabel: string;
    subInputOptions: string;
    subInputTargetOption: string;
    hasNoteInput: boolean;
  },
  options?: { isSubUser?: boolean }
): Promise<string | null> {
  if (options?.isSubUser) {
    throw new Error('Helpers cannot modify template fields.');
  }
  return runGuarded(`save_field_${field.id || field.templateId}_${field.label}`, async () => {
    const id = field.id || newId();
    const payload: MeasurementField = {
      id,
      userId: ownerId,
      templateId: field.templateId,
      label: field.label.trim(),
      type: field.type,
      options: field.options.trim(),
      displayOrder: field.displayOrder,
      isDemand: field.isDemand,
      hasSubInput: field.hasSubInput,
      subInputType: field.subInputType || 'TEXT',
      subInputLabel: field.subInputLabel.trim(),
      subInputOptions: field.subInputOptions.trim(),
      subInputTargetOption: field.subInputTargetOption.trim(),
      hasNoteInput: field.hasNoteInput,
      updatedAt: Date.now(),
      isSynced: true,
      isDeleted: false,
    };
    await setDoc(doc(db, 'users', ownerId, 'measurement_fields', id), payload, { merge: true });
    return id;
  });
}

export async function softDeleteMeasurementField(
  ownerId: string,
  fieldId: string,
  options?: { isSubUser?: boolean }
): Promise<void> {
  if (options?.isSubUser) {
    throw new Error('Helpers cannot delete template fields.');
  }
  await runGuarded(`del_field_${fieldId}`, async () => {
    await setDoc(
      doc(db, 'users', ownerId, 'measurement_fields', fieldId),
      { isDeleted: true, updatedAt: Date.now(), isSynced: true },
      { merge: true }
    );
  });
}

export async function saveCustomerMeasurement(
  ownerId: string,
  params: {
    id?: string;
    customerId: string;
    templateId: string;
    templateName: string;
    title: string;
    date?: number;
    values: Array<{
      id?: string;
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
    }>;
  },
  options?: { isSubUser?: boolean }
): Promise<string | null> {
  if (options?.isSubUser && params.id) {
    throw new Error('Helpers cannot edit existing customer measurements.');
  }
  return runGuarded(`save_meas_${params.id || params.customerId}`, async () => {
    const measurementId = params.id || newId();
    const now = Date.now();
    const batch = writeBatch(db);

    const headerDoc: CustomerMeasurement = {
      id: measurementId,
      userId: ownerId,
      customerId: params.customerId,
      templateId: params.templateId,
      templateName: params.templateName,
      title: params.title.trim() || params.templateName || 'Measurements',
      date: params.date || now,
      updatedAt: now,
      isSynced: true,
      isDeleted: false,
    };
    batch.set(doc(db, 'users', ownerId, 'customer_measurements', measurementId), headerDoc, { merge: true });

    for (const v of params.values) {
      const valId = v.id || newId();
      const valDoc: MeasurementValue = {
        id: valId,
        userId: ownerId,
        customerId: params.customerId,
        measurementId,
        fieldId: v.fieldId,
        value: v.value,
        subValue: v.subValue,
        note: v.note,
        fieldLabel: v.fieldLabel,
        fieldType: v.fieldType,
        fieldOptions: v.fieldOptions,
        displayOrder: v.displayOrder,
        isDemand: v.isDemand,
        hasSubInput: v.hasSubInput,
        subInputType: v.subInputType,
        subInputLabel: v.subInputLabel,
        subInputOptions: v.subInputOptions,
        subInputTargetOption: v.subInputTargetOption,
        hasNoteInput: v.hasNoteInput,
        updatedAt: now,
        isSynced: true,
        isDeleted: false,
      };
      batch.set(doc(db, 'users', ownerId, 'measurement_values', valId), valDoc, { merge: true });
    }

    await batch.commit();
    return measurementId;
  });
}

export async function softDeleteCustomerMeasurement(
  ownerId: string,
  measurementId: string,
  relatedValueIds: string[],
  options?: { isSubUser?: boolean }
): Promise<void> {
  if (options?.isSubUser) {
    throw new Error('Helpers cannot delete customer measurements.');
  }
  await runGuarded(`del_meas_${measurementId}`, async () => {
    const now = Date.now();
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'users', ownerId, 'customer_measurements', measurementId),
      { isDeleted: true, updatedAt: now, isSynced: true },
      { merge: true }
    );
    relatedValueIds.forEach((vid) => {
      batch.set(
        doc(db, 'users', ownerId, 'measurement_values', vid),
        { isDeleted: true, updatedAt: now, isSynced: true },
        { merge: true }
      );
    });
    await batch.commit();
  });
}

/**
 * Deduplicates measurement fields by (label.trim().toLowerCase(), isDemand, type.trim().toUpperCase())
 * matching Android MainAppScreen.kt verbatim.
 */
export function deduplicateFields(fields: MeasurementField[]): MeasurementField[] {
  const seen = new Set<string>();
  const out: MeasurementField[] = [];
  const sorted = [...fields].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  for (const f of sorted) {
    if (f.isDeleted) continue;
    const key = `${(f.label || '').trim().toLowerCase()}|${Boolean(f.isDemand)}|${(f.type || '').trim().toUpperCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(f);
  }
  return out;
}
