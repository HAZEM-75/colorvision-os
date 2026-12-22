/** Originals of one project as a ZIP (QC photos). Streams with fflate, files stored as they are (already compressed). */
import { Zip, ZipPassThrough } from 'fflate';
import { supabase } from '../../lib/supabase';
import { fetchFileBlob, projectPhotos } from './data';

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};
const clean = (s: string) =>
  s
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim()
    .slice(0, 60) || 'x';

export async function projectOriginalsZip(
  projectId: string,
  o: {
    signal?: AbortSignal;
    onProgress?: (done: number, total: number) => void;
  },
): Promise<Blob> {
  const photos = await projectPhotos(projectId);
  const ids = [...new Set(photos.map((p) => String(p.file_id)))];
  const { data } = await supabase
    .from('files')
    .select('id,mime')
    .in('id', ids.slice(0, 1000));
  const mime = new Map((data ?? []).map((f) => [f.id, f.mime]));
  const parts: Uint8Array[] = [];
  const zip = new Zip((err, chunk) => {
    if (err) throw err;
    parts.push(chunk);
  });
  let done = 0;
  for (const p of photos) {
    if (o.signal?.aborted) throw new DOMException('cancel', 'AbortError');
    const fid = String(p.file_id);
    const ext = EXT[mime.get(fid) ?? ''] ?? 'bin';
    const f = new ZipPassThrough(
      `${clean(String(p.work_item))}/دورة ${p.cycle_no}/${clean(String(p.label ?? 'صورة'))}-${fid.slice(0, 8)}.${ext}`,
    );
    zip.add(f);
    f.push(
      new Uint8Array(await (await fetchFileBlob(fid)).arrayBuffer()),
      true,
    );
    o.onProgress?.(++done, photos.length);
  }
  zip.end();
  return new Blob(parts as BlobPart[], { type: 'application/zip' });
}
