import path from 'node:path';
import type { ItemStatus, PeriodStatus, RoleCode, SubmissionStatus } from '../src/shared/types';

export function canAccessAdminArea(role: RoleCode): boolean {
  return role === 'super_admin' || role === 'admin' || role === 'operator';
}

export function canManageRoles(role: RoleCode): boolean {
  return role === 'super_admin';
}

export function canManageSettings(role: RoleCode): boolean {
  return role === 'super_admin' || role === 'admin';
}

export function canManageUsers(role: RoleCode): boolean {
  return role === 'super_admin' || role === 'admin';
}

export function canAssignRole(actorRole: RoleCode, targetRole: RoleCode): boolean {
  if (actorRole === 'super_admin') return true;
  if (actorRole === 'admin') {
    return targetRole === 'operator' || targetRole === 'media_partner';
  }
  return false;
}

export function canManageMediaPartners(role: RoleCode): boolean {
  return role === 'super_admin' || role === 'admin';
}

export function canManageCategories(role: RoleCode): boolean {
  return role === 'super_admin' || role === 'admin';
}

export function canManageLpjPeriods(role: RoleCode): boolean {
  return role === 'super_admin' || role === 'admin';
}

export function canGrantLatePermission(role: RoleCode): boolean {
  return role === 'super_admin' || role === 'admin';
}

export function canApproveOrRejectLpj(role: RoleCode): boolean {
  return role === 'super_admin' || role === 'admin';
}

export function canInspectOrNoteLpj(role: RoleCode): boolean {
  return role === 'super_admin' || role === 'admin' || role === 'operator';
}

export function canViewAllAuditLogs(role: RoleCode): boolean {
  return role === 'super_admin' || role === 'admin';
}

export function canAccessMediaPartnerResource(
  role: RoleCode,
  userMediaPartnerIds: number[],
  targetMediaPartnerId: number
): boolean {
  if (canAccessAdminArea(role)) return true;
  if (role === 'media_partner') {
    return userMediaPartnerIds.includes(targetMediaPartnerId);
  }
  return false;
}

export function canEditSubmissionDocuments(status: SubmissionStatus): boolean {
  return status === 'draft' || status === 'revision_required';
}

export interface SubmissionEligibilityInput {
  periodStatus: PeriodStatus;
  submissionStatus: SubmissionStatus;
  submissionStartAt: string;
  submissionDeadlineAt: string;
  latePermissionGranted: boolean;
  extendedDeadlineAt: string | null;
  now: Date;
  requiredItems: Array<{
    name: string;
    isRequired: boolean;
    versionCount: number;
  }>;
}

export interface SubmissionEligibilityResult {
  allowed: boolean;
  reason?: string;
}

export function evaluateSubmissionEligibility(
  input: SubmissionEligibilityInput
): SubmissionEligibilityResult {
  if (!canEditSubmissionDocuments(input.submissionStatus)) {
    return {
      allowed: false,
      reason:
        'Pengiriman LPJ sedang dalam proses pemeriksaan atau telah final. Perubahan hanya dapat dilakukan jika diminta revisi atau dibuka kembali oleh Admin.',
    };
  }

  const startMs = Date.parse(input.submissionStartAt);
  const deadlineMs = Date.parse(input.submissionDeadlineAt);
  const nowMs = input.now.getTime();

  if (input.periodStatus === 'draft' || input.periodStatus === 'scheduled') {
    return {
      allowed: false,
      reason: 'Periode LPJ belum dibuka untuk pengumpulan dokumen.',
    };
  }

  if (!Number.isNaN(startMs) && nowMs < startMs) {
    return {
      allowed: false,
      reason: 'Jadwal pengumpulan dokumen untuk periode ini belum dimulai.',
    };
  }

  const isPastRegularDeadline =
    input.periodStatus === 'closed' || (!Number.isNaN(deadlineMs) && nowMs > deadlineMs);

  if (isPastRegularDeadline) {
    if (!input.latePermissionGranted) {
      return {
        allowed: false,
        reason:
          'Batas waktu pengumpulan telah berakhir. Diperlukan izin keterlambatan dari Admin Diskominfosantik.',
      };
    }

    if (input.extendedDeadlineAt) {
      const extMs = Date.parse(input.extendedDeadlineAt);
      if (!Number.isNaN(extMs) && nowMs > extMs) {
        return {
          allowed: false,
          reason: 'Batas waktu perpanjangan izin keterlambatan telah berakhir.',
        };
      }
    }
  }

  const missingRequired = input.requiredItems.filter(
    (item) => item.isRequired && item.versionCount < 1
  );

  if (missingRequired.length > 0) {
    return {
      allowed: false,
      reason: `Dokumen wajib belum lengkap: ${missingRequired.map((i) => i.name).join(', ')}.`,
    };
  }

  return { allowed: true };
}

export function canApproveEntireSubmission(
  items: Array<{ isRequired: boolean; status: ItemStatus }>
): { allowed: boolean; reason?: string } {
  const unapprovedRequired = items.filter(
    (item) => item.isRequired && item.status !== 'approved'
  );
  if (unapprovedRequired.length > 0) {
    return {
      allowed: false,
      reason:
        'LPJ hanya dapat disetujui apabila seluruh dokumen persyaratan wajib telah berstatus disetujui.',
    };
  }
  return { allowed: true };
}

const MAGIC_BYTES: Record<string, (buf: Buffer) => boolean> = {
  pdf: (buf) => buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === '%PDF',
  png: (buf) =>
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47,
  jpg: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  jpeg: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  webp: (buf) =>
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP',
  docx: (buf) => buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04,
  xlsx: (buf) => buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04,
};

const EXT_TO_ALLOWED_MIMES: Record<string, string[]> = {
  pdf: ['application/pdf'],
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  webp: ['image/webp'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip'],
};

export interface FileValidationInput {
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  buffer: Buffer;
  allowedExtensionsCsv: string;
  maxSizeMb: number;
}

export function validateUploadedFile(
  input: FileValidationInput
): { valid: boolean; extension?: string; sanitizedName?: string; error?: string } {
  const maxBytes = input.maxSizeMb * 1024 * 1024;
  if (input.sizeBytes <= 0) {
    return { valid: false, error: 'File kosong tidak diperbolehkan.' };
  }
  if (input.sizeBytes > maxBytes) {
    return {
      valid: false,
      error: `Ukuran file melebihi batas maksimal ${input.maxSizeMb} MB.`,
    };
  }

  const baseName = path.basename(input.originalFilename).replace(/[^\w.\-\s()]/g, '_').trim();
  const ext = path.extname(baseName).replace('.', '').toLowerCase();

  const allowedExts = input.allowedExtensionsCsv
    .split(',')
    .map((s) => s.trim().toLowerCase().replace(/^\./, ''))
    .filter(Boolean);

  if (!ext || !allowedExts.includes(ext)) {
    return {
      valid: false,
      error: `Format file .${ext || '(tanpa ekstensi)'} tidak diizinkan. Format yang didukung: ${allowedExts.join(', ').toUpperCase()}.`,
    };
  }

  const allowedMimes = EXT_TO_ALLOWED_MIMES[ext];
  if (!allowedMimes || !allowedMimes.includes(input.mimeType.toLowerCase())) {
    return {
      valid: false,
      error: `Tipe MIME (${input.mimeType}) tidak sesuai dengan format .${ext.toUpperCase()}.`,
    };
  }

  const magicCheck = MAGIC_BYTES[ext];
  if (magicCheck && !magicCheck(input.buffer)) {
    return {
      valid: false,
      error: `Signature konten file tidak valid untuk format .${ext.toUpperCase()}. Pastikan file tidak rusak atau diubah ekstensinya.`,
    };
  }

  return {
    valid: true,
    extension: ext,
    sanitizedName: baseName.slice(0, 180),
  };
}

export function resolvePrivateFilePath(baseDir: string, relativeStoragePath: string): string {
  const normalizedBase = path.resolve(baseDir);
  const resolved = path.resolve(normalizedBase, relativeStoragePath);
  if (!resolved.startsWith(normalizedBase + path.sep)) {
    throw new Error('PATH_TRAVERSAL_BLOCKED');
  }
  return resolved;
}

const SENSITIVE_KEY_PATTERN = /(password|secret|token|cookie|authorization|apikey|api_key|private_key)/i;

export function sanitizeAuditMetadata(
  input: Record<string, unknown> | null | undefined
): Record<string, unknown> | null {
  if (!input) return null;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      continue;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      clean[key] = sanitizeAuditMetadata(value as Record<string, unknown>);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}
