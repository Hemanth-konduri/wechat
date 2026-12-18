# Breev media on Backblaze B2

Set B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET_NAME, B2_ENDPOINT and B2_REGION in the server environment on every backend that shares this database. The endpoint can be the bare S3 hostname copied from the dashboard or its HTTPS URL. Keep the bucket private. Use a bucket-scoped application key with read, write, bucket ACL read and file version delete permissions. Never put these variables into a mobile build or Vite configuration.

Use Node 22, install dependencies in server with npm ci, build with npm run build and run npm start. Check that all production variables are present before deploying. With all five variables absent the server uses its original disk and database storage for development. Partial configuration fails validation. Cloud upload failures never silently switch to disk. Use a separate database and bucket for disposable test environments.

## Operations

Run these commands in server with the corresponding database and storage environment.

- `npm run storage:usage` verifies the bucket ACL and reports indexed bytes, objects, pending deletes and the configured limit.
- `npm run storage:migrate` checks the local uploads directory and copies unexpired media and active legacy letter attachments. Run on the host that has the originals before discarding any local files. The command checks SHA-256 and size before copying local media, downloads and verifies each uploaded object, keeps the sources and skips indexed files. It reports missing sources separately. Re-uploading an avatar replaces its profile reference.
- `npm run storage:verify` downloads every linked version and checks its SHA-256. Full verification consumes bandwidth. Use it after migration.
- For deployments without dev dependencies, the same commands are available after building as `node dist/storageAdmin.js` with optional `--migrate` and `--verify` flags.

The server creates breev_objects on first use. Database access must allow that initial migration. This table maps object keys and immutable versions to media records or letter positions. Include it in database backups. Keep the bucket and database paired. Changing the bucket alone breaks existing references. Older deployments cannot read newly uploaded B2-only attachments.

B2_MAX_BYTES defaults to 9,000,000,000. The quota counts objects indexed by this database in this bucket, including pending deletes. It does not cap account-wide billing, downloads, requests, files created by other software or untracked versions after interrupted uploads. Check Backblaze's usage dashboard too. The API rejects an over-quota batch with HTTP 507. Individual upload and letter size limits still apply.

The app streams objects through its authenticated media route. No public URLs are required. Chat and letter attachment encryption stays on the client. Display icons are ordinary image files stored privately with server-side encryption. The cleanup worker retries version-specific deletes for expired and unlinked objects each minute. Local originals and legacy database copies are retained during migration. Do not enable a bucket-wide age limit because long-lived avatars and letters could be removed.
