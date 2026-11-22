// Local-only file adapter test launcher. Never use this in a deployment.
import { ObjectStorageService, objectStorageClient } from '../server/replit_integrations/object_storage/objectStorage';
import { randomUUID } from 'node:crypto';
if (process.env.SECURITY_TEST_ALLOW !== '1' || process.env.LOCAL_DEMO !== '1' || !/review/.test(new URL(process.env.DATABASE_URL!).pathname)) throw new Error('Mock adapter is local disposable testing only');
ObjectStorageService.prototype.getObjectEntityUploadURL = async function(scope: string) {
  return `https://storage.googleapis.com/mock/private/uploads/${scope}/${randomUUID()}?mock=1`;
};
ObjectStorageService.prototype.getObjectEntityFile = async function(path: string) { return { name: path } as any; };
ObjectStorageService.prototype.downloadObject = async function(file: any, res: any) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Disposition', 'attachment');
  res.end('synthetic file');
};
(objectStorageClient as any).bucket = () => ({
  getFiles: async () => [[{ name: 'private/secretary/mock.txt', metadata: { size: '14' } }]],
  file: () => ({ exists: async () => [true], delete: async () => {} })
});
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: any, init: any) => {
  if (String(url) === 'http://127.0.0.1:1106/object-storage/signed-object-url') {
    return new Response(JSON.stringify({ signed_url: 'https://example.invalid/mock-bearer-url' }), { status: 200 });
  }
  return realFetch(url, init);
}) as any;
(globalThis as any).__dirname = process.cwd() + '/dist';
await import('../server/index');
