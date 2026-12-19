import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_GAS_ACTIONS = new Set([
  'ping',
  'login',
  'resetPassword',
  'bootstrap',
  'uploadPhoto',
  'addRAExpenditure',
  'updateProject',
  'softDelete',
  'restore',
  'submitUpdateRequest',
  'reviewUpdateRequest',
  'updateGPAllotment',
  'saveEmployee',
]);

function isValidGasExecUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      /^\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

function isAllowedRedirectUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'script.google.com' ||
        parsed.hostname === 'script.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

async function postToGasFollowingSafeRedirects(
  targetUrl: string,
  payload: unknown
): Promise<{ status: number; text: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 50000);

  try {
    let currentUrl = targetUrl;
    let method: 'POST' | 'GET' = 'POST';
    let body: string | undefined = JSON.stringify(payload);

    for (let hop = 0; hop < 4; hop++) {
      const response = await fetch(currentUrl, {
        method,
        headers:
          method === 'POST'
            ? { 'Content-Type': 'text/plain;charset=utf-8' }
            : undefined,
        body: method === 'POST' ? body : undefined,
        redirect: 'manual',
        signal: controller.signal,
      });

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get('location')
      ) {
        const nextLocation = new URL(
          response.headers.get('location') as string,
          currentUrl
        ).toString();
        if (!isAllowedRedirectUrl(nextLocation)) {
          throw new Error('Blocked unexpected redirect host from Apps Script endpoint.');
        }
        currentUrl = nextLocation;
        // Google Apps Script 302 redirects POST -> GET on script.googleusercontent.com
        method = 'GET';
        body = undefined;
        continue;
      }

      const text = await response.text();
      return { status: response.status, text };
    }

    throw new Error('Too many redirects from Google Apps Script endpoint.');
  } finally {
    clearTimeout(timeout);
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(express.json({ limit: '6mb' }));

  app.get('/api/gas-config', (_req: Request, res: Response) => {
    const envUrl = String(process.env.GAS_WEB_APP_URL || '').trim();
    const valid = isValidGasExecUrl(envUrl);
    res.json({
      configured: valid,
      defaultUrl: valid ? envUrl : '',
    });
  });

  app.post('/api/gas', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        gasUrl?: unknown;
        action?: unknown;
        payload?: unknown;
      };

      const envUrl = String(process.env.GAS_WEB_APP_URL || '').trim();
      const candidateUrl =
        typeof body.gasUrl === 'string' && body.gasUrl.trim()
          ? body.gasUrl.trim()
          : envUrl;

      if (!candidateUrl || !isValidGasExecUrl(candidateUrl)) {
        res.status(400).json({
          success: false,
          message:
            'Please provide a valid Google Apps Script Web App URL ending in /exec.',
        });
        return;
      }

      const action = typeof body.action === 'string' ? body.action.trim() : '';
      if (!ALLOWED_GAS_ACTIONS.has(action)) {
        res.status(400).json({
          success: false,
          message: 'Unsupported sync action requested.',
        });
        return;
      }

      const result = await postToGasFollowingSafeRedirects(candidateUrl, {
        action,
        payload: body.payload ?? {},
      });

      const trimmed = result.text.trim();
      if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
        res.status(502).json({
          success: false,
          message:
            'Your Apps Script returned an HTML page instead of JSON. Make sure you added doPost(e) to Code.gs, created a New Version deployment, and set "Who has access" to "Anyone".',
        });
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        res.status(502).json({
          success: false,
          message:
            'Could not parse JSON response from Google Apps Script. Verify the doPost(e) bridge snippet is deployed.',
        });
        return;
      }

      res.status(result.status >= 400 ? 502 : 200).json(parsed);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.name === 'AbortError'
            ? 'Request to Google Apps Script timed out. Try Fast Mobile compression.'
            : err.message
          : 'Unexpected sync proxy error.';
      res.status(500).json({ success: false, message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ARNAB Portal server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
