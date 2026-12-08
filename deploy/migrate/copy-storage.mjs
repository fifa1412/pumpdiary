// Copy every Storage bucket and file from one Supabase project to another.
//
// Usage (from the repo root, so @supabase/supabase-js resolves):
//   SOURCE_URL=https://<ref>.supabase.co SOURCE_KEY=<service key> \
//   TARGET_URL=http://127.0.0.1:8000     TARGET_KEY=<service key> \
//   node deploy/migrate/copy-storage.mjs [--dry-run]
//
// Reach the target through an SSH tunnel (ssh -L 8000:127.0.0.1:8000 <host>),
// since the server only exposes the gateway on localhost.
// Files are uploaded with upsert, so the script can be re-run after a failure.
// Missing buckets are created with the source settings.

import { createClient } from "@supabase/supabase-js";

const dryRun = process.argv.includes("--dry-run");

function need(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`${name} is not set`);
    process.exit(1);
  }
  return value;
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const source = createClient(need("SOURCE_URL"), need("SOURCE_KEY"), opts);
const target = createClient(need("TARGET_URL"), need("TARGET_KEY"), opts);

async function listAll(client, bucket, prefix = "") {
  const files = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.storage
      .from(bucket)
      .list(prefix, { limit: pageSize, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`list ${bucket}/${prefix}: ${error.message}`);
    for (const item of data) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      // Folders come back without an id.
      if (item.id === null) files.push(...(await listAll(client, bucket, path)));
      else files.push({ path, mimetype: item.metadata?.mimetype });
    }
    if (data.length < pageSize) break;
  }
  return files;
}

async function ensureBucket(bucket) {
  const { data: existing } = await target.storage.getBucket(bucket.id);
  if (existing) return;
  console.log(`  creating bucket ${bucket.id}`);
  if (dryRun) return;
  const { error } = await target.storage.createBucket(bucket.id, {
    public: bucket.public,
    fileSizeLimit: bucket.file_size_limit ?? undefined,
    allowedMimeTypes: bucket.allowed_mime_types ?? undefined,
  });
  if (error) throw new Error(`create bucket ${bucket.id}: ${error.message}`);
}

const { data: buckets, error } = await source.storage.listBuckets();
if (error) throw new Error(`list buckets: ${error.message}`);

let copied = 0;
let failed = 0;
for (const bucket of buckets) {
  const files = await listAll(source, bucket.id);
  console.log(`${bucket.id}: ${files.length} files`);
  await ensureBucket(bucket);
  if (dryRun) continue;

  for (const file of files) {
    const { data: blob, error: downloadError } = await source.storage.from(bucket.id).download(file.path);
    if (downloadError) {
      failed++;
      console.error(`  download failed ${bucket.id}/${file.path}: ${downloadError.message}`);
      continue;
    }
    const { error: uploadError } = await target.storage.from(bucket.id).upload(file.path, blob, {
      upsert: true,
      contentType: file.mimetype ?? blob.type ?? undefined,
    });
    if (uploadError) {
      failed++;
      console.error(`  upload failed ${bucket.id}/${file.path}: ${uploadError.message}`);
      continue;
    }
    copied++;
    if (copied % 50 === 0) console.log(`  ${copied} files copied so far`);
  }
}

console.log(dryRun ? "Dry run finished." : `Copied ${copied} files, ${failed} failed.`);
process.exit(failed ? 1 : 0);
