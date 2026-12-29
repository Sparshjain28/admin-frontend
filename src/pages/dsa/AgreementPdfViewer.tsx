import { useEffect, useState } from 'react';
import { Download, ExternalLink, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { fetchAgreementPdfUrl } from '@/pages/dsa/dsaFiles';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appId: number | string;
  fileId?: number | string | null;
  title?: string;
  filename?: string;
  offline?: boolean; // signed on paper, not with Aadhaar eSign
};

// Shows the Channel Partner Agreement PDF inside the page (signed copy when fileId is given).
export function AgreementPdfViewer({ open, onOpenChange, appId, fileId, title = 'Channel Partner Agreement', filename = 'Channel_Partner_Agreement.pdf', offline = false }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    let alive = true;
    let made: string | null = null;
    setUrl(null);
    setError('');
    fetchAgreementPdfUrl(appId, fileId ?? undefined)
      .then((u) => { made = u; if (alive) setUrl(u); else URL.revokeObjectURL(u); })
      .catch((e) => { if (alive) setError(e?.message || 'Could not open the agreement'); });
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [open, appId, fileId]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent overlayClassName="z-[1050]" className="z-[1050] flex h-[90vh] max-w-5xl flex-col gap-3 p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{fileId ? (offline ? 'Scanned copy of the agreement signed on paper.' : 'Signed copy with the Aadhaar eSign stamp.') : 'Preview of the agreement with your details.'}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-hidden rounded-lg border border-border bg-muted/30">
          {error ? (
            <div className="flex h-full items-center justify-center p-6 text-sm text-red-600">{error}</div>
          ) : url ? (
            <iframe title={title} src={url} className="h-full w-full" />
          ) : (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading agreement…</div>
          )}
        </div>
        {url && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs">
              <a href={url} target="_blank" rel="noreferrer"><ExternalLink size={12} /> Open in new tab</a>
            </Button>
            <Button asChild size="sm" className="gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700">
              <a href={url} download={filename}><Download size={12} /> Download</a>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
