import React, { useRef, useState } from 'react';
import { Upload, Loader2 } from 'lucide-react';
import { uploadImage, UploadKind } from '../services/upload';

/** A link box with an "Upload" button beside it. Paste a link OR pick a photo – both fill the same value. */
export const ImageInput: React.FC<{
  value: string;
  onChange: (url: string) => void;
  kind: UploadKind;
  placeholder?: string;
  className?: string;
}> = ({ value, onChange, kind, placeholder, className = '' }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const pick = async (f?: File | null) => {
    if (!f) return;
    setBusy(true);
    setErr('');
    try {
      onChange(await uploadImage(f, kind));
    } catch (e: any) {
      setErr(e?.message || 'Upload failed.');
    }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <input className={className} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="shrink-0 px-3 rounded-xl bg-cyan-500/15 border border-cyan-400/50 text-cyan-300 text-[11px] font-bold flex items-center gap-1 active:scale-95 disabled:opacity-60"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
          {busy ? 'Uploading' : 'Upload'}
        </button>
      </div>
      {err && <p className="text-[10px] text-red-400">{err}</p>}
    </div>
  );
};
