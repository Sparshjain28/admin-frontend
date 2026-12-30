import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Calculator, Car, CheckCircle2, FileText, Fingerprint, IdCard, Plus, UploadCloud, UserRound, X } from 'lucide-react';
import { toast } from 'sonner';
import { validateUploadFile } from '@/lib/fileValidation';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { LenderLogo, useLenderColor } from '@/components/PartnerLenderCard';

/** A place a document can go: a form field of the lead (single file or a list). */
export type DocOption = {
  key: string;
  label: string;
  emoji: string;
  multiple: boolean;
  /** Short name for a one-click chip in the sorting tray; options without one go under "Other". */
  chip?: string;
  /** A single-file document that already has its file (chip shown faded, still usable to replace). */
  done?: boolean;
};

/** One upload box inside a document card. */
export type DocSlot = {
  key: string;
  label: string;
  files: File[];
  multiple: boolean;
  /** Files of this kind already saved on the lead (drafts). */
  existingCount: number;
  onAdd: (files: File[]) => void;
  onRemove: (index: number) => void;
};

/** Keeps only files the upload accepts; says why the first bad one was left out. */
export function acceptFiles(list: File[]): File[] {
  const ok: File[] = [];
  let firstError: string | undefined;
  for (const file of list) {
    const check = validateUploadFile(file);
    if (check.valid) ok.push(file);
    else firstError ??= check.error;
  }
  if (firstError) toast.error(firstError);
  return ok;
}

/**
 * Guesses where a file goes from its name only ("aadhar back.jpg", "PAN.pdf", "rc_front.png").
 * `sure` is false when the kind is known but not the side, or nothing matched.
 */
export function guessDocKey(fileName: string, options: DocOption[]): { key: string; sure: boolean } {
  const n = fileName.toLowerCase().replace(/[_\-.]+/g, ' ');
  const has = (key: string) => options.some(o => o.key === key);
  const side = /\b(back|rear|reverse|address)\b/.test(n) ? 'back' : /\b(front|face)\b/.test(n) ? 'front' : '';
  const pick = (key: string, sure = true) => (has(key) ? { key, sure } : null);
  const rules: [RegExp, () => { key: string; sure: boolean } | null][] = [
    [/\b(aadh?aa?r|adhar|uid)\b/, () => pick(side === 'back' ? 'aadharBack' : 'aadharFront', !!side)],
    [/\bpan\b/, () => pick('panCard')],
    [/\b(rc|registration)\b/, () => pick(side === 'back' ? 'rcBack' : 'rcFront', !!side)],
    [/\b(salary|payslip|pay slip|income)\b/, () => pick('incomeProof')],
    [/\b(licen[cs]e|dl)\b/, () => pick('drivingLicence')],
    [/\b(statement|bank stmt)\b/, () => pick('bankStatement')],
    [/\bcheque\b/, () => pick('cheque')],
    [/\b(light|electricity|electric) ?bill\b/, () => pick('lightBill')],
    [/\brent\b/, () => pick('rentAgreement')],
    [/\binsurance\b/, () => pick('insurance')],
    [/\b(photo|selfie)\b/, () => pick('customerPhoto')],
  ];
  for (const [test, result] of rules) {
    if (test.test(n)) {
      const found = result();
      if (found) return found;
    }
  }
  return { key: '', sure: false };
}

/** Small preview of a picked file: the image itself, or a PDF mark. */
function Thumb({ file, className }: { file: File; className: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!file.type.startsWith('image/')) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url
    ? <img src={url} alt="" className={`${className} object-cover`} />
    : <span className={`${className} flex flex-col items-center justify-center gap-1 bg-[#F4F8FD] text-[11px] font-medium text-[#5B6B7C]`}><FileText size={18} />PDF</span>;
}

// A file dragged from the sorting tray onto a card. Drag data cannot carry a File, so it waits here.
let trayDrag: { file: File; done: () => void } | null = null;
const TRAY_TYPE = 'application/x-finonest-doc';
const ART_WIDTH = 400;

/** Card art drawn at ART_WIDTH and shrunk to the width it gets, keeping its height in step. */
function FitArt({ children }: { children: ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ scale: 0.6, height: 150 });
  useEffect(() => {
    const box = boxRef.current;
    const art = artRef.current;
    if (!box || !art) return;
    const fit = () => {
      const scale = box.clientWidth / ART_WIDTH;
      setSize({ scale, height: art.offsetHeight * scale });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    ro.observe(art);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={boxRef} className="relative w-full overflow-hidden" style={{ height: size.height }}>
      <div ref={artRef} className="absolute left-0 top-0 origin-top-left" style={{ width: ART_WIDTH, transform: `scale(${size.scale})` }}>{children}</div>
    </div>
  );
}

/**
 * The upload box of a card. Click it, drop a file on it, or drop a file from the sorting tray.
 * With card art, the art stays (the photo goes in its photo box); without, the photo is shown.
 */
function SlotBox({ slot, art }: { slot: DocSlot; art?: ReactNode }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const add = (files: File[]) => { if (files.length) slot.onAdd(slot.multiple ? files : [files[0]]); };
  const pick = (list: FileList | null) => {
    add(acceptFiles(Array.from(list || [])));
    if (inputRef.current) inputRef.current.value = '';
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (e.dataTransfer.types.includes(TRAY_TYPE) && trayDrag) {
      add([trayDrag.file]);
      trayDrag.done();
      trayDrag = null;
      return;
    }
    pick(e.dataTransfer.files);
  };
  const first = slot.files[0];
  const open = () => inputRef.current?.click();
  return (
    <div data-doc-slot={slot.key} className="min-w-0">
      <input ref={inputRef} type="file" className="hidden" multiple={slot.multiple} accept="image/*,.pdf" onChange={e => pick(e.target.files)} />
      <div
        role="button"
        tabIndex={0}
        aria-label={first ? `${slot.label}: ${first.name}. Click to ${slot.multiple ? 'add more' : 'replace'}` : `Upload ${slot.label}`}
        onClick={open}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }}
        onDragOver={e => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={`relative w-full cursor-pointer rounded-[14px] outline-none transition focus-visible:ring-2 focus-visible:ring-[#01BED9] ${over ? 'ring-2 ring-[#01BED9]' : ''}`}
      >
        {art ? (
          <div className={`transition ${first || slot.existingCount ? '' : 'opacity-60 grayscale-[35%] hover:opacity-80'}`}><FitArt>{art}</FitArt></div>
        ) : first ? (
          <div className="aspect-[2.6] overflow-hidden rounded-[14px] border border-[#E3E5E8]"><Thumb file={first} className="h-full w-full" /></div>
        ) : (
          <div className="flex aspect-[2.6] flex-col items-center justify-center gap-1.5 rounded-[14px] border border-dashed border-[#C5D0DB] bg-[#F7F9FB] text-[12px] text-[#5B6B7C] hover:border-[#01BED9]">
            <UploadCloud size={20} />Drop or click to add
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center justify-center gap-2">
        {first || slot.existingCount ? (
          <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#DCF5E5] px-4 text-[13px] font-medium text-[#18744B]">
            <CheckCircle2 size={16} />
            {first ? (slot.multiple && slot.files.length > 1 ? `${slot.files.length} files added` : 'Added') : 'Saved earlier'}
          </span>
        ) : (
          <button type="button" onClick={open} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#DFE7EF] bg-white px-4 text-[13px] font-medium text-[#191816] hover:border-[#01BED9]">
            <Plus size={15} />Upload
          </button>
        )}
        {first && (
          <button
            type="button"
            aria-label={`Remove ${first.name}`}
            title="Remove"
            onClick={() => slot.onRemove(slot.files.length - 1)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E3E5E8] bg-white text-[#696A67] hover:border-[#F2A7A0] hover:text-[#B42318]"
          ><X size={15} /></button>
        )}
      </div>
    </div>
  );
}

/** What a card face shows; empty values draw grey lines, like a blank card. */
export type DocFaceData =
  | { kind: 'pan'; number?: string; name?: string; dob?: string; photo?: File; note?: string; tone?: FaceTone }
  | { kind: 'aadhaar'; number?: string; name?: string; dob?: string; photo?: File; note?: string }
  | { kind: 'rc'; number?: string; vehicle?: string; fuel?: string; owner?: string; note?: string; tone?: FaceTone }
  | { kind: 'aadhaarBack'; address?: string; note?: string }
  | { kind: 'rcBack'; chassis?: string; engine?: string; financer?: string; note?: string; tone?: FaceTone };

/** How a check line under a card reads: plain, a warning, or a refusal. */
export type FaceTone = 'muted' | 'warn' | 'error';
const TONE_CLASS: Record<FaceTone, string> = { muted: 'text-[#696A67]', warn: 'text-[#B54708]', error: 'text-[#B42318]' };
function FaceNote({ note, tone = 'muted' }: { note?: string; tone?: FaceTone }) {
  if (!note) return null;
  return <p role={tone === 'error' ? 'alert' : undefined} className={`px-3 pb-2.5 text-[11px] font-medium leading-snug ${TONE_CLASS[tone]}`}>{note}</p>;
}

const Blank = ({ w }: { w: string }) => <span className={`block h-2 rounded-full bg-black/10 ${w}`} />;

/** Photo box on the card: the uploaded front photo if any, else a person shape. */
function FacePhoto({ file }: { file?: File }) {
  return (
    <span className="flex h-[74px] w-[60px] shrink-0 items-end justify-center overflow-hidden rounded-[8px] bg-[#C9D1DA]">
      {file ? <Thumb file={file} className="h-full w-full" /> : <UserRound size={54} strokeWidth={1.5} className="-mb-2 fill-[#5F6B78] text-[#5F6B78]" />}
    </span>
  );
}

/**
 * A card drawn like the real document so the partner knows at a glance which one it is.
 * No government emblem or logo is used: only colours, layout and plain text.
 */
export function DocFace({ data }: { data: DocFaceData }) {
  if (data.kind === 'pan') {
    return (
      <div className="relative overflow-hidden rounded-[14px] border border-[#C7D3EA] p-3 shadow-sm" style={{ background: 'linear-gradient(135deg, #DCE6F7 0%, #E9E2F3 55%, #D6E4F5 100%)' }}>
        <div className="flex items-start justify-between text-[#1D2F6F]">
          <p className="text-[10px] font-semibold uppercase leading-tight tracking-wide">Income Tax<br />Department</p>
          <p className="text-right text-[10px] font-semibold uppercase leading-tight tracking-wide">Permanent<br />Account Number</p>
        </div>
        <div className="mt-2.5 flex items-center gap-3">
          <FacePhoto file={data.photo} />
          <div className="min-w-0 flex-1 space-y-1.5">
            {data.number ? <p className="font-mono text-[17px] font-bold tracking-[1px] text-[#141B2D]">{data.number}</p> : <Blank w="w-3/4" />}
            {data.name ? <p className="truncate text-[12px] font-medium uppercase text-[#2A3550]" title={data.name}>{data.name}</p> : <Blank w="w-2/3" />}
            {data.dob ? <p className="text-[11px] text-[#4A5570]">DOB {data.dob}</p> : <Blank w="w-1/3" />}
          </div>
          <span aria-hidden="true" className="h-9 w-9 shrink-0 rounded-[6px] opacity-70" style={{ background: 'conic-gradient(from 45deg, #E6E9EE, #B9C1CC, #EEF1F5, #AEB7C3, #E6E9EE)' }} />
        </div>
        {data.note && <div className="-mx-3 -mb-3 mt-2"><FaceNote note={data.note} tone={data.tone} /></div>}
      </div>
    );
  }
  if (data.kind === 'aadhaar') {
    return (
      <div className="relative overflow-hidden rounded-[14px] border border-[#E3E5E8] bg-white p-3 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="flex-1 space-y-1">
            <span className="block h-1.5 rounded-full bg-[#F28C28]" />
            <span className="block h-1.5 w-11/12 rounded-full bg-[#2E9E48]" />
          </div>
          <p className="text-[12px] font-bold uppercase tracking-wide text-[#C8102E]">Aadhaar</p>
        </div>
        <div className="mt-2.5 flex items-center gap-3">
          <FacePhoto file={data.photo} />
          <div className="min-w-0 flex-1 space-y-1.5">
            {data.number ? <p className="font-mono text-[17px] font-bold tracking-[1px] text-[#141B2D]">{data.number}</p> : <Blank w="w-3/4" />}
            {data.name ? <p className="truncate text-[12px] font-medium text-[#2A3550]" title={data.name}>{data.name}</p> : <Blank w="w-2/3" />}
            {data.dob ? <p className="text-[11px] text-[#4A5570]">DOB {data.dob}</p> : data.note ? <p className="text-[11px] text-[#696A67]">{data.note}</p> : <Blank w="w-1/3" />}
          </div>
          <span aria-hidden="true" className="grid h-10 w-10 shrink-0 grid-cols-4 gap-[2px] rounded-[4px] border border-[#D6D9DD] p-[3px]">
            {[1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 0, 0, 1, 0, 1, 1].map((on, i) => <span key={i} className={on ? 'bg-[#1E1E1E]' : ''} />)}
          </span>
        </div>
      </div>
    );
  }
  if (data.kind === 'aadhaarBack') {
    return (
      <div className="overflow-hidden rounded-[14px] border border-[#E3E5E8] bg-white shadow-sm">
        <div className="flex items-center justify-between gap-2 px-3 pt-3">
          <p className="text-[10px] font-semibold uppercase leading-tight tracking-wide text-[#3A4150]">Unique Identification<br />Authority</p>
          <p className="text-[12px] font-bold uppercase tracking-wide text-[#C8102E]">Aadhaar</p>
        </div>
        <div className="flex items-center gap-3 px-3 py-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-[11px] font-medium text-[#3A4150]">Address</p>
            {data.address
              ? <p className="line-clamp-3 text-[12px] leading-snug text-[#141B2D]" title={data.address}>{data.address}</p>
              : data.note
                ? <p className="text-[11px] text-[#696A67]">{data.note}</p>
                : <><Blank w="w-11/12" /><Blank w="w-4/5" /><Blank w="w-3/5" /></>}
          </div>
          <span aria-hidden="true" className="grid h-14 w-14 shrink-0 grid-cols-5 gap-[2px] rounded-[4px] border border-[#D6D9DD] p-[3px]">
            {[1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1, 1, 0, 1, 1].map((on, i) => <span key={i} className={on ? 'bg-[#1E1E1E]' : ''} />)}
          </span>
        </div>
        <div className="h-1 bg-gradient-to-r from-[#F28C28] via-white to-[#2E9E48]" />
      </div>
    );
  }
  if (data.kind === 'rcBack') {
    const back: [string, string | undefined][] = [['Chassis No.', data.chassis], ['Engine No.', data.engine], ['Financer', data.financer]];
    return (
      <div className="overflow-hidden rounded-[14px] border border-[#D3DBE6] bg-[#F7F9FC] shadow-sm">
        <div className="bg-[#123A7A] px-3 py-1.5 text-white">
          <p className="text-[10px] uppercase leading-tight tracking-wide text-white/80">Registration Certificate</p>
          <p className="text-[12px] font-semibold uppercase tracking-wide">Back side</p>
        </div>
        <dl className="space-y-1.5 p-3 text-[12px]">
          {back.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[84px_1fr] items-center gap-1">
              <dt className="text-[#5B6B7C]">{label}</dt>
              <dd className="min-w-0 truncate font-semibold text-[#141B2D]" title={value}>{value || <Blank w="w-2/3" />}</dd>
            </div>
          ))}
        </dl>
        <FaceNote note={data.note} tone={data.tone} />
      </div>
    );
  }
  const rows: [string, string | undefined][] = [['Reg. No.', data.number], ['Vehicle', data.vehicle], ['Fuel', data.fuel], ['Owner', data.owner]];
  return (
    <div className="overflow-hidden rounded-[14px] border border-[#D3DBE6] bg-[#F7F9FC] shadow-sm">
      <div className="bg-[#123A7A] px-3 py-1.5 text-white">
        <p className="text-[10px] uppercase leading-tight tracking-wide text-white/80">Transport department</p>
        <p className="text-[12px] font-semibold uppercase tracking-wide">Registration Certificate</p>
      </div>
      <div className="flex items-center gap-3 p-3">
        <span className="flex h-[58px] w-[64px] shrink-0 items-center justify-center rounded-[8px] bg-white text-[#5F6B78]"><Car size={38} strokeWidth={1.5} /></span>
        <dl className="min-w-0 flex-1 space-y-1 text-[12px]">
          {rows.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[62px_1fr] items-center gap-1">
              <dt className="text-[#5B6B7C]">{label}</dt>
              <dd className="min-w-0 truncate font-semibold text-[#141B2D]" title={value}>{value || <Blank w="w-2/3" />}</dd>
            </div>
          ))}
        </dl>
      </div>
      <FaceNote note={data.note} tone={data.tone} />
    </div>
  );
}

const DOC_ICONS = { aadhaar: Fingerprint, pan: IdCard, rc: Car, file: FileText } as const;

/**
 * One document side, like the reference: icon + title, the card art (or the photo), and a status
 * pill. Details on the art appear only once the file is added (the caller passes them then).
 */
export function PartnerDocCard({ title, icon, required, slot, face }: {
  title: string;
  icon: keyof typeof DOC_ICONS;
  required: boolean;
  slot: DocSlot;
  face?: DocFaceData;
}) {
  const Icon = DOC_ICONS[icon];
  return (
    <article className="flex flex-col rounded-[20px] border border-[#E3E8EE] bg-white p-4">
      <div className="mb-3 flex items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#EAF1FE] text-[#1E56D8]"><Icon size={19} /></span>
        <h3 className="min-w-0 flex-1 truncate text-[16px] font-medium text-[#191816]">{title}</h3>
        {!required && <span className="shrink-0 text-[11px] text-[#8A8B88]">Optional</span>}
      </div>
      <SlotBox slot={slot} art={face ? <DocFace data={face} /> : undefined} />
    </article>
  );
}

/** Sends an emoji in an arc from one place to a document slot, then makes the slot bounce. */
function flyEmoji(from: DOMRect, to: Element, emoji: string, delay: number) {
  const target = to.getBoundingClientRect();
  const span = document.createElement('span');
  span.textContent = emoji;
  span.setAttribute('aria-hidden', 'true');
  Object.assign(span.style, {
    position: 'fixed', left: `${from.left + from.width / 2 - 14}px`, top: `${from.top + from.height / 2 - 14}px`,
    fontSize: '28px', lineHeight: '28px', zIndex: '60', pointerEvents: 'none', opacity: '0',
  });
  document.body.appendChild(span);
  const dx = target.left + target.width / 2 - (from.left + from.width / 2);
  const dy = target.top + target.height / 2 - (from.top + from.height / 2);
  const lift = Math.min(160, Math.abs(dx) * 0.35 + 60);
  span.animate(
    [
      { transform: 'translate(0, 0) scale(0.6) rotate(0deg)', opacity: 0 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - lift}px) scale(1.25) rotate(-12deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.8) rotate(8deg)`, opacity: 0.2 },
    ],
    { duration: 900, delay, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)', fill: 'both' },
  ).finished.then(() => {
    span.remove();
    to.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
  }).catch(() => span.remove());
}

type DropItem = { id: number; file: File; guess: string; checking: boolean };

/**
 * "Drop all documents": `identify` reads the whole drop at once and each file it is sure of goes
 * straight to its card (its emoji flies there). Only files it could not tell wait in the tray
 * with one-click type chips, or can be dragged onto a card.
 */
export function BulkDocDrop({ options, onAssign, identify }: {
  options: DocOption[];
  onAssign: (items: { key: string; file: File }[]) => void;
  /** One option key per file ('' when unsure), in the order given. */
  identify?: (files: File[]) => Promise<string[]>;
}) {
  const [items, setItems] = useState<DropItem[]>([]);
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(1);
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const add = (list: FileList | null) => {
    const files = acceptFiles(Array.from(list || []));
    if (inputRef.current) inputRef.current.value = '';
    if (!files.length) return;
    const added = files.map(file => {
      const g = guessDocKey(file.name, options);
      return { id: nextId.current++, file, guess: g.sure ? g.key : '', checking: !!identify };
    });
    setItems(current => [...current, ...added]);
    if (!identify) return;
    identify(files)
      .catch(() => files.map(() => ''))
      .then(keys => {
        // After React has drawn the tray rows, so the emojis start from them.
        requestAnimationFrame(() => {
          added.forEach((item, i) => {
            const key = keys[i];
            if (key && optionsRef.current.some(o => o.key === key)) place(item, key, document.querySelector(`[data-tray-item="${item.id}"]`));
            else setItems(list => list.map(x => (x.id === item.id ? { ...x, checking: false } : x)));
          });
        });
      });
  };
  const drop = (id: number) => setItems(list => list.filter(i => i.id !== id));
  const place = (item: DropItem, key: string, from: Element | null) => {
    const rect = from?.getBoundingClientRect();
    onAssign([{ key, file: item.file }]);
    drop(item.id);
    if (!rect || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const emoji = optionsRef.current.find(o => o.key === key)?.emoji ?? '📄';
    // After React has drawn the file into its card.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const slot = document.querySelector(`[data-doc-slot="${key}"]`);
      if (slot) flyEmoji(rect, slot, emoji, 0);
    }));
  };
  const chips = options.filter(o => o.chip);
  const others = options.filter(o => !o.chip);
  return (
    <div className="rounded-[28px] border border-[#DFE7EF] bg-white p-4">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}
        onDragOver={e => { if (!e.dataTransfer.types.includes(TRAY_TYPE)) { e.preventDefault(); setOver(true); } }}
        onDragLeave={() => setOver(false)}
        onDrop={e => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}
        className={`flex cursor-pointer items-center gap-3 rounded-[18px] border-2 border-dashed px-4 py-3.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#01BED9] ${over ? 'border-[#01BED9] bg-[#E8FAFD]' : 'border-[#C5D0DB] bg-[#F7FAFD] hover:border-[#01BED9]'}`}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white shadow-sm"><UploadCloud size={19} className="text-[#01A3BA]" /></span>
        <span className="min-w-0">
          <span className="block text-[15px] font-medium text-[#191816]">Drop all documents</span>
          <span className="block text-[12px] text-[#696A67]">{identify ? 'We read each one and put it in its place' : 'or click to browse, then tag each one'}</span>
        </span>
        <input ref={inputRef} type="file" multiple className="hidden" accept="image/*,.pdf" onChange={e => add(e.target.files)} />
      </div>

      {items.length > 0 && (
        <ul className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-1">
          {items.map(item => (
            <li
              key={item.id}
              data-tray-item={item.id}
              draggable={!item.checking}
              onDragStart={e => {
                e.dataTransfer.setData(TRAY_TYPE, String(item.id));
                e.dataTransfer.effectAllowed = 'move';
                trayDrag = { file: item.file, done: () => drop(item.id) };
              }}
              onDragEnd={() => { setTimeout(() => { trayDrag = null; }, 0); }}
              className={`rounded-[16px] bg-[#F7F7F5] p-2.5 ${item.checking ? '' : 'cursor-grab active:cursor-grabbing'}`}
            >
              <div className="flex items-center gap-2.5">
                <Thumb file={item.file} className="h-11 w-11 shrink-0 rounded-[8px]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] text-[#696A67]" title={item.file.name}>{item.file.name}</p>
                  {item.checking
                    ? <p className="mt-0.5 flex items-center gap-1.5 text-[12px] font-medium text-[#0F2338]"><span className="h-3 w-3 animate-spin rounded-full border-2 border-[#01BED9] border-t-transparent" />Reading…</p>
                    : identify && <p className="mt-0.5 text-[12px] font-medium text-[#B54708]">Could not tell. What is this?</p>}
                </div>
                <button type="button" aria-label={`Remove ${item.file.name}`} onClick={() => drop(item.id)} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#696A67] hover:bg-white"><X size={14} /></button>
              </div>
              {!item.checking && <div className="mt-2 flex flex-wrap gap-1.5">
                {chips.map(o => (
                  <button
                    key={o.key}
                    type="button"
                    onClick={e => place(item, o.key, e.currentTarget.closest('li'))}
                    className={`h-7 rounded-full border px-2.5 text-[12px] font-medium transition ${
                      item.guess === o.key ? 'border-[#01BED9] bg-[#E8FAFD] text-[#0F2338]'
                        : o.done ? 'border-transparent bg-white/60 text-[#A3A4A1] hover:text-[#191816]'
                        : 'border-[#E3E5E8] bg-white text-[#191816] hover:border-[#01BED9]'
                    }`}
                  >{o.chip}{o.done && ' ✓'}</button>
                ))}
                {others.length > 0 && (
                  <select
                    aria-label={`Other type for ${item.file.name}`}
                    value=""
                    onChange={e => { if (e.target.value) place(item, e.target.value, e.currentTarget.closest('li')); }}
                    className="h-7 rounded-full border border-[#E3E5E8] bg-white px-2 text-[12px] text-[#191816]"
                  >
                    <option value="">Other…</option>
                    {others.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
                  </select>
                )}
              </div>}
            </li>
          ))}
        </ul>
      )}
      {items.length > 0 && <p className="mt-2 text-[11px] text-[#8A8B88]">Tap a type, or drag the file onto its card.</p>}
    </div>
  );
}

const emiOf = (amount: number, ratePa: number, months: number) => {
  if (!amount || !months) return 0;
  const r = ratePa / 12 / 100;
  return r ? (amount * r * (1 + r) ** months) / ((1 + r) ** months - 1) : amount / months;
};
const inr = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;

/** EMI calculator in a popup, filled with the picked offer. */
export function EmiCalculatorDialog({ open, onOpenChange, amount, rate, months }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  amount?: number;
  rate?: number;
  months?: number;
}) {
  const [values, setValues] = useState({ amount: '', rate: '', months: '' });
  useEffect(() => {
    if (open) setValues({ amount: amount ? String(Math.round(amount)) : '', rate: rate ? String(rate) : '', months: months ? String(months) : '' });
  }, [open, amount, rate, months]);
  const a = Number(values.amount) || 0;
  const r = Number(values.rate) || 0;
  const m = Number(values.months) || 0;
  const emi = emiOf(a, r, m);
  const field = (key: keyof typeof values, label: string, suffix: string) => (
    <label className="block">
      <span className="text-[13px] text-[#696A67]">{label}</span>
      <span className="mt-1 flex h-11 items-center rounded-[14px] border border-[#DFE7EF] bg-white px-3 focus-within:border-[#01BED9]">
        <input inputMode="decimal" value={values[key]} onChange={e => setValues(v => ({ ...v, [key]: e.target.value.replace(/[^\d.]/g, '') }))} className="min-w-0 flex-1 bg-transparent text-[15px] text-[#191816] outline-none" />
        <span className="text-[13px] text-[#696A67]">{suffix}</span>
      </span>
    </label>
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-[24px] p-6">
        <DialogHeader>
          <DialogTitle className="text-[22px] font-medium text-[#191816]">EMI calculator</DialogTitle>
          <DialogDescription>Filled with the selected lender's offer. Change any value to see the EMI.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {field('amount', 'Loan amount', '₹')}
          <div className="grid grid-cols-2 gap-3">
            {field('rate', 'Interest rate', '% p.a.')}
            {field('months', 'Tenure', 'months')}
          </div>
        </div>
        <div className="mt-2 rounded-[18px] bg-[#161514] p-4 text-white">
          <p className="text-[13px] text-white/70">Monthly EMI</p>
          <p className="text-[28px] font-medium tracking-[-0.5px]">{emi ? inr(emi) : '-'}</p>
          {emi > 0 && (
            <div className="mt-2 grid grid-cols-2 gap-2 text-[13px]">
              <p><span className="block text-white/60">Total interest</span>{inr(emi * m - a)}</p>
              <p><span className="block text-white/60">Total payable</span>{inr(emi * m)}</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Left box of the documents step: bulk drop on top, then the picked lender with the EMI popup. */
export function DocumentsAside({ drop, lender, onEmi, onChangeLender }: {
  drop: ReactNode;
  lender?: { name: string; logoUrl?: string | null; loanAmount?: string; roi?: string; tenure?: string; emi?: string };
  onEmi: () => void;
  onChangeLender: () => void;
}) {
  const color = useLenderColor(lender?.name, lender?.logoUrl) || '#01BED9';
  return (
    <aside className="max-md:hidden space-y-[14px] pb-24">
      {drop}
      <div className="rounded-[28px] border p-5" style={{ borderColor: `${color}40`, background: `linear-gradient(180deg, ${color}14, ${color}06)` }}>
        <p className="text-sm text-[#696A67]">Selected lender</p>
        {lender ? (
          <>
            <div className="mt-2 flex items-center gap-3">
              <span className="flex h-10 w-[58px] shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-white text-sm font-semibold shadow-sm" style={{ color }}>
                <LenderLogo name={lender.name} logoUrl={lender.logoUrl} className="h-full w-full object-contain p-1.5" fallbackClassName="" />
              </span>
              <h3 className="min-w-0 truncate text-[17px] font-medium text-[#191816]" title={lender.name}>{lender.name}</h3>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-[14px] bg-white/80 p-3 text-[13px]">
              {[['Loan amount', lender.loanAmount], ['Interest rate', lender.roi], ['Tenure', lender.tenure], ['EMI', lender.emi]].map(([label, value]) => (
                <p key={label} className="min-w-0"><span className="block text-[#696A67]">{label}</span><span className="block truncate font-medium text-[#191816]">{value || 'Not available'}</span></p>
              ))}
            </div>
          </>
        ) : <p className="mt-1 text-[15px] text-[#191816]">No lender picked yet.</p>}
        {/* Side by side when there is room; on a narrow column (tablet) each takes a full line instead of wrapping its text. */}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={onEmi} className="flex h-10 min-w-[140px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3 text-sm font-medium text-[#191816] hover:bg-[#F7F7F5]"><Calculator size={15} />EMI calculator</button>
          <button type="button" onClick={onChangeLender} className="h-10 min-w-[140px] flex-1 whitespace-nowrap rounded-full bg-white px-3 text-sm font-medium text-[#191816] hover:bg-[#F7F7F5]">{lender ? 'Change lender' : 'Pick a lender'}</button>
        </div>
      </div>
    </aside>
  );
}
