import React, { useMemo, useState } from 'react';
import { Eye, Pencil, Plus, Ruler, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  saveMeasurementField,
  saveSizingTemplate,
  softDeleteMeasurementField,
  softDeleteTemplate,
} from '../services/shopService';
import type { MeasurementField, MeasurementFieldType, SizingTemplate } from '../types/models';
import {
  CompactButton,
  CompactInput,
  ConfirmDialog,
  EmptyState,
  ModalSheet,
} from '../components/CompactUI';

export const TemplatesPage: React.FC = () => {
  const { activeOwnerId, isSubUser, templates, fields, showToast } = useApp();

  const isDefaultTemplate = (tpl: SizingTemplate, idx?: number) => {
    const resolvedIdx = idx ?? templates.findIndex((t) => t.id === tpl.id);
    return resolvedIdx === 0 || tpl.id.startsWith('default_shalwar_kameez_template_');
  };

  const [newTplOpen, setNewTplOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplBusy, setTplBusy] = useState(false);

  const [editingTpl, setEditingTpl] = useState<SizingTemplate | null>(null);
  const [editTplName, setEditTplName] = useState('');
  const [delTpl, setDelTpl] = useState<SizingTemplate | null>(null);
  const [delBusy, setDelBusy] = useState(false);

  // Field builder inside template edit modal
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [fLabel, setFLabel] = useState('');
  const [fIsDemand, setFIsDemand] = useState(false);
  const [fType, setFType] = useState<MeasurementFieldType>('NUMBER');
  const [fOptions, setFOptions] = useState('');
  const [fHasSub, setFHasSub] = useState(false);
  const [fSubLabel, setFSubLabel] = useState('');
  const [fSubType, setFSubType] = useState<MeasurementFieldType>('TEXT');
  const [fSubOptions, setFSubOptions] = useState('');
  const [fSubTarget, setFSubTarget] = useState('');
  const [fHasNote, setFHasNote] = useState(false);
  const [fBusy, setFBusy] = useState(false);

  const editingFields = useMemo(() => {
    if (!editingTpl) return [];
    return fields
      .filter((f) => !f.isDeleted && f.templateId === editingTpl.id)
      .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));
  }, [fields, editingTpl]);

  const resetFieldForm = (demand = false) => {
    setEditingFieldId(null);
    setFLabel('');
    setFIsDemand(demand);
    setFType(demand ? 'RADIO' : 'NUMBER');
    setFOptions('');
    setFHasSub(false);
    setFSubLabel('');
    setFSubType('TEXT');
    setFSubOptions('');
    setFSubTarget('');
    setFHasNote(false);
  };

  const loadFieldIntoForm = (f: MeasurementField) => {
    setEditingFieldId(f.id);
    setFLabel(f.label);
    setFIsDemand(Boolean(f.isDemand));
    setFType(f.type);
    setFOptions(f.options || '');
    setFHasSub(Boolean(f.hasSubInput));
    setFSubLabel(f.subInputLabel || '');
    setFSubType((f.subInputType as MeasurementFieldType) || 'TEXT');
    setFSubOptions(f.subInputOptions || '');
    setFSubTarget(f.subInputTargetOption || '');
    setFHasNote(Boolean(f.hasNoteInput));
  };

  const handleSaveField = async () => {
    if (isSubUser || !editingTpl || !fLabel.trim() || fBusy) return;
    setFBusy(true);
    try {
      const existing = editingFields.find((f) => f.id === editingFieldId);
      await saveMeasurementField(
        activeOwnerId,
        {
          id: editingFieldId || undefined,
          templateId: editingTpl.id,
          label: fLabel,
          type: fType,
          options: fType === 'RADIO' ? fOptions : '',
          displayOrder: existing ? existing.displayOrder : editingFields.length,
          isDemand: fIsDemand,
          hasSubInput: fHasSub,
          subInputType: fSubType,
          subInputLabel: fHasSub ? fSubLabel : '',
          subInputOptions: fHasSub && fSubType === 'RADIO' ? fSubOptions : '',
          subInputTargetOption: fHasSub ? fSubTarget : '',
          hasNoteInput: fHasNote,
        },
        { isSubUser }
      );
      showToast(editingFieldId ? 'Parameter updated' : 'Parameter added');
      resetFieldForm(fIsDemand);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to save parameter');
    } finally {
      setFBusy(false);
    }
  };

  return (
    <div className="space-y-3 md:space-y-5 animate-tsm-in">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="tsm-font-display text-lg md:text-2xl font-bold leading-tight">Sizing Templates</h2>
          <p className="hidden md:block text-xs text-[var(--tsm-on-surface-variant)] mt-0.5">
            Define garment fitting sizes, style demands, and conditional rules used on customer cards.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="h-6 px-2.5 rounded-full bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)] text-[10px] font-bold inline-flex items-center">
            {templates.length} {templates.length === 1 ? 'Template' : 'Templates'}
          </span>
          {!isSubUser && (
            <div className="hidden md:block">
              <CompactButton
                variant="gold"
                size="md"
                onClick={() => {
                  setTplName('');
                  setNewTplOpen(true);
                }}
              >
                <Plus className="w-4 h-4" />
                <span>New Template</span>
              </CompactButton>
            </div>
          )}
        </div>
      </div>

      {templates.length === 0 ? (
        <EmptyState
          icon={<Ruler className="w-5 h-5" />}
          title="No Sizing Templates"
          subtitle={
            isSubUser
              ? 'Your shop owner has not created any sizing templates yet.'
              : "Tap '+ New Template' to define garment measurements and bespoke rules."
          }
          action={
            !isSubUser ? (
              <CompactButton variant="gold" onClick={() => setNewTplOpen(true)}>
                <Plus className="w-3.5 h-3.5" />
                <span>New Template</span>
              </CompactButton>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 md:gap-4">
          {templates.map((tpl, idx) => {
            const tplFields = fields.filter((f) => !f.isDeleted && f.templateId === tpl.id);
            const count = tplFields.length;
            const fittingCount = tplFields.filter((f) => !f.isDemand).length;
            const demandCount = tplFields.filter((f) => Boolean(f.isDemand)).length;
            const isDefault = isDefaultTemplate(tpl, idx);
            return (
              <div
                key={tpl.id}
                className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] hover:border-[var(--tsm-primary)]/45 transition p-3 md:p-4 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)] flex items-center justify-center shrink-0">
                      <Ruler className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs md:text-sm font-bold truncate" dir="auto">{tpl.name}</span>
                        {isDefault && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)] text-[9px] font-bold shrink-0">
                            Default
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] md:text-[11px] text-[var(--tsm-on-surface-variant)] mt-0.5 tabular-nums">
                        {count} input parameter{count === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 md:hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTpl(tpl);
                        setEditTplName(tpl.name);
                        resetFieldForm(false);
                      }}
                      aria-label={isSubUser ? 'View Template' : 'Edit Template'}
                      className="w-8 h-8 rounded-full bg-[var(--tsm-surface-variant)] flex items-center justify-center cursor-pointer"
                    >
                      {isSubUser ? <Eye className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                    </button>
                    {!isSubUser && !isDefault && (
                      <button
                        type="button"
                        onClick={() => setDelTpl(tpl)}
                        aria-label="Delete Template"
                        className="w-8 h-8 rounded-full bg-[var(--tsm-error-container)] text-[var(--tsm-error)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Desktop/Tablet breakdown metrics */}
                <div className="hidden md:grid grid-cols-2 gap-2 pt-2.5 border-t border-[var(--tsm-outline-variant)]">
                  <div className="rounded-xl bg-[var(--tsm-primary-container)]/40 px-3 py-2">
                    <div className="text-[10px] font-bold uppercase text-[var(--tsm-primary)]">Fitting Sizes</div>
                    <div className="tsm-font-display text-lg font-bold tabular-nums leading-tight mt-0.5">{fittingCount}</div>
                  </div>
                  <div className="rounded-xl bg-[var(--tsm-tertiary-container)]/50 px-3 py-2">
                    <div className="text-[10px] font-bold uppercase text-[var(--tsm-tertiary)]">Style Demands</div>
                    <div className="tsm-font-display text-lg font-bold tabular-nums leading-tight mt-0.5">{demandCount}</div>
                  </div>
                </div>

                <div className="hidden md:flex items-center justify-between gap-2 pt-1">
                  <CompactButton
                    variant="outlined"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      setEditingTpl(tpl);
                      setEditTplName(tpl.name);
                      resetFieldForm(false);
                    }}
                  >
                    {isSubUser ? <Eye className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                    <span>{isSubUser ? 'View Fields' : 'Edit Template'}</span>
                  </CompactButton>
                  {!isSubUser && !isDefault && (
                    <button
                      type="button"
                      onClick={() => setDelTpl(tpl)}
                      aria-label="Delete Template"
                      className="h-8 w-8 rounded-lg bg-[var(--tsm-error-container)] text-[var(--tsm-error)] flex items-center justify-center cursor-pointer hover:brightness-95 transition shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tablet / Desktop Quick Guide Strip */}
      <div className="hidden md:grid md:grid-cols-3 gap-3.5 pt-2">
        <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-4">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--tsm-primary)]">Fitting Sizes</div>
          <p className="text-xs text-[var(--tsm-on-surface-variant)] mt-1 leading-relaxed">
            Numeric or text body dimensions such as Length, Chest, Shoulder, and Sleeve measurements.
          </p>
        </div>
        <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-4">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--tsm-tertiary)]">Style Demands</div>
          <p className="text-xs text-[var(--tsm-on-surface-variant)] mt-1 leading-relaxed">
            Custom design choices like collar shape, cuff style, pocket count, and radio options.
          </p>
        </div>
        <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-4">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--tsm-on-surface-variant)]">Sub-Inputs & Notes</div>
          <p className="text-xs text-[var(--tsm-on-surface-variant)] mt-1 leading-relaxed">
            Trigger nested follow-up fields conditionally when a customer chooses a specific option.
          </p>
        </div>
      </div>

      {/* Mobile-only Gold FAB "+ New Template" */}
      {!isSubUser && (
        <button
          type="button"
          onClick={() => {
            setTplName('');
            setNewTplOpen(true);
          }}
          className="md:hidden fixed bottom-20 right-4 z-30 h-11 px-4 rounded-2xl tsm-grad-gold shadow-lg flex items-center gap-1.5 text-xs font-bold cursor-pointer hover:brightness-105 transition"
        >
          <Plus className="w-4 h-4" />
          <span>New Template</span>
        </button>
      )}

      {/* New Template Modal */}
      <ModalSheet
        open={newTplOpen && !isSubUser}
        onClose={() => !tplBusy && setNewTplOpen(false)}
        title="Create Sizing Template"
        maxWidth="max-w-sm"
        footer={
          <>
            <CompactButton variant="outlined" onClick={() => setNewTplOpen(false)} disabled={tplBusy}>
              Cancel
            </CompactButton>
            <CompactButton
              variant="gold"
              disabled={!tplName.trim() || tplBusy}
              onClick={async () => {
                setTplBusy(true);
                try {
                  const id = await saveSizingTemplate(activeOwnerId, { name: tplName }, { isSubUser });
                  if (id) {
                    showToast('Template created');
                    setNewTplOpen(false);
                  }
                } catch (e) {
                  showToast(e instanceof Error ? e.message : 'Failed to create template');
                } finally {
                  setTplBusy(false);
                }
              }}
            >
              {tplBusy ? 'Saving...' : 'Create'}
            </CompactButton>
          </>
        }
      >
        <CompactInput
          label="Template Name"
          value={tplName}
          onChange={(e) => setTplName(e.target.value)}
          placeholder="e.g., Shalwar Kameez / شلوار-قمیص"
        />
      </ModalSheet>

      {/* Edit / View Template & Parameters Builder */}
      <ModalSheet
        open={Boolean(editingTpl)}
        onClose={() => setEditingTpl(null)}
        title={isSubUser ? 'View Sizing Template' : 'Sizing Template'}
        subtitle={editingTpl?.name}
        maxWidth="max-w-lg"
        footer={
          <CompactButton
            variant="gold"
            onClick={async () => {
              if (!isSubUser && editingTpl && editTplName.trim() && editTplName.trim() !== editingTpl.name) {
                try {
                  await saveSizingTemplate(activeOwnerId, { id: editingTpl.id, name: editTplName }, { isSubUser });
                } catch (e) {
                  showToast(e instanceof Error ? e.message : 'Failed to update template');
                  return;
                }
              }
              setEditingTpl(null);
            }}
          >
            {isSubUser ? 'Close' : 'Finished Editing'}
          </CompactButton>
        }
      >
        <div className="space-y-3">
          {isSubUser ? (
            <div className="rounded-xl bg-[var(--tsm-primary-container)]/50 border border-[var(--tsm-primary)]/20 px-3 py-2 text-[11px] font-semibold text-[var(--tsm-primary)]">
              View only — Helpers cannot edit or delete sizing templates.
            </div>
          ) : (
            <CompactInput label="Template Name" value={editTplName} onChange={(e) => setEditTplName(e.target.value)} />
          )}

          {/* Existing parameters */}
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {editingFields.map((f) => (
              <div
                key={f.id}
                className="rounded-xl border border-[var(--tsm-outline-variant)] bg-[var(--tsm-bg)] px-2.5 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    <span dir="auto" className="truncate">{f.label}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${f.isDemand ? 'bg-[var(--tsm-tertiary-container)] text-[var(--tsm-tertiary)]' : 'bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)]'}`}>
                      {f.isDemand ? 'Style Demand' : 'Fitting Size'}
                    </span>
                    <span className="text-[9px] text-[var(--tsm-on-surface-variant)]">{f.type}</span>
                  </div>
                  {f.options && <div className="text-[10px] text-[var(--tsm-on-surface-variant)] truncate" dir="auto">{f.options}</div>}
                  {f.hasSubInput && (
                    <div className="text-[10px] text-[var(--tsm-tertiary)] truncate">
                      ↳ {f.subInputLabel} ({f.subInputType}){f.subInputTargetOption ? ` when "${f.subInputTargetOption}"` : ''}
                    </div>
                  )}
                </div>
                {!isSubUser && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => loadFieldIntoForm(f)}
                      className="w-6 h-6 rounded-full bg-[var(--tsm-surface)] flex items-center justify-center cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void softDeleteMeasurementField(activeOwnerId, f.id, { isSubUser })
                          .then(() => showToast('Parameter removed'))
                          .catch((e) => showToast(e instanceof Error ? e.message : 'Failed to remove parameter'))
                      }
                      className="w-6 h-6 rounded-full bg-[var(--tsm-error-container)] text-[var(--tsm-error)] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Add / Update Parameter Form */}
          {!isSubUser && (
          <div className="rounded-xl border border-[var(--tsm-outline)] bg-[var(--tsm-surface)] p-3 space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setFIsDemand(false);
                  if (!editingFieldId) setFType('NUMBER');
                }}
                className={`h-7 rounded-lg text-[11px] font-bold cursor-pointer ${
                  !fIsDemand ? 'tsm-grad-gold' : 'bg-[var(--tsm-surface-variant)] text-[var(--tsm-on-surface-variant)]'
                }`}
              >
                Fitting Size
              </button>
              <button
                type="button"
                onClick={() => {
                  setFIsDemand(true);
                  if (!editingFieldId) setFType('RADIO');
                }}
                className={`h-7 rounded-lg text-[11px] font-bold cursor-pointer ${
                  fIsDemand ? 'tsm-grad-emerald' : 'bg-[var(--tsm-surface-variant)] text-[var(--tsm-on-surface-variant)]'
                }`}
              >
                Style Demand
              </button>
            </div>

            <CompactInput label="Parameter Label" value={fLabel} onChange={(e) => setFLabel(e.target.value)} placeholder="e.g., Length / لمبائی" />

            <div>
              <span className="block text-[11px] font-semibold text-[var(--tsm-on-surface-variant)] mb-1">Input Format</span>
              <div className="grid grid-cols-4 gap-1">
                {(['NUMBER', 'TEXT', 'RADIO', 'CHECKBOX'] as MeasurementFieldType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setFType(t)}
                    className={`h-7 rounded-lg text-[10px] font-bold border cursor-pointer ${
                      fType === t
                        ? 'bg-[var(--tsm-primary)] text-white border-[var(--tsm-primary)]'
                        : 'bg-[var(--tsm-bg)] border-[var(--tsm-outline-variant)]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {fType === 'RADIO' && (
              <CompactInput
                label="Choices (comma-separated)"
                value={fOptions}
                onChange={(e) => setFOptions(e.target.value)}
                placeholder="چورس, گول, کٹ"
              />
            )}

            <div className="flex items-center gap-4 text-[11px] font-semibold">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={fHasSub} onChange={(e) => setFHasSub(e.target.checked)} className="accent-[var(--tsm-tertiary)]" />
                <span>Add Sub-Input / Nested Option</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={fHasNote} onChange={(e) => setFHasNote(e.target.checked)} className="accent-[var(--tsm-primary)]" />
                <span>Field Note</span>
              </label>
            </div>

            {fHasSub && (
              <div className="rounded-xl border border-[var(--tsm-tertiary)]/50 bg-[var(--tsm-tertiary-container)]/25 p-2.5 space-y-2">
                <CompactInput label="Sub-Input Label" value={fSubLabel} onChange={(e) => setFSubLabel(e.target.value)} placeholder="e.g., Cuff Width" />
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="block text-[10px] font-semibold text-[var(--tsm-on-surface-variant)] mb-1">Sub-Input Format</span>
                    <select
                      value={fSubType}
                      onChange={(e) => setFSubType(e.target.value as MeasurementFieldType)}
                      className="w-full h-8 px-2 rounded-lg border border-[var(--tsm-outline)] bg-[var(--tsm-surface)] text-xs"
                    >
                      <option value="TEXT">TEXT</option>
                      <option value="NUMBER">NUMBER</option>
                      <option value="RADIO">RADIO</option>
                      <option value="CHECKBOX">CHECKBOX</option>
                    </select>
                  </label>
                  <CompactInput
                    label="Target Option to trigger"
                    value={fSubTarget}
                    onChange={(e) => setFSubTarget(e.target.value)}
                    placeholder="Blank = always show"
                  />
                </div>
                {fSubType === 'RADIO' && (
                  <CompactInput
                    label="Sub-Input Choices (comma-separated)"
                    value={fSubOptions}
                    onChange={(e) => setFSubOptions(e.target.value)}
                  />
                )}
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <CompactButton
                variant={editingFieldId ? 'emerald' : 'gold'}
                disabled={!fLabel.trim() || fBusy}
                onClick={() => void handleSaveField()}
                className="flex-1"
              >
                {fBusy ? 'Saving...' : editingFieldId ? 'Update Input Parameter' : '+ Add Input Parameter'}
              </CompactButton>
              {editingFieldId && (
                <CompactButton variant="outlined" onClick={() => resetFieldForm(fIsDemand)}>
                  Cancel Edit
                </CompactButton>
              )}
            </div>
          </div>
          )}
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(delTpl) && !isSubUser}
        title="Delete Template"
        message={`Delete "${delTpl?.name}"? Previously saved measurement cards keep their snapshot values.`}
        confirmLabel="Delete"
        busy={delBusy}
        onCancel={() => setDelTpl(null)}
        onConfirm={async () => {
          if (!delTpl) return;
          if (isDefaultTemplate(delTpl)) {
            showToast('Default template cannot be deleted.');
            setDelTpl(null);
            return;
          }
          setDelBusy(true);
          try {
            await softDeleteTemplate(activeOwnerId, delTpl.id, {
              isSubUser,
              isDefault: isDefaultTemplate(delTpl),
            });
            showToast('Template deleted');
            setDelTpl(null);
          } catch (e) {
            showToast(e instanceof Error ? e.message : 'Failed to delete template');
          } finally {
            setDelBusy(false);
          }
        }}
      />
    </div>
  );
};
