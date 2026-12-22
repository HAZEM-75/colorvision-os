import { useEffect, useState, type ReactNode } from 'react';
import { fileStore } from '../../lib/files/fileStore';
import { errorMessage } from '../../lib/errors';
import { Dialog } from '../Dialog';

const useUrl = (id: string | null | undefined) => {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!id) return;
    let live = true;
    fileStore
      .getSignedUrl(id)
      .then((r) => live && setUrl(r.url))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [id]);
  return url;
};

/** Thumbnail first (short-lived signed URL); a tap opens the full image. */
export function FileImage({
  fileId,
  thumbId,
  alt,
  contain,
}: {
  fileId: string;
  thumbId?: string | null;
  alt: string;
  /** Show the whole image (logos) instead of a square crop. */
  contain?: boolean;
}) {
  const thumb = useUrl(thumbId ?? fileId);
  const [open, setOpen] = useState(false);
  const full = useUrl(open ? fileId : null);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block w-full"
      >
        {thumb ? (
          <img
            src={thumb}
            alt={alt}
            className={`w-full rounded-ctl ${contain ? 'object-contain' : 'aspect-square object-cover'}`}
          />
        ) : (
          <span className="block aspect-square w-full animate-pulse rounded-ctl bg-brand-soft" />
        )}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={alt}>
        {full ? (
          <img
            src={full}
            alt={alt}
            className="max-h-[70vh] w-full object-contain"
          />
        ) : (
          <p>جاري التحميل...</p>
        )}
      </Dialog>
    </>
  );
}

/** Opens any file (PDF etc.) through a fresh signed URL. */
export function FileLink({
  fileId,
  children,
}: {
  fileId: string;
  children: ReactNode;
}) {
  const [err, setErr] = useState('');
  const go = async () => {
    try {
      const r = await fileStore.getSignedUrl(fileId);
      window.open(r.url, '_blank', 'noopener');
    } catch (e) {
      setErr(errorMessage(e));
    }
  };
  return (
    <>
      <button
        type="button"
        onClick={() => void go()}
        className="font-semibold text-brand underline"
      >
        {children}
      </button>
      {err && <span className="text-sm text-danger"> {err}</span>}
    </>
  );
}
