import { useEffect, useState } from 'react';
import { Download, ExternalLink, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { DSA_FILE_EVENT, fetchDsaFileBlob, type DsaFileEventDetail } from '@/pages/dsa/dsaFiles';

// Mounted once in the app. Every openDsaFile() call (photos, Aadhaar / PAN images, business documents, signed
// agreement) opens here, inside the page: a new tab opened after a download is blocked by the browser as a pop-up.
export function DsaFileViewerHost() {
  const [file, setFile] = useState<DsaFileEventDetail | null>(null);
  const [blob, setBlob] = useState<{ url: string; type: string } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const onOpen = (e: Event) => {
      e.preventDefault();
      setFile((e as CustomEvent<DsaFileEventDetail>).detail);
    };
    window.addEventListener(DSA_FILE_EVENT, onOpen);
    return () => window.removeEventListener(DSA_FILE_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!file) return;
    let alive = true;
    let made = '';
    setBlob(null);
    setError('');
    fetchDsaFileBlob(file.id)
      .then((b) => { made = b.url; if (alive) setBlob(b); else URL.revokeObjectURL(b.url); })
      .catch((e) => { if (alive) setError(e?.message || 'Could not open the file'); });
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [file]);

  const title = file?.label || 'Document';
  const isImage = blob?.type.startsWith('image/');
  const ext = blob?.type === 'application/pdf' ? 'pdf' : (blob?.type.split('/')[1] || 'file');

  return (
    <Dialog open={!!file} onOpenChange={(o) => { if (!o) setFile(null); }}>
      <DialogContent overlayClassName="z-[1050]" className="z-[1050] flex h-[90vh] max-w-5xl flex-col gap-3 p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="capitalize">{title}</DialogTitle>
          <DialogDescription className="sr-only">Document from the DSA application</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto rounded-lg border border-border bg-muted/30">
          {error ? (
            <p className="p-6 text-sm text-red-600">{error}</p>
          ) : !blob ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
          ) : isImage ? (
            <img src={blob.url} alt={title} className="max-h-full max-w-full object-contain" />
          ) : (
            <iframe title={title} src={blob.url} className="h-full w-full" />
          )}
        </div>
        {blob && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs">
              <a href={blob.url} target="_blank" rel="noreferrer"><ExternalLink size={12} /> Open in new tab</a>
            </Button>
            <Button asChild size="sm" className="gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700">
              <a href={blob.url} download={`${title.replace(/[^\w.-]+/g, '_')}.${ext}`}><Download size={12} /> Download</a>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
