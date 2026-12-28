# Cloudinary Episode Video Upload

## Intent

Allow admins to upload an episode video to the configured Cloudinary account from episode create/edit forms, then save Cloudinary's URL in the existing `short_drama_episode.url` field. Keep manual stream URL entry working.

## Scope and constraints

- The drama record has no video URL; its episodes store video URLs in `short_drama_episode.url`. Implement this on episode forms, not drama metadata forms.
- Read Cloudinary credentials from `cloudinary_config` and decrypt the API secret on the server.
- Never expose the API secret to the browser. Protect the signing endpoint with the existing admin middleware by putting it under `/admin/`.
- Do not require a schema change or a new Cloudinary SDK dependency.
- Upload MP4 files only. An uploaded Cloudinary URL is used as the episode URL; admins may still enter external MP4 or M3U8 URLs manually.

## Approaches

1. **Server-signed browser-direct upload (chosen):** an admin-only server endpoint signs fixed Cloudinary upload parameters, and the browser sends the video directly to Cloudinary. This keeps the secret private and avoids buffering large files through the app server.
2. **Proxy video through the app server:** simplest request flow, but consumes server bandwidth/memory and is constrained by hosting request limits.
3. **Unsigned Cloudinary preset:** avoids signing code but requires a public upload preset and is not appropriate when the request is to use stored API credentials.

## Behavior

- Add an optional MP4 file picker to episode create/edit forms. A successful upload fills the existing URL field; manual URLs remain available.
- On edit, leaving the file picker empty preserves the existing URL.
- Upload/signing failures are shown to the admin and must not silently produce or save a URL.
- The signing endpoint uses the configured cloud name, API key, and decrypted secret from the database, with upload parameters limited to this feature.
- The upload form accepts MP4 files only. Uploading a file selects the MP4 episode type; manually entered M3U8 URLs continue using the existing type selector.

## Verification

Add focused tests for signature parameter construction/verification and validate the Astro project with its existing check/build commands.
