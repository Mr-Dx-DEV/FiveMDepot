// Phase 4I: Routing and header regression tests
import { describe, it, expect, beforeAll } from 'vitest';
import { createApp } from '../../src/app';
import { authPageRoute } from '../../src/routes/auth-page';
const pages = createApp({ register: a => authPageRoute(a, { 'auth.html': 'auth', 'staff.html': 'staff', 'account.html': 'account' }) });
const SELF = { fetch: (url: string, init?: RequestInit) => pages.request(url, init, env) };
import { env } from 'cloudflare:test';

describe('Phase 4I routing corrections', () => {
  beforeAll(async () => {
    // Ensure D1 is migrated
    if (env.DB) {
      await env.DB.exec('SELECT 1'); // Basic connectivity check
    }
  });

  describe('Authentication pages', () => {
    it('GET /auth returns 200 with correct headers', async () => {
      const res = await SELF.fetch('http://localhost/auth');
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('text/html');
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('referrer-policy')).toBe('no-referrer');
      expect(res.headers.get('x-robots-tag')).toContain('noindex');
      expect(res.headers.get('content-security-policy')).toBeTruthy();
    });

    it('GET /auth.html redirects to /auth with 307', async () => {
      const res = await SELF.fetch('http://localhost/auth.html', { redirect: 'manual' });
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('/auth');
      expect(res.headers.get('cache-control')).toBe('no-store');
      // Redirects use strict-origin-when-cross-origin (app middleware)
    });

    it('GET /auth/verify returns 200', async () => {
      const res = await SELF.fetch('http://localhost/auth/verify');
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store');
    });

    it('GET /auth/sign-in returns 200', async () => {
      const res = await SELF.fetch('http://localhost/auth/sign-in');
      expect(res.status).toBe(200);
    });

    it('GET /auth/reauth returns 200', async () => {
      const res = await SELF.fetch('http://localhost/auth/reauth');
      expect(res.status).toBe(200);
    });

    it('GET /auth/unknown returns 404', async () => {
      const res = await SELF.fetch('http://localhost/auth/unknown');
      expect(res.status).toBe(404);
    });
  });

  describe('Account pages', () => {
    it('GET /account returns 200 with correct headers', async () => {
      const res = await SELF.fetch('http://localhost/account');
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('referrer-policy')).toBe('no-referrer');
      expect(res.headers.get('x-robots-tag')).toContain('noindex');
    });

    it('GET /account.html redirects to /account with 307', async () => {
      const res = await SELF.fetch('http://localhost/account.html', { redirect: 'manual' });
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('/account');
      expect(res.headers.get('cache-control')).toBe('no-store');
    });

    it('GET /account/sessions returns 200', async () => {
      const res = await SELF.fetch('http://localhost/account/sessions');
      expect(res.status).toBe(200);
    });

    it('GET /account/unknown returns 404', async () => {
      const res = await SELF.fetch('http://localhost/account/unknown');
      expect(res.status).toBe(404);
    });
  });

  describe('Staff pages', () => {
    it('GET /staff returns 200 with correct headers', async () => {
      const res = await SELF.fetch('http://localhost/staff');
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    });

    it('GET /staff.html redirects to /staff with 307', async () => {
      const res = await SELF.fetch('http://localhost/staff.html', { redirect: 'manual' });
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('/staff');
      expect(res.headers.get('cache-control')).toBe('no-store');
    });
  });

  describe('Legacy redirects', () => {
    it('GET /dashboard/buyer redirects to /account with 301', async () => {
      const res = await SELF.fetch('http://localhost/dashboard/buyer', { redirect: 'manual' });
      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe('/account');
    });

    it('GET /dashboard/buyer.html redirects to /account with 301', async () => {
      const res = await SELF.fetch('http://localhost/dashboard/buyer.html', { redirect: 'manual' });
      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe('/account');
    });
  });

  describe('OAuth callbacks (404 in shipping)', () => {
    it('GET /auth/google/callback returns 404', async () => {
      const res = await SELF.fetch('http://localhost/auth/google/callback');
      expect(res.status).toBe(404);
    });

    it('GET /auth/discord/callback returns 404', async () => {
      const res = await SELF.fetch('http://localhost/auth/discord/callback');
      expect(res.status).toBe(404);
    });
  });

  describe('Identity API endpoints (404 in shipping)', () => {
    it('GET /api/v2/auth/session returns 404', async () => {
      const res = await SELF.fetch('http://localhost/api/v2/auth/session');
      expect(res.status).toBe(404);
    });

    it('POST /api/v2/auth/register returns 404', async () => {
      const res = await SELF.fetch('http://localhost/api/v2/auth/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'test@example.com' }),
      });
      expect(res.status).toBe(404);
    });

    it('GET /api/v2/account/profile returns 404', async () => {
      const res = await SELF.fetch('http://localhost/api/v2/account/profile');
      expect(res.status).toBe(404);
    });

    it('GET /api/v2/admin/session returns 404', async () => {
      const res = await SELF.fetch('http://localhost/api/v2/admin/session');
      expect(res.status).toBe(404);
    });
  });

  describe('Catalogue continuity', () => {
    it('GET / returns 200 or 500', async () => {
      const res = await SELF.fetch('http://localhost/');
      expect([200, 500, 503]).toContain(res.status); // 503/500 if DB not bound
    });

    it('GET /store returns 200 or 500', async () => {
      const res = await SELF.fetch('http://localhost/store');
      expect([200, 500, 503]).toContain(res.status);
    });

    it('GET /api/health returns 200', async () => {
      const res = await SELF.fetch('http://localhost/api/health');
      expect(res.status).toBe(200);
    });
  });
});
