import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import hpp from 'hpp';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';

import { query } from './db.js';
import publicRoutes from './routes/public.js';
import adminAuthRoutes from './routes/adminAuth.js';
import adminCatalogRoutes from './routes/adminCatalog.js';
import adminOpsRoutes from './routes/adminOps.js';
import { ipAllowlistMiddleware, adminGateMiddleware } from './security/auth.js';
import { UPLOADS_DIR } from './security/upload.js';

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env') });

export function createApp() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', Number(process.env.TRUST_PROXY || 0));

  // Redirect HTTP -> HTTPS in production behind reverse proxy
  if (isProd) {
    app.use((req, res, next) => {
      if (!req.secure && req.get('x-forwarded-proto') !== 'https') {
        return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
      }
      return next();
    });
  }

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'https://thumb.wikimedia.org'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"]
      }
    },
    hsts: isProd ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false
  }));

  const allowedOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
  app.use(cors({
    origin: allowedOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token']
  }));

  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser(process.env.COOKIE_SECRET));
  app.use(hpp());

  app.use(rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false
  }));

  // Serve processed WebP uploads safely (never executed as scripts)
  app.use('/uploads', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=604800');
    next();
  }, express.static(UPLOADS_DIR, { fallthrough: true }));

  // Guessable admin paths always return 404
  app.use(['/admin', '/wp-admin', '/login', '/administrator', '/wp-login.php'], (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Health check endpoint for uptime / process monitors
  app.get('/api/health', async (_req, res) => {
    let db = 'disconnected';
    try {
      await query('SELECT 1');
      db = 'connected';
    } catch {
      db = 'disconnected';
    }
    res.status(db === 'connected' ? 200 : 503).json({
      ok: db === 'connected',
      db,
      uptime: Math.round(process.uptime())
    });
  });

  // Public storefront API
  app.use('/api', publicRoutes);

  // Hidden Admin API prefix
  const adminApiPrefix = process.env.ADMIN_API_PREFIX || '/api/ctrl-k9m4x7q2p8v1';
  app.use(
    adminApiPrefix,
    (_req, res, next) => {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      next();
    },
    ipAllowlistMiddleware,
    adminGateMiddleware,
    adminAuthRoutes,
    adminCatalogRoutes,
    adminOpsRoutes
  );

  // Production SPA static serving & deep-link fallback (when Express serves built frontend)
  const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../dist');
  const distIndex = path.join(distDir, 'index.html');
  if (isProd && fs.existsSync(distIndex)) {
    app.use(express.static(distDir, { maxAge: '7d', index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();
      return res.sendFile(distIndex);
    });
  }

  // 404 fallback
  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Generic error handler — never leak SQL or stack traces in production
  app.use((err, _req, res, _next) => {
    const requestId = crypto.randomBytes(6).toString('hex');
    console.error(`[${requestId}]`, err);
    const status = err.status || 500;
    const message = isProd ? 'An unexpected error occurred.' : (err.message || 'Server error');
    res.status(status).json({ error: message, requestId });
  });

  return app;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 4000);
  const app = createApp();
  app.listen(port, () => {
    console.log(`Annapurna Suppliers API listening on http://127.0.0.1:${port}`);
  });
}
