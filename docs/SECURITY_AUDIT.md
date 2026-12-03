# Security Audit Report — Portal Media Partner Kota Palu

**Scope**: Full-stack web application (`server.ts`, `server/auth.ts`, `server/db.ts`, `server/policies.ts`, `server/middleware/authContext.ts`, `server/routes/v1.ts`, `src/services/api.ts`, `src/contexts/AuthContext.tsx`, and frontend pages).  
**Methodology**: Evidence-based static code inspection, unit test suite (`server/policies.test.ts`), dependency audit (`bun audit`), and live runtime browser + HTTP boundary testing against `http://localhost:3000`.  
**Classification Standard**:
- **`confirmed`**: Verified directly through source code inspection AND live execution/test proof.
- **`needs_validation`**: Cannot be fully executed in this container environment (e.g., external Cloudflare sandbox, production reverse-proxy TLS termination, production MySQL/Laravel runtime) — **no fabricated severity assigned**.
- **`rejected`**: Candidate threat vectors inspected and proven mitigated by active controls.

---

## 1. Trust Boundaries & Attack Surface

| Boundary | Components | Active Enforcement |
| --- | --- | --- |
| **Public Internet -> Portal Web** | `/`, `/media-partners`, `/media-partners/:slug`, `/about`, `/api/v1/public/*` | Read-only endpoints; inactive Media Partners (`is_active = 0`) excluded at SQL level (`WHERE mp.is_active = 1`). |
| **Browser -> Auth Layer** | `/api/auth/*` (Better Auth) | Public registration (`POST /api/auth/sign-up/email`) explicitly blocked with HTTP `403`. `HttpOnly` session cookies; zero tokens stored in `localStorage` or `sessionStorage`. |
| **Frontend / Client -> Business API** | `/api/v1/*` | Every protected route enforces `requireAuth` (verifying Better Auth JWT via `jose` against `/api/auth/jwks` EdDSA/Ed25519 keys, or active Better Auth server session). State-changing mutations verify `Origin` / `Referer` (`verifyMutationOrigin`) and apply per-IP rate limiting (`rateLimit`). |
| **Auth DB <-> Business DB** | `data/auth.sqlite` vs `data/portal_business.sqlite` | Separate database files mirroring the isolated `auth_db` / `business_db` architecture; linked strictly via `users.auth_user_id`. |
| **Multi-Tenant Media Partner Isolation** | `/api/v1/media/*` & `/api/v1/files/:fileId/download` | Every Media Partner query and file download enforces `canAccessMediaPartnerResource` using the authenticated user's linked `media_partner_id` from server state — never trusting client-supplied IDs. |
| **File Upload -> Private Storage** | `POST /api/v1/media/lpj-periods/:id/upload`, `storage/private/lpj/` | Stored completely outside `public/`; validated by extension allowlist, MIME allowlist, file-size ceiling, and magic-byte inspection; randomized UUID filenames; canonical path-traversal guard (`resolvePrivateFilePath`). |

---

## 2. Audit Findings

### A. Confirmed Safeguards & Verified Controls (`confirmed`)

1. **Public Self-Registration Disabled (`confirmed`)**
   - *Code*: `server.ts` intercepts `POST /api/auth/sign-up/email` before Better Auth handler and returns `403`.
   - *Runtime Proof*: `curl -X POST http://localhost:3000/api/auth/sign-up/email` returned HTTP `403`.
2. **One-Time First-Run Bootstrap Locking (`confirmed`)**
   - *Code*: `server/routes/v1.ts` (`POST /api/v1/auth/bootstrap`) refuses execution if any auth user already exists; no hardcoded passwords exist in source code or seed scripts.
   - *Runtime Proof*: First activation succeeded on `/login`; immediate second `POST /api/v1/auth/bootstrap` returned HTTP `403`.
3. **Cryptographic JWT Verification via Better Auth JWKS (`confirmed`)**
   - *Code*: `server/auth.ts` enables Better Auth `jwt()` and `bearer()` plugins with official `getMigrations` schema; `verifyBetterAuthJwt` verifies signatures via `jose` against `/api/auth/jwks`.
   - *Runtime Proof*: `GET /api/auth/jwks` returned an active EdDSA/Ed25519 public key (`kty: "OKP"`); calling `GET /api/v1/auth/me` with `Authorization: Bearer <token>` from `/api/auth/token` returned HTTP `200` with `auth_method: "jwt_jwks"`.
4. **Zero Credential/Token Exposure in Web Storage (`confirmed`)**
   - *Code*: `src/services/api.ts` keeps short-lived JWT in module memory only and relies on Better Auth `HttpOnly` cookies (`credentials: 'include'`).
   - *Runtime Proof*: Authenticated Playwright evaluation returned `localStorage.length === 0` and `sessionStorage.length === 0`.
5. **Role-Based Access Control (RBAC) Enforcement (`confirmed`)**
   - *Code*: `server/policies.ts` + `server/middleware/authContext.ts` (`requireAdminArea`, `requireRoles`) enforce all 4 roles (`super_admin`, `admin`, `operator`, `media_partner`) server-side.
   - *Runtime Proof*: Unauthenticated `GET /api/v1/admin/dashboard` returned `401`; authenticated `media_partner` calling `GET /api/v1/admin/users` returned `403`. Unit tests confirm `operator` cannot approve LPJ, grant late permission, or manage users/settings.
6. **Cross-Tenant IDOR Prevention (Submissions & Private Files) (`confirmed`)**
   - *Code*: `server/routes/v1.ts` checks `canAccessMediaPartnerResource` on every `/api/v1/media/submissions/:id` and `/api/v1/files/:fileId/download` request.
   - *Runtime Proof*: Media Partner A attempting `GET /api/v1/media/submissions/2` and `/3` received `403`; Media Partner B (`sekretariat.radar@media-palu.id`) attempting `GET /api/v1/files/1/download` (owned by Mercusuar Palu Online) received HTTP `403` (`"Akses file ditolak. Dokumen ini milik Media Partner lain."`); unauthenticated download returned `401`.
7. **Upload Spoofing & Magic-Byte Validation (`confirmed`)**
   - *Code*: `server/policies.ts` (`validateUploadedFile`) inspects binary headers (`%PDF-`, PNG, JPEG, ZIP/DOCX/XLSX) alongside extension, MIME type, and per-requirement max size.
   - *Runtime Proof*: Uploading plain text disguised as `spoofed.pdf` (`Content-Type: application/pdf`) returned HTTP `422` (`"Signature konten file tidak valid untuk format .PDF"`). Uploading a valid `%PDF-1.4` file succeeded (`v1`) and downloaded cleanly as `200 application/pdf`.
8. **Dependency Vulnerability Check (`confirmed`)**
   - *Runtime Proof*: `bun audit` completed with **0 vulnerabilities** across 289 resolved packages.
9. **Audit Log Sanitization (`confirmed`)**
   - *Code*: `server/policies.ts` (`sanitizeForAuditLog`) recursively redacts sensitive keys (`password`, `token`, `secret`, `authorization`, `cookie`, `jwt`, `session_token`) before writing to `activity_logs`.
   - *Unit Test Proof*: Covered in `server/policies.test.ts` (8/8 tests passing).

---

### B. Items Requiring External / Production Validation (`needs_validation`)

*Per audit rigor standards, no severity score is fabricated for items that cannot be executed inside this local container.*

1. **Cloudflare Sandbox / Edge WAF & DDoS Protection (`needs_validation`)**
   - External Cloudflare Workers/WAF/sandbox testing was not available in this container environment. Validate rate-limiting thresholds, WAF upload body limits, and proxy `X-Forwarded-For` trust (`app.set('trust proxy', 1)`) during staging deployment.
2. **Production TLS & Secure Cookie Flags (`needs_validation`)**
   - Local preview runs over HTTP on `localhost:3000`. In production behind HTTPS, confirm `NODE_ENV=production`, `BETTER_AUTH_URL=https://...`, HSTS headers, and `Secure` cookie attributes are active.
3. **Target Production MySQL + Laravel Runtime Equivalence (`needs_validation`)**
   - Because PHP, Composer, Laravel, and MySQL are not installed in this container, the live preview executes on Node.js + Express + Better Auth + isolated SQLite databases (`data/auth.sqlite` and `data/portal_business.sqlite`), while MySQL/Laravel architecture and OpenAPI contracts are documented in `docs/ARCHITECTURE.md`, `docs/DATABASE_ERD.md`, and `docs/API_CONTRACT.yaml`. Validate database connection pooling, InnoDB row locks (`SELECT ... FOR UPDATE`), and Laravel Policy bindings when deploying onto a PHP/MySQL host.
4. **High-Volume ClamAV / Antivirus Scanning on Uploaded Office/PDF Files (`needs_validation`)**
   - Magic-byte and MIME checks block disguised files, but macro/exploit payload scanning inside valid `.docx`/`.xlsx`/`.pdf` archives should be paired with an async AV scanner (e.g., ClamAV) in government production hosting.

---

### C. Rejected / Mitigated Candidate Risks (`rejected`)

1. **SQL Injection via Search, Filters, or Slugs (`rejected`)**
   - *Evidence*: Every SQL statement in `server/db.ts` and `server/routes/v1.ts` uses parameterized `?` placeholders via `node:sqlite` prepared statements (`db.prepare(...).get/all/run(...)`). Dynamic sort/filter fields are mapped from fixed allowlists.
2. **Path Traversal via Uploaded Filenames (`rejected`)**
   - *Evidence*: Stored file paths use server-generated UUID filenames inside `storage/private/lpj/<period>/<partner>/<item>/`, and downloads pass through `resolvePrivateFilePath` verifying `path.resolve` remains strictly inside `LPJ_STORAGE_ROOT`. Tested in `server/policies.test.ts`.
3. **Client-Side React XSS via Untrusted Media Descriptions or Review Notes (`rejected`)**
   - *Evidence*: Zero usage of `dangerouslySetInnerHTML`, `innerHTML`, or unsanitized HTML rendering across `src/`. All user-provided strings render through React text escaping; external links validate `http:` / `https:` schemes.
4. **Late LPJ Submission Bypass After Deadline (`rejected`)**
   - *Evidence*: `evaluateSubmissionEligibility` runs server-side on both upload and final submit endpoints, blocking uploads once `now > submission_deadline_at` unless `late_permission_granted === true` AND `now <= extended_deadline_at`. Covered by unit tests in `server/policies.test.ts`.

---

## 3. Regression Test Coverage

Automated policy verification lives in `server/policies.test.ts` (`npm test` / `npx tsx --test server/policies.test.ts`), asserting:
- RBAC matrix boundaries for `super_admin`, `admin`, `operator`, and `media_partner`
- Strict tenant ownership (`canAccessMediaPartnerResource`)
- Deadline & late-permission eligibility (`evaluateSubmissionEligibility`)
- Mandatory requirement approval gate (`canApproveEntireSubmission`)
- Revision/draft editability lock (`canEditSubmissionDocuments`)
- Magic-byte, extension, MIME, and file-size upload validation (`validateUploadedFile`)
- Path-traversal containment (`resolvePrivateFilePath`)
- Secret redaction in audit metadata (`sanitizeForAuditLog`)
