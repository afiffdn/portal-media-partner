import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  canAccessAdminArea,
  canAccessMediaPartnerResource,
  canApproveEntireSubmission,
  canApproveOrRejectLpj,
  canAssignRole,
  canEditSubmissionDocuments,
  canManageRoles,
  evaluateSubmissionEligibility,
  resolvePrivateFilePath,
  sanitizeAuditMetadata,
  validateUploadedFile,
} from './policies';

test('RBAC: Super Admin vs Admin vs Operator vs Media Partner boundaries', () => {
  assert.equal(canAccessAdminArea('super_admin'), true);
  assert.equal(canAccessAdminArea('admin'), true);
  assert.equal(canAccessAdminArea('operator'), true);
  assert.equal(canAccessAdminArea('media_partner'), false);

  assert.equal(canManageRoles('super_admin'), true);
  assert.equal(canManageRoles('admin'), false);
  assert.equal(canManageRoles('operator'), false);

  assert.equal(canApproveOrRejectLpj('super_admin'), true);
  assert.equal(canApproveOrRejectLpj('admin'), true);
  assert.equal(canApproveOrRejectLpj('operator'), false);

  // Admin cannot assign Super Admin role
  assert.equal(canAssignRole('super_admin', 'super_admin'), true);
  assert.equal(canAssignRole('admin', 'super_admin'), false);
  assert.equal(canAssignRole('admin', 'operator'), true);
  assert.equal(canAssignRole('operator', 'media_partner'), false);
});

test('Tenant isolation: Media Partner can only access linked Media Partner IDs', () => {
  assert.equal(canAccessMediaPartnerResource('media_partner', [1, 3], 1), true);
  assert.equal(canAccessMediaPartnerResource('media_partner', [1, 3], 2), false);
  assert.equal(canAccessMediaPartnerResource('admin', [], 2), true);
});

test('Submission lock: prevents editing when submitted or under_review', () => {
  assert.equal(canEditSubmissionDocuments('draft'), true);
  assert.equal(canEditSubmissionDocuments('revision_required'), true);
  assert.equal(canEditSubmissionDocuments('submitted'), false);
  assert.equal(canEditSubmissionDocuments('under_review'), false);
  assert.equal(canEditSubmissionDocuments('approved'), false);
  assert.equal(canEditSubmissionDocuments('rejected'), false);
});

test('Submission eligibility: enforces required items, deadline, and explicit late permission', () => {
  const baseInput = {
    periodStatus: 'open' as const,
    submissionStatus: 'draft' as const,
    submissionStartAt: '2026-12-01T00:00:00Z',
    submissionDeadlineAt: '2026-12-31T23:59:59Z',
    latePermissionGranted: false,
    extendedDeadlineAt: null,
    now: new Date('2026-12-10T10:00:00Z'),
    requiredItems: [
      { name: 'Surat Pengantar', isRequired: true, versionCount: 1 },
      { name: 'Lampiran Opsional', isRequired: false, versionCount: 0 },
    ],
  };

  assert.equal(evaluateSubmissionEligibility(baseInput).allowed, true);

  // Missing required document -> blocked
  const missingDoc = evaluateSubmissionEligibility({
    ...baseInput,
    requiredItems: [{ name: 'Surat Pengantar', isRequired: true, versionCount: 0 }],
  });
  assert.equal(missingDoc.allowed, false);

  // Past deadline without late permission -> blocked
  const pastDeadline = evaluateSubmissionEligibility({
    ...baseInput,
    now: new Date('2027-01-05T10:00:00Z'),
  });
  assert.equal(pastDeadline.allowed, false);

  // Past deadline WITH explicit late permission & valid extended deadline -> allowed
  const withLatePerm = evaluateSubmissionEligibility({
    ...baseInput,
    now: new Date('2027-01-05T10:00:00Z'),
    latePermissionGranted: true,
    extendedDeadlineAt: '2027-01-10T23:59:59Z',
  });
  assert.equal(withLatePerm.allowed, true);
});

test('Submission approval: requires all mandatory items to be approved', () => {
  assert.equal(
    canApproveEntireSubmission([
      { isRequired: true, status: 'approved' },
      { isRequired: false, status: 'pending' },
    ]).allowed,
    true
  );

  assert.equal(
    canApproveEntireSubmission([
      { isRequired: true, status: 'approved' },
      { isRequired: true, status: 'uploaded' },
    ]).allowed,
    false
  );
});

test('File upload validation: checks magic bytes, MIME, extension, and size limit', () => {
  const validPdf = validateUploadedFile({
    originalFilename: 'surat-pengantar.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 1024,
    buffer: Buffer.from('%PDF-1.7 sample content'),
    allowedExtensionsCsv: 'pdf,png',
    maxSizeMb: 5,
  });
  assert.equal(validPdf.valid, true);

  // Spoofed extension (HTML renamed to .pdf) must be rejected by magic bytes
  const spoofedPdf = validateUploadedFile({
    originalFilename: 'malware.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 256,
    buffer: Buffer.from('<script>alert(1)</script>'),
    allowedExtensionsCsv: 'pdf',
    maxSizeMb: 5,
  });
  assert.equal(spoofedPdf.valid, false);
});

test('Path traversal protection blocks escaping private storage directory', () => {
  const base = path.resolve('/tmp/private-lpj');
  const safe = resolvePrivateFilePath(base, 'period_1/mp_2/file.pdf');
  assert.equal(safe.startsWith(base + path.sep), true);

  assert.throws(() => resolvePrivateFilePath(base, '../../etc/passwd'), /PATH_TRAVERSAL_BLOCKED/);
});

test('Audit metadata sanitizer strips passwords, secrets, and tokens', () => {
  const sanitized = sanitizeAuditMetadata({
    action: 'login',
    password: 'super-secret-value',
    accessToken: 'jwt-123',
    nested: { cookie: 'abc', count: 3 },
  });
  assert.deepEqual(sanitized, {
    action: 'login',
    nested: { count: 3 },
  });
});
