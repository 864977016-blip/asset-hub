import "server-only";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { randomUUID } from "crypto";
import { Readable } from "node:stream";
import { constants } from "node:fs";
import { link, lstat, mkdir, open, readFile, realpath, statfs, unlink } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";

const unavailable = "NAS 图片目录不可用，请联系管理员。";
const full = "NAS 图片存储空间不足，请联系管理员。";
const uuidPart = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const nasKeyPattern = new RegExp(
 `^(?:nas-v1/(?:inspirations|shared|handbook|stores/${uuidPart}/assets)|stores/${uuidPart}/logo/nas-v1)/${uuidPart}\\.webp$`, "i"
);
export function isNasImageKey(key: string) {
 return key.startsWith("nas-v1/") || /^stores\/[^/]+\/logo\/nas-v1\//.test(key);
}
function missing(error: unknown) { return (error as NodeJS.ErrnoException)?.code === "ENOENT"; }
function storageError(error: unknown) {
 const code = (error as NodeJS.ErrnoException)?.code;
 if (code === "ENOSPC" || code === "EDQUOT") return new Error(full);
 if (error instanceof Error && (error.message === full || error.message === unavailable)) return error;
 return new Error(unavailable);
}
async function nasRoot() {
 const dir = process.env.FIREFLOAT_NAS_MEDIA_DIR;
 if (!dir || !isAbsolute(dir)) throw new Error(unavailable);
 try {
  const root = await realpath(dir);
  if (root !== resolve(dir) || !(await lstat(root)).isDirectory()) throw new Error(unavailable);
  if (process.platform==="linux") {
   const mounts=await readFile("/proc/self/mountinfo","utf8");
   if (!mounts.split("\n").some(line=>line.split(" ")[4]===root)) throw new Error(unavailable);
  }
  if (!(await lstat(join(root, ".firefloat-media-volume"))).isFile()) throw new Error(unavailable);
  return root;
 } catch (error) { throw storageError(error); }
}
async function requireSpace(root: string, bytes: number) {
 const disk = await statfs(root,{bigint:true});
 // Keep a small margin for filesystem metadata and in-flight uploads.
 if (disk.bavail * disk.bsize < BigInt(bytes) + BigInt(64 * 1024 * 1024)) throw new Error(full);
}
async function nasPath(root: string,key: string,create = false) {
 if (!nasKeyPattern.test(key)) throw new Error(unavailable);
 const segments = key.split("/");
 let dir = root;
 for (const segment of segments.slice(0,-1)) {
  dir = join(dir,segment);
  if(create) await mkdir(dir,{mode:0o700}).catch(error=>{if(error.code!=="EEXIST")throw error;});
  if (!(await lstat(dir)).isDirectory()) throw new Error(unavailable);
 }
 return join(dir,segments[segments.length-1]);
}
async function openNasImage(key: string) {
 const file = await nasPath(await nasRoot(),key);
 if (!(await lstat(file)).isFile()) throw new Error(unavailable);
 const handle = await open(file,constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
 try {
  const stat=await handle.stat();
  if(!stat.isFile()||!stat.size) throw new Error(unavailable);
  return handle;
 } catch(error) { await handle.close(); throw error; }
}
export async function assertStoredImageAvailable(key: string) {
 if(isNasImageKey(key)) await (await openNasImage(key)).close();
}
function imageKey(prefix:string,id:string) {
 const backend=process.env.FIREFLOAT_IMAGE_WRITE_BACKEND || "r2";
 if(backend==="r2")return `${prefix}/${id}.webp`;
 if(backend!=="nas")throw new Error(unavailable);
 const key=prefix.endsWith("/logo")?`${prefix}/nas-v1/${id}.webp`:`nas-v1/${prefix}/${id}.webp`;
 if(!nasKeyPattern.test(key))throw new Error(unavailable);
 return key;
}
async function prepareNasWrite(key:string,bytes:number) {
 if(!isNasImageKey(key))return;
 try { await requireSpace(await nasRoot(),bytes); }
 catch(error) { throw storageError(error); }
}
async function putImage(key:string,bytes:Buffer) {
 if(!isNasImageKey(key)){
  await client().send(new PutObjectCommand({Bucket:config().bucket,Key:key,Body:bytes,ContentType:"image/webp"}));
  return;
 }
 let tmp:string|undefined;
 try{
  const root=await nasRoot();
  await requireSpace(root,bytes.byteLength);
  const file=await nasPath(root,key,true);
  const staging=join(dirname(file),`.pending-${randomUUID()}`);
  const handle=await open(staging,"wx",0o600);
  tmp=staging;
  try { await handle.writeFile(bytes); await handle.sync(); }
  finally { await handle.close(); }
  // Publish only complete bytes. An existing key is never overwritten.
  await link(staging,file);
  if(process.platform==="linux"){
   const directory=await open(dirname(file),"r");
   try { await directory.sync(); } finally { await directory.close(); }
  }
 }catch(error){throw storageError(error);}
 finally{if(tmp)await unlink(tmp).catch(()=>{});}
}
const maxBytes = 20 * 1024 * 1024;
function config() { const required = ["R2_BUCKET_NAME", "R2_ENDPOINT", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"] as const; if (required.some(key => !process.env[key])) throw new Error("R2 存储未配置"); return { bucket: process.env.R2_BUCKET_NAME!, endpoint: process.env.R2_ENDPOINT!, accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! }; }
let sharedClient:S3Client|undefined;
function client(){if(sharedClient)return sharedClient;const c=config();return sharedClient=new S3Client({region:"auto",endpoint:c.endpoint,credentials:{accessKeyId:c.accessKeyId,secretAccessKey:c.secretAccessKey}});}
async function compressImage(file: File, mark?: (stage: "file-read" | "sharp" | "r2") => void) {
 if (!file.size || file.size > maxBytes) throw new Error("图片不能超过 20MB");
 const input = Buffer.from(await file.arrayBuffer());mark?.("file-read");
 let image;try { image = sharp(input, { failOn: "error" }).rotate(); } catch { throw new Error("无法识别图片文件"); }
 const meta = await image.metadata();if (!meta.width || !meta.height || !meta.format) throw new Error("无法识别图片文件");
 const output = await image.resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true }).webp({ quality: 83 }).toBuffer({ resolveWithObject: true });mark?.("sharp");
 return output;
}
export async function optimizeAndUploadImage(file: File, prefix: string, mark?: (stage: "file-read" | "sharp" | "r2") => void) {
 const output = await compressImage(file, mark);
 const key = imageKey(prefix,randomUUID());await putImage(key,output.data);mark?.("r2");
 return { key, mimeType: "image/webp", sizeBytes: output.data.byteLength, width: output.info.width, height: output.info.height, originalName: file.name || "image" };
}
export async function uploadCollectedImage(file: File, prefix: string, id: string, beforeUpload?: (image: { key:string; mimeType:string; sizeBytes:number; width:number; height:number; originalName:string }) => Promise<void>, mark?: (stage: "file-read" | "sharp" | "r2" | "r2-start") => void) {
 const output = await compressImage(file, mark);
 const key = imageKey(prefix,id);
 const image={ key, mimeType:"image/webp", sizeBytes:output.data.byteLength, width:output.info.width, height:output.info.height, originalName:file.name||"image" };
 await prepareNasWrite(key,output.data.byteLength);
 await beforeUpload?.(image);
 mark?.("r2-start");
 await putImage(key,output.data);
 mark?.("r2");
 return image;
}
export async function removeObject(key: string, options?: { uncommitted: boolean }) { if(isNasImageKey(key)){if(options?.uncommitted)return;const root=await nasRoot();try{const file=await nasPath(root,key);if(!(await lstat(file)).isFile())throw new Error(unavailable);await unlink(file);}catch(error){if(!missing(error))throw error;}return;} await client().send(new DeleteObjectCommand({ Bucket: config().bucket, Key: key })); }
export async function readObject(key:string,mark?:(stage:"r2-get"|"r2-body")=>void){if(isNasImageKey(key)){const handle=await openNasImage(key);try{mark?.("r2-get");const bytes=await handle.readFile();mark?.("r2-body");return {bytes,contentType:"image/webp"};}finally{await handle.close();}}const result=await client().send(new GetObjectCommand({Bucket:config().bucket,Key:key}));mark?.("r2-get");if(!result.Body)throw new Error("图片不存在");const bytes=await result.Body.transformToByteArray();mark?.("r2-body");return{bytes,contentType:result.ContentType||"image/webp"};}
export async function readObjectStream(key:string,mark?:()=>void){if(isNasImageKey(key)){const handle=await openNasImage(key);try{mark?.();return{body:Readable.toWeb(handle.createReadStream()),contentType:"image/webp"};}catch(error){await handle.close();throw error;}}const result=await client().send(new GetObjectCommand({Bucket:config().bucket,Key:key}));mark?.();if(!(result.Body instanceof Readable))throw new Error("图片不存在");return{body:Readable.toWeb(result.Body),contentType:result.ContentType||"image/webp"};}
