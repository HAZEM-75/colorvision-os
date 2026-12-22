/** Browser side of Edge Function `files`. Contract: docs/contracts/work-qc.md */
import { callFunction } from '../rpc';
import { functionsUrl } from '../supabase';

/** The function answers with a path on the Supabase host. An absolute URL of another provider passes through. */
const absolute = (url: string) => new URL(url, functionsUrl).href;

export type FileKind =
  'photo' | 'thumbnail' | 'proof' | 'preview' | 'logo' | 'document';

export type UploadRequest = {
  kind: FileKind;
  mime: string;
  size_bytes: number;
  name?: string;
  parent_file_id?: string;
};
/** PUT the bytes to `upload_url` with the same Content-Type as `mime`, then confirm. */
export type UploadTicket = {
  file_id: string;
  upload_url: string;
  /** Show a warning from 70% of the limit. Uploads stop at 90% (`storage_full`). */
  usage_level: 'ok' | 'warning' | 'stopped';
};
export type FileRow = {
  id: string;
  kind: FileKind;
  mime: string;
  size_bytes: number;
  state: 'pending' | 'confirmed' | 'archived';
};

export interface FileStore {
  requestUpload(req: UploadRequest): Promise<UploadTicket>;
  confirmUpload(fileId: string, sha256: string): Promise<FileRow>;
  getSignedUrl(fileId: string): Promise<{ url: string; expires_in: number }>;
  archive(fileId: string, reason: string): Promise<void>;
}

export const fileStore: FileStore = {
  requestUpload: async (req) => {
    const ticket = await callFunction<UploadTicket>('files', {
      action: 'request_upload',
      ...req,
    });
    return { ...ticket, upload_url: absolute(ticket.upload_url) };
  },
  confirmUpload: async (file_id, sha256) =>
    (
      await callFunction<{ file: FileRow }>('files', {
        action: 'confirm_upload',
        file_id,
        sha256,
      })
    ).file,
  getSignedUrl: async (file_id) => {
    const res = await callFunction<{ url: string; expires_in: number }>(
      'files',
      { action: 'signed_url', file_id },
    );
    return { ...res, url: absolute(res.url) };
  },
  archive: async (file_id, reason) => {
    await callFunction('files', { action: 'archive', file_id, reason });
  },
};
