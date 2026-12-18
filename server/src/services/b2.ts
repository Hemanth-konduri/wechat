import { createHash, randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import {
  DeleteObjectCommand, GetBucketAclCommand, GetObjectCommand,
  PutObjectCommand, S3Client,
} from "@aws-sdk/client-s3";
import "../config/env";

export function b2Config(source: NodeJS.ProcessEnv) {
  const [key, secret, bucket, host, region] = [
    "B2_KEY_ID", "B2_APPLICATION_KEY", "B2_BUCKET_NAME", "B2_ENDPOINT", "B2_REGION"
  ].map(k => source[k]?.trim());
  if (![key, secret, bucket, host, region].some(Boolean)) return null;
  if (!key || !secret || !bucket || !host || !region)
    throw new Error("Incomplete B2 configuration. Set all five server-side B2 variables.");
  const endpoint = "https://s3." + region + ".backblazeb2.com";
  if (!/^[a-z0-9-]+$/.test(region) || host.replace(/^https:\/\//, "").replace(/\/$/, "") !== endpoint.slice(8))
    throw new Error("B2_ENDPOINT must be the Backblaze S3 host matching B2_REGION");
  const limit = Number(source.B2_MAX_BYTES || 9_000_000_000);
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error("Invalid B2_MAX_BYTES");
  return { bucket, endpoint, region, limit, credentials: { accessKeyId: key, secretAccessKey: secret } };
}

export type StoredObject = {
  object_key: string;
  version_id: string;
  byte_count: number;
  digest: Buffer;
};

export function digest(data: Buffer) {
  return createHash("sha256").update(data).digest();
}

export class B2Store {
  readonly client: S3Client;
  private verifiedUntil = 0;

  constructor(readonly config: NonNullable<ReturnType<typeof b2Config>>) {
    const { region, endpoint, credentials } = config;
    this.client = new S3Client({
      region, endpoint, credentials, forcePathStyle: true,
      requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED",
      maxAttempts: 1,
      requestHandler: { connectionTimeout: 10000, requestTimeout: 90000, throwOnRequestTimeout: true },
    });
  }

  async verifyPrivate() {
    if (Date.now() < this.verifiedUntil) return;
    const { Grants } = await this.client.send(new GetBucketAclCommand({ Bucket: this.config.bucket }));
    if (!Grants?.length || Grants.some(g => g.Grantee?.Type !== "CanonicalUser"))
      throw new Error("Breev requires a private B2 bucket");
    this.verifiedUntil = Date.now() + 300000;
  }

  async put(data: Buffer, kind: "media" | "letters" | "probe"): Promise<StoredObject> {
    await this.verifyPrivate();
    const key = "breev/" + kind + "/" + randomUUID() + ".bin";
    const sha = digest(data);
    const result = await this.client.send(new PutObjectCommand({
      Bucket: this.config.bucket, Key: key, Body: data,
      ContentType: "application/octet-stream", ContentLength: data.length,
      ContentMD5: createHash("md5").update(data).digest("base64"),
      ServerSideEncryption: "AES256", Metadata: { sha256: sha.toString("hex") },
    }));
    if (!result.VersionId) throw new Error("B2 did not return a version ID");
    return { object_key: key, version_id: result.VersionId, byte_count: data.length, digest: sha };
  }

  private target(row: StoredObject) {
    if (!/^breev\/(media|letters|probe)\/[0-9a-f-]{36}\.bin$/.test(row.object_key) || !row.version_id)
      throw new Error("Invalid Breev storage reference");
    return { Bucket: this.config.bucket, Key: row.object_key, VersionId: row.version_id };
  }

  async stream(row: StoredObject) {
    const response = await this.client.send(new GetObjectCommand(this.target(row)));
    if (!(response.Body instanceof Readable)) throw new Error("Missing B2 response body");
    if (response.ContentLength !== Number(row.byte_count) || response.Metadata?.sha256 !== row.digest.toString("hex")) {
      response.Body.destroy();
      throw new Error("B2 object metadata mismatch");
    }
    return response.Body;
  }

  async read(row: StoredObject) {
    const stream = await this.stream(row);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk);
    const data = Buffer.concat(chunks);
    if (!digest(data).equals(row.digest)) throw new Error("B2 object checksum mismatch");
    return data;
  }

  async remove(row: StoredObject) {
    // An unversioned B2 delete only hides the bytes.
    await this.client.send(new DeleteObjectCommand(this.target(row)));
  }
}

const config = b2Config(process.env);
export const b2 = config && new B2Store(config);
