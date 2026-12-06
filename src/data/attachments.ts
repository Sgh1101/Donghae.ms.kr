/**
 * 공지·가정통신문 첨부 (PDF·HWP·HWPX)
 *
 * 폼에는 파일 바이트를 넣지 않고, 고른 파일의 주소·이름·크기만 둔다.
 * 글을 저장한 뒤 school-attachments 버킷에 올리고, 상세 화면은 120초 서명 주소로 연다.
 * 버킷(0016)이 없으면 앱은 죽지 않고 한국어 안내만 보여 준다.
 */

import { Linking } from 'react-native';

import { requireSupabase } from '../lib/supabase';
import type { NoticeAttachment } from '../types';

export const SCHOOL_ATTACHMENT_BUCKET = 'school-attachments';
export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
export const ATTACHMENT_URL_SECONDS = 120;

export const HWP_OPEN_NOTE = '한글(HWP·HWPX) 파일은 앱 안에서 미리보기가 안 되고, 기기에 설치된 한글 앱에서 열려요.';

export interface PickedSchoolFile {
  uri: string;
  name: string;
  size: number;
  mime: string;
}

export interface StoredSchoolFile {
  id: string;
  name: string;
  format: 'PDF' | 'HWP';
  sizeLabel: string;
  path: string;
}

export function parsePickedAttachment(raw: string | undefined | null): PickedSchoolFile | null {
  if (!raw || !raw.startsWith('{')) return null;
  try {
    const value = JSON.parse(raw) as Partial<PickedSchoolFile>;
    if (typeof value.uri !== 'string' || typeof value.name !== 'string' || value.uri.length === 0) return null;
    return {
      uri: value.uri,
      name: value.name,
      size: typeof value.size === 'number' && value.size >= 0 ? value.size : 0,
      mime: typeof value.mime === 'string' ? value.mime : '',
    };
  } catch {
    return null;
  }
}

export function serializePickedAttachment(file: PickedSchoolFile): string {
  return JSON.stringify({ uri: file.uri, name: file.name, size: file.size, mime: file.mime });
}

export function attachmentExtension(name: string): 'pdf' | 'hwp' | 'hwpx' | null {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf' || ext === 'hwp' || ext === 'hwpx') return ext;
  return null;
}

export function contentTypeForName(name: string): string | null {
  const ext = attachmentExtension(name);
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'hwp') return 'application/x-hwp';
  if (ext === 'hwpx') return 'application/vnd.hancom.hwpx';
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function safeFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? 'file';
  const cleaned = base.replace(/[^\w.\-가-힣]/g, '_').replace(/_+/g, '_').slice(0, 80);
  return cleaned.length > 0 ? cleaned : 'file';
}

function storageFailure(error: unknown, action: 'upload' | 'open'): Error {
  const raw = error instanceof Error ? error.message : String((error as { message?: string } | null)?.message ?? '');
  const lower = raw.toLowerCase();
  if (lower.includes('bucket') || lower.includes('not found') || lower.includes('404')) {
    return new Error(
      action === 'upload'
        ? '첨부 저장소가 아직 없어요. 0016을 적용한 뒤에 파일을 올릴 수 있어요.'
        : '첨부 저장소가 아직 없어요. 0016을 적용한 뒤에 파일을 열 수 있어요.',
    );
  }
  if (lower.includes('payload too large') || lower.includes('413') || lower.includes('file size') || lower.includes('maximum')) {
    return new Error('파일은 20MB 이하여야 해요.');
  }
  if (lower.includes('mime') || lower.includes('content type')) {
    return new Error('PDF, HWP, HWPX 파일만 올릴 수 있어요.');
  }
  if (lower.includes('row-level security') || lower.includes('permission') || lower.includes('42501') || lower.includes('unauthorized')) {
    return new Error('이 학교 폴더의 파일을 다룰 권한이 없어요. 승인된 교사인지 확인해 주세요.');
  }
  return new Error(action === 'upload' ? '파일을 올리지 못했어요. 잠시 뒤에 다시 시도해 주세요.' : '파일을 열지 못했어요. 잠시 뒤에 다시 시도해 주세요.');
}

export async function uploadSchoolFile(input: {
  schoolId: string;
  kind: 'notices' | 'newsletters';
  rowId: string;
  file: PickedSchoolFile;
}): Promise<StoredSchoolFile> {
  const ext = attachmentExtension(input.file.name);
  const contentType = contentTypeForName(input.file.name);
  if (!ext || !contentType) {
    throw new Error('PDF, HWP, HWPX 파일만 올릴 수 있어요.');
  }
  if (input.file.size > MAX_ATTACHMENT_BYTES) {
    throw new Error('파일은 20MB 이하여야 해요.');
  }

  let bytes: Uint8Array;
  try {
    const response = await fetch(input.file.uri);
    if (!response.ok) throw new Error('read failed');
    bytes = new Uint8Array(await response.arrayBuffer());
  } catch {
    throw new Error('고른 파일을 읽지 못했어요. 다시 골라 주세요.');
  }
  if (bytes.byteLength > MAX_ATTACHMENT_BYTES) {
    throw new Error('파일은 20MB 이하여야 해요.');
  }

  const path = `${input.schoolId}/${input.kind}/${input.rowId}/${Date.now()}-${safeFileName(input.file.name)}`;
  const client = requireSupabase();
  const { error } = await client.storage.from(SCHOOL_ATTACHMENT_BUCKET).upload(path, bytes, {
    contentType,
    upsert: false,
  });
  if (error) throw storageFailure(error, 'upload');

  return {
    id: path,
    name: input.file.name.split(/[/\\]/).pop() || input.file.name,
    format: ext === 'pdf' ? 'PDF' : 'HWP',
    sizeLabel: formatBytes(bytes.byteLength),
    path,
  };
}

/** 경로가 있으면 서명 주소로 연다. 없으면 샘플 첨부로 보고 'sample'을 돌려준다. */
export async function openSchoolAttachment(attachment: Pick<NoticeAttachment, 'path'>): Promise<'sample' | 'opened'> {
  if (!attachment.path) return 'sample';
  const client = requireSupabase();
  const signed = await client.storage.from(SCHOOL_ATTACHMENT_BUCKET).createSignedUrl(attachment.path, ATTACHMENT_URL_SECONDS);
  if (signed.error || !signed.data?.signedUrl) throw storageFailure(signed.error ?? new Error('signed url'), 'open');
  try {
    await Linking.openURL(signed.data.signedUrl);
  } catch {
    throw new Error('파일 주소를 열지 못했어요. 잠시 뒤에 다시 시도해 주세요.');
  }
  return 'opened';
}
