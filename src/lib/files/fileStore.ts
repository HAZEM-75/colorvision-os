/** Browser side of Edge Function `files`. Shapes live here only: adjust when the function is final. */
import { callFunction } from '../rpc';

export type FileKind =
  'photo' | 'thumbnail' | 'proof' | 'preview' | 'logo' | 'document';

export type UploadRequest = {
  kind: FileKind;
  mime: string;
  size_bytes: number;
  name?: string;
  parent_file_id?: string;
};
export type UploadTicket = {
  file_id: string;
  upload_url: string;
  token?: string;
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
  requestUpload: (req) =>
    callFunction<UploadTicket>('files', { action: 'request_upload', ...req }),
  confirmUpload: async (file_id, sha256) =>
    (
      await callFunction<{ file: FileRow }>('files', {
        action: 'confirm_upload',
        file_id,
        sha256,
      })
    ).file,
  getSignedUrl: (file_id) =>
    callFunction<{ url: string; expires_in: number }>('files', {
      action: 'signed_url',
      file_id,
    }),
  archive: async (file_id, reason) => {
    await callFunction('files', { action: 'archive', file_id, reason });
  },
};
