import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { saveLender, logoUrl, type Lender } from './lenderApi';
import { errorText } from '@/components/serviceAreaApi';
import { LenderPage, PageHeader, Panel, SectionTitle, TextField, FieldLabel, Chip, Note, PrimaryButton, SecondaryButton, muted } from './lenderUi';
import LenderRates from './LenderRates';

// Figma 02 · Add lender (step 1 of 2), also used for "Edit lender".

const MAX_LOGO = 5 * 1024 * 1024;
const LOGO_TYPES = ['image/png', 'image/jpeg'];
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase() || '').join('') || 'L';

interface Props {
  lender: Lender | null;
  onCancel: () => void;
  onSaved: (lenderId: number) => void;
}

export default function LenderForm({ lender, onCancel, onSaved }: Props) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(lender?.name || '');
  const [status, setStatus] = useState<'active' | 'inactive'>(lender?.status === 'inactive' ? 'inactive' : 'active');
  const [logo, setLogo] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(logoUrl(lender?.logo_url));
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview); }, [preview]);

  const nameError = touched && !name.trim() ? 'Enter the lender name.' : null;

  const pickLogo = (file: File | undefined) => {
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) { toast.error('Logo must be a PNG or JPG image.'); return; }
    if (file.size > MAX_LOGO) { toast.error('Logo must be 5 MB or smaller.'); return; }
    setLogo(file);
    setPreview(URL.createObjectURL(file));
  };

  const submit = async () => {
    setTouched(true);
    if (!name.trim()) return;
    setSaving(true);
    try {
      const id = await saveLender(lender?.id ?? null, lender
        ? { name: name.trim(), status, logo }
        : { name: name.trim(), status, logo, category: ['Loan'], subcategory: [] });
      await queryClient.invalidateQueries({ queryKey: ['lenders'] });
      await queryClient.invalidateQueries({ queryKey: ['lender', String(id)] });
      toast.success(lender ? 'Lender updated.' : 'Lender created. Now add its products.');
      onSaved(id);
    } catch (e) {
      toast.error(errorText(e, 'Could not save the lender.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <LenderPage>
      <PageHeader
        title={lender ? 'Edit lender' : 'Add lender'}
        subtitle={lender ? `${lender.name} · Lender details` : 'Step 1 of 2 · Create the lender, then add its products.'}
      />
      <Panel className="space-y-5">
        <SectionTitle size="md">Lender details</SectionTitle>
        <TextField id="lender-name" label="Lender name *" value={name} maxLength={255} placeholder="e.g. AU Small Finance Bank"
          onChange={e => setName(e.target.value)} onBlur={() => setTouched(true)} error={nameError} className="max-w-[480px]" />

        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-3">
            <FieldLabel>Lender logo</FieldLabel>
            <div className="flex items-center gap-4">
              {preview
                ? <img src={preview} alt="" className="h-9 w-9 rounded-lg border border-border object-contain" />
                : <span className="inline-flex h-9 min-w-9 items-center justify-center rounded-lg bg-primary/10 px-2 text-[13px] font-semibold text-primary">{initials(name)}</span>}
              <SecondaryButton onClick={() => fileInput.current?.click()}>{preview ? 'Change logo' : 'Upload logo'}</SecondaryButton>
              <input ref={fileInput} type="file" accept="image/png,image/jpeg" className="hidden"
                onChange={e => { pickLogo(e.target.files?.[0]); e.target.value = ''; }} />
            </div>
            <p className={`text-xs ${muted}`}>PNG or JPG · Maximum 5 MB</p>
          </div>
          <div className="w-full max-w-[352px] space-y-3">
            <FieldLabel>Lender status *</FieldLabel>
            <div className="flex gap-3">
              <Chip tone="green" selected={status === 'active'} onClick={() => setStatus('active')}>Active</Chip>
              <Chip selected={status === 'inactive'} onClick={() => setStatus('inactive')}>Inactive</Chip>
            </div>
          </div>
        </div>

        {!lender && <Note>Products and branches will be configured after the lender is created.</Note>}

        <div className="flex justify-end gap-4 pt-1">
          <SecondaryButton onClick={onCancel} disabled={saving}>Cancel</SecondaryButton>
          <PrimaryButton onClick={submit} busy={saving}>{lender ? 'Save lender' : 'Create lender'}</PrimaryButton>
        </div>
      </Panel>

      {lender && <LenderRates lenderId={lender.id} />}
    </LenderPage>
  );
}
