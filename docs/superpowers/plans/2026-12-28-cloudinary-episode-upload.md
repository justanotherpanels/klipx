# Cloudinary Episode Video Upload Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let admins upload MP4 episode videos to the configured Cloudinary account and save the returned URL in the existing episode URL field, while retaining manual stream URLs.

**Architecture:** The admin-only `/admin/episode/upload-signature` endpoint signs fixed MP4 upload parameters using the decrypted database secret. A shared browser helper uploads directly to Cloudinary and returns the validated `secure_url`; episode create/edit forms put that URL into their existing `url` input.

**Tech Stack:** Astro 7, TypeScript, Prisma 7, browser `fetch`/`FormData`, Node `crypto` and `node:test` (Node 25).

**Spec:** `docs/superpowers/specs/2026-12-28-cloudinary-episode-upload-design.md`

## Global Constraints

- The drama record has no video URL; its episodes store video URLs in `short_drama_episode.url`. Implement this on episode forms, not drama metadata forms.
- Read Cloudinary credentials from `cloudinary_config` and decrypt the API secret on the server.
- Never expose the API secret to the browser. Protect the signing endpoint with the existing admin middleware by putting it under `/admin/`.
- Do not require a schema change or a new Cloudinary SDK dependency.
- Upload MP4 files only. An uploaded Cloudinary URL is used as the episode URL; admins may still enter external MP4 or M3U8 URLs manually.

## Review Focus

- Missing Cloudinary configuration must return an explicit error without signing or leaking credentials; verify the endpoint's missing-config response and response body.
- An unauthenticated/non-admin request must be blocked by the existing middleware; verify `/admin/episode/upload-signature` remains under the protected `/admin/` path.
- An invalid MP4 selection must be rejected before the upload request; test a non-MP4 file.
- A Cloudinary error or malformed success response must reject the upload and not yield a URL; test both responses.
- An edit with no selected file must keep its current/manual URL; verify the input is only changed after a validated upload succeeds.

---

### Task 1: Add Cloudinary signature utility

**Files:**
- Create: `src/lib/cloudinary-signature.ts`
- Test: `tests/cloudinary-signature.test.ts`

**Interfaces:**
- Produces: `signCloudinaryParams(params: Readonly<Record<string, string>>, apiSecret: string): string`, a lowercase SHA-1 hex signature over non-empty params sorted by key, joined as `key=value&...` and suffixed with the secret.

- [ ] **Step 1: Write failing signature tests**

Test that reordered parameters produce `14513905b699da36d696e4d86aff61a80a9391da` for `{ allowed_formats: 'mp4', folder: 'short-drama-episodes', timestamp: '1700000000' }` with secret `test-secret`; test that an empty parameter is omitted and changing the secret changes the signature.

- [ ] **Step 2: Run the signature tests and verify they fail**

Run: `node --experimental-strip-types --test tests/cloudinary-signature.test.ts`
Expected: FAIL because the utility does not exist.

- [ ] **Step 3: Implement `signCloudinaryParams`**

Create the SHA-1 signature with Node's built-in `node:crypto`; sort keys deterministically and omit empty values.

- [ ] **Step 4: Run the signature tests**

Run: `node --experimental-strip-types --test tests/cloudinary-signature.test.ts`
Expected: PASS for ordering, empty-value omission, and secret sensitivity.

### Task 2: Add the protected signing endpoint

**Files:**
- Create: `src/pages/admin/episode/upload-signature.ts`
- Modify: `src/lib/cloudinary-signature.ts`
- Test: `tests/cloudinary-signature.test.ts`
- Use: `src/lib/secrets.ts`, `src/lib/prisma.ts`

**Interfaces:**
- Consumes: `signCloudinaryParams(params, apiSecret)` from Task 1.
- Produces: `buildCloudinaryUploadSignature(credentials, timestamp)` returns only the cloud name, API key, fixed folder/MP4 parameters, timestamp, and signature.
- Produces: `POST /admin/episode/upload-signature` returning JSON with `cloudName`, `apiKey`, `timestamp`, `folder`, `allowed_formats`, and `signature`; it never returns `api_secret`.

- [ ] **Step 1: Write a failing upload-signature payload test**

Test that the builder emits the fixed MP4/folder/timestamp signature and excludes `apiSecret` from its result.

- [ ] **Step 2: Run the payload test and verify it fails**

Run: `node --experimental-strip-types --test tests/cloudinary-signature.test.ts`
Expected: the new payload test fails because the builder does not exist; Task 1 signature tests remain green.

- [ ] **Step 3: Implement the payload builder and POST endpoint**

Add `buildCloudinaryUploadSignature(credentials: { cloudName: string; apiKey: string; apiSecret: string }, timestamp: string)` to `src/lib/cloudinary-signature.ts`. Then read the first `cloudinary_config` row ordered by `id`, decrypt `api_secret`, and call the builder with the server-fixed `folder: 'short-drama-episodes'`, `allowed_formats: 'mp4'`, and current Unix-seconds `timestamp`. Return a no-store JSON response. Return an explicit 503 JSON error when no configuration exists; do not include secrets or decrypted values in errors.

- [ ] **Step 4: Run signature tests and type-check the endpoint**

Run: `node --experimental-strip-types --test tests/cloudinary-signature.test.ts && npm run check`
Expected: all four signature/payload tests pass. `npm run check` reports no errors beyond the three pre-existing `RateLimitResult` errors in `src/pages/auth/login.astro`.

- [ ] **Step 5: Verify auth placement**

Confirm the route is under `/admin/episode/`, which the middleware protects for all admin requests.

### Task 3: Add MP4 upload to episode forms

**Files:**
- Create: `src/lib/cloudinary-episode-upload.ts`
- Create: `src/scripts/cloudinary-episode-upload.ts`
- Modify: `src/pages/admin/episode/create.astro`
- Modify: `src/pages/admin/episode/edit/[id].astro`
- Modify: `src/i18n/messages/admin-b.ts`
- Test: `tests/cloudinary-episode-upload.test.ts`

**Interfaces:**
- Consumes: The signing endpoint JSON from Task 2.
- Produces: `uploadEpisodeMp4(file: File, signature: CloudinaryUploadSignature, fetcher?: typeof fetch): Promise<string>` which resolves only to a validated Cloudinary `secure_url`, and a shared form initializer used by both episode pages.

- [ ] **Step 1: Write failing upload-helper tests**

Test that a valid MP4 produces the `secure_url` and sends the signed fields; a non-MP4 rejects before `fetch`; a non-2xx Cloudinary response and a successful response without a valid `secure_url` both reject.

- [ ] **Step 2: Run the upload-helper tests and verify they fail**

Run: `node --experimental-strip-types --test tests/cloudinary-episode-upload.test.ts`
Expected: FAIL because the upload helper does not exist.

- [ ] **Step 3: Implement the typed upload helper**

Use browser `FormData` to POST `file`, `api_key`, `timestamp`, `folder`, `allowed_formats`, and `signature` to `https://api.cloudinary.com/v1_1/{cloudName}/video/upload`. Do not accept any secret in the helper's inputs. Reject non-MP4 files, unsuccessful responses, and responses without a non-empty `secure_url`.

- [ ] **Step 4: Run the upload-helper tests**

Run: `node --experimental-strip-types --test tests/cloudinary-episode-upload.test.ts`
Expected: PASS for valid upload, MP4 validation, and Cloudinary/malformed-response errors.

- [ ] **Step 5: Wire the localized shared uploader into create/edit forms**

Add an optional `accept="video/mp4,.mp4"` picker and upload button next to the existing `url` field. Add upload/status text to the existing admin message catalog. On click, request a signature, upload the file, then set the existing URL input and episode type to `mp4`; show status/errors, and only change the URL after success. Keep manual URL entry unchanged; if no file is selected on edit, preserve its existing URL.

- [ ] **Step 6: Verify the complete change**

Run: `npm run check` and `npm run build` separately.
Expected: `npm run check` reports only the three recorded, unrelated `RateLimitResult` errors in `src/pages/auth/login.astro`; `npm run build` succeeds. Confirm neither browser script nor endpoint includes/returns the API secret.
