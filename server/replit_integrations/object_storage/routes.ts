import type { Express } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '../../db';
import { rlsMiddleware } from '../../middleware/rls';
import { storageEnabled } from '../../demoSafety';
import { ObjectStorageService, ObjectNotFoundError } from './objectStorage';

const safeId = /^[A-Za-z0-9_-]{1,100}$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function parseFileScope(path: string) {
  const match = /^\/objects\/uploads\/(tenant|user)\/([^/]+)\/([^/]+)$/.exec(path);
  if (!match || !safeId.test(match[2]) || !uuid.test(match[3])) return null;
  return { kind: match[1], id: match[2] };
}
export async function mayReadFile(path: string, session: any) {
  const scope = parseFileScope(path);
  if (!session?.userId || !scope) return false;
  const staff = !session.tenantId && (session.isSystemAdmin || ['admin', 'maintenance_manager'].includes(session.role));
  if (scope.kind === 'user') return staff || scope.id === session.userId;
  // Uses current request's non-owner RLS connection. Assigned engineers only
  // see assigned companies; tenant accounts see their own company only.
  const result = await db.execute(sql`select id from tenants where id = ${scope.id}`);
  return result.rows.length === 1;
}

export function registerObjectStorageRoutes(app: Express): void {
  const service = new ObjectStorageService();
  app.post('/api/uploads/request-url', storageEnabled, async (req, res) => {
    try {
      const s = req.session;
      if (!s?.userId) return res.status(401).json({ error: 'Authentication required' });
      if (s.role === 'client_viewer') return res.status(403).json({ error: 'Read-only account' });
      const { name, size, contentType, tenantId } = req.body;
      if (typeof name !== 'string' || !name || name.length > 200 || !Number.isSafeInteger(size) || size < 1 || size > 10 * 1024 * 1024 || typeof contentType !== 'string') {
        return res.status(400).json({ error: 'A file name, type and size up to 10 MB are required' });
      }
      const tenant = s.tenantId || tenantId;
      let scope: string;
      if (tenant) {
        if (typeof tenant !== 'string' || !safeId.test(tenant)) return res.status(400).json({ error: 'Invalid company' });
        const result = await db.execute(sql`select id from tenants where id = ${tenant}`);
        if (result.rows.length !== 1) return res.status(403).json({ error: 'Company access denied' });
        scope = `tenant/${tenant}`;
      } else {
        if (!safeId.test(s.userId)) return res.status(400).json({ error: 'Invalid user' });
        scope = `user/${s.userId}`;
      }
      const uploadURL = await service.getObjectEntityUploadURL(scope);
      const objectPath = service.normalizeObjectEntityPath(uploadURL);
      res.json({ uploadURL, objectPath, metadata: { name, size, contentType } });
    } catch {
      res.status(503).json({ error: 'File storage unavailable' });
    }
  });

  // This route is outside /api, so explicitly establish authentication and RLS.
  app.get('/objects/:objectPath(*)', rlsMiddleware, storageEnabled, async (req, res) => {
    try {
      if (!(await mayReadFile(req.path, req.session))) return res.status(403).json({ error: 'File access denied' });
      const file = await service.getObjectEntityFile(req.path);
      await service.downloadObject(file, res);
    } catch (error) {
      res.status(error instanceof ObjectNotFoundError ? 404 : 503).json({ error: 'File unavailable' });
    }
  });
}
