/** The one upload queue of the app: request -> PUT -> confirm, retried while the app is open. */
import { fileStore } from '../../lib/files/fileStore';
import { sha256Hex } from '../../lib/files/hash';
import { compressImage } from '../../lib/files/compress';
import { createQueue, idbStore, type QueueItem } from '../../lib/files/queue';

async function put(url: string, blob: Blob, mime: string) {
  const r = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': mime },
    body: blob,
  });
  // The URL works once: "already exists" on a retry means the bytes are there, go on to confirm.
  if (!r.ok && r.status !== 400 && r.status !== 409)
    throw new Error(`upload ${r.status}`);
}

async function sendThumb(parent: string, thumb: Blob) {
  try {
    const t = await fileStore.requestUpload({
      kind: 'thumbnail',
      mime: thumb.type,
      size_bytes: thumb.size,
      parent_file_id: parent,
    });
    await put(t.upload_url, thumb, thumb.type);
    await fileStore.confirmUpload(t.file_id, await sha256Hex(thumb));
  } catch {
    // shortcut: a lost thumbnail is not retried, the full image is shown instead.
  }
}

async function send(it: QueueItem) {
  const m = it.meta;
  if (!m) throw new Error('no upload ticket'); // items are only created by uploadFile
  await put(m.uploadUrl, it.blob, m.mime);
  await fileStore.confirmUpload(m.fileId, m.sha256);
  if (m.thumb) await sendThumb(m.fileId, m.thumb);
}

export const uploadQueue = createQueue(idbStore(), send);

/** Call once in the app shell: resumes pending uploads on start and when the network returns. */
export const startUploads = () => uploadQueue.start();

/**
 * Compress, hash, ask for a ticket and queue the bytes. Returns the file id at once:
 * the file may still be uploading (records can already point to it).
 * shortcut: needs a connection for the ticket; offline the pick fails with a network message.
 */
export async function uploadFile(
  file: File,
  kind: 'photo' | 'proof' | 'preview' | 'logo' | 'document',
) {
  const { main, thumb } = await compressImage(file);
  const mime = main.type || file.type;
  const sha256 = await sha256Hex(main);
  const t = await fileStore.requestUpload({
    kind,
    mime,
    size_bytes: main.size,
    name: file.name,
  });
  const item = await uploadQueue.add(main, kind, file.name, {
    fileId: t.file_id,
    uploadUrl: t.upload_url,
    mime,
    sha256,
    thumb: kind === 'photo' ? thumb : null,
  });
  void uploadQueue.run();
  return { fileId: t.file_id, queueId: item.id, name: file.name };
}
