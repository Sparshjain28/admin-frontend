import { useState } from 'react';
import { Check, ChevronDown, Loader2, UserPlus } from 'lucide-react';

// The end of step 1 in the Add Lead flows built outside the Used Car page (Commercial Vehicle, Tractor),
// drawn as the Used Car step 1: the folded "map this lead" link, the confirm tick, then Continue and Save draft.

export type MapLeadUser = { id: number | string; full_name?: string | null; user_id?: string | null; role?: string | null };

/**
 * "Want to map this lead to someone else?" link, as on the Used Car page. It opens a row of people that
 * scrolls sideways (a small search shows for more than five); tapping one picks it, tapping it again
 * goes back to yourself. Starts open when someone is already picked, e.g. on a reopened draft.
 */
export function MapLeadPicker({ users, value, onChange }: { users: MapLeadUser[]; value: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(!!value);
  const [find, setFind] = useState('');
  const picked = users.find(u => String(u.id) === value);
  const needle = find.trim().toLowerCase();
  const shown = needle ? users.filter(u => `${u.full_name || ''} ${u.user_id || ''} ${u.role || ''}`.toLowerCase().includes(needle)) : users;
  const nameOf = (u: MapLeadUser) => u.full_name || u.user_id || 'User';
  const roleOf = (u: MapLeadUser) => (u.role || '').replace(/_/g, ' ');
  return (
    <div className="pt-1">
      <button type="button" aria-expanded={open} aria-controls="map-lead-picker" onClick={() => setOpen(o => !o)} className="flex items-center gap-2 text-[13px] font-medium text-[#00758B] hover:underline">
        <UserPlus size={15} />
        {picked ? <>Mapped to <span className="font-semibold">{nameOf(picked)}</span></> : 'Want to map this lead to someone else?'}
        <ChevronDown size={14} className={`transition-transform duration-300 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id="map-lead-picker" className="grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none" style={{ gridTemplateRows: open ? '1fr' : '0fr', opacity: open ? 1 : 0 }} aria-hidden={!open}>
        <div className="overflow-hidden">
          {users.length > 5 && (
            <input type="search" value={find} onChange={e => setFind(e.target.value)} placeholder="Search team" aria-label="Search team members" tabIndex={open ? 0 : -1}
              className="mt-3 h-9 w-[220px] rounded-full border border-[#E2E8F0] bg-white px-4 text-[13px] outline-none focus:border-[#01BED9]" />
          )}
          <div role="radiogroup" aria-label="Map this lead to" className="flex gap-2 overflow-x-auto pb-2 pt-3 [scrollbar-width:thin]">
            {shown.length === 0 && <p className="py-2 text-[13px] text-[#64748B]">No team member matches &ldquo;{find.trim()}&rdquo;.</p>}
            {shown.map(u => {
              const on = String(u.id) === value;
              return (
                <button key={u.id} type="button" role="radio" aria-checked={on} tabIndex={open ? 0 : -1} onClick={() => onChange(on ? '' : String(u.id))}
                  className={`flex shrink-0 items-center gap-2 rounded-full border py-[5px] pl-[5px] pr-3 text-left transition-colors ${on ? 'border-[#01BED9] bg-[#E6F9FC]' : 'border-[#E2E8F0] bg-white hover:border-[#01BED9]/60'}`}>
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ${on ? 'bg-[#01BED9] text-white' : 'bg-[#F1F5F9] text-[#334155]'}`}>
                    {on ? <Check size={14} /> : nameOf(u).charAt(0).toUpperCase()}
                  </span>
                  <span className="flex flex-col leading-tight">
                    <span className="max-w-[150px] truncate text-[13px] font-medium text-[#191816]">{nameOf(u)}</span>
                    {roleOf(u) && <span className="text-[11px] capitalize text-[#64748B]">{roleOf(u)}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

const CONFIRM_TEXT = 'I confirm that all the information provided is accurate and I authorize the platform to process this application.';

/** The Used Car confirm tick. On phones the sentence is cut to one line with Read more. */
export function ConfirmDetails({ checked, onChange, error, compact }: { checked: boolean; onChange: (on: boolean) => void; error?: string; compact: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className={`flex gap-3 py-2 ${compact && !open ? 'items-center' : 'items-start'}`}>
        <input type="checkbox" id="lead-confirm-check" checked={checked} onChange={e => onChange(e.target.checked)} aria-invalid={!!error}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded-[4px] border-[#94A3B8] accent-[#01BED9]" />
        <label htmlFor="lead-confirm-check" className={`cursor-pointer select-none text-xs font-medium leading-relaxed text-[#64748B] ${compact && !open ? 'min-w-0 flex-1 truncate' : ''}`}>{CONFIRM_TEXT}</label>
        {compact && <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="shrink-0 text-xs font-semibold text-[#0E7490]">{open ? 'Show less' : 'Read more'}</button>}
      </div>
      {error && <p data-cv-error className="text-[12px] font-medium text-[#B42318]">{error}</p>}
    </div>
  );
}

/** Phones and tablets: the wide teal Continue with Save draft beside it, inside the step 1 card (the header has Back). */
export function StepOneActions({ onContinue, busy, onSave, saving, label = 'Continue' }: { onContinue: () => void; busy: boolean; onSave?: () => void; saving: boolean; label?: string }) {
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={onContinue} disabled={busy} className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-[#2CC0D8] text-[15px] font-extrabold text-[#0B1E36] disabled:opacity-60">
        {busy ? <><Loader2 size={16} className="animate-spin" />Please wait...</> : <>{label}<span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0B1E36]/10">&rarr;</span></>}
      </button>
      {onSave && (
        <button type="button" onClick={onSave} disabled={saving} className="flex h-10 shrink-0 items-center gap-1.5 px-2 text-sm font-semibold text-[#0E7490] disabled:opacity-50">
          {saving && <Loader2 size={14} className="animate-spin" />}{saving ? 'Saving...' : 'Save draft'}
        </button>
      )}
    </div>
  );
}
