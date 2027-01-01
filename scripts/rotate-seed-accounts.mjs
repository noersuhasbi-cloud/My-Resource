#!/usr/bin/env node
/**
 * Safe Local Seed-Account Rotation Helper (pure Node ESM, zero extra deps).
 * Run LOCALLY on your laptop against BASE_URL (e.g. https://grocery-app-asmr.vercel.app).
 *
 * Required environment variables:
 *   BASE_URL             Target ERP URL (http:// or https://)
 *   OWNER_USER           Current Owner login identifier
 *   OWNER_PASS           Current Owner password
 *   ROTATION_CONFIG_PATH Path to local JSON file: { "accounts": [{ "id": "SYS-USR-01", "password": "...", "supervisorPin": "..." }] }
 *
 * Security guarantees:
 *   - NEVER prints passwords, PINs, tokens, or Authorization headers.
 *   - Verifies malformed JSON returns 400 and invalid password returns 401 before rotating.
 *   - Rotates SYS-USR-01..SYS-USR-14 FIRST and SYS-USR-00 LAST so the Owner JWT stays valid until the end.
 *   - Prints ONLY { id, status, requestId } per rotated account.
 */

import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = (process.env.BASE_URL || '').trim().replace(/\/+$/, '');
const OWNER_USER = (process.env.OWNER_USER || '').trim();
const OWNER_PASS = process.env.OWNER_PASS || '';
const ROTATION_CONFIG_PATH = (process.env.ROTATION_CONFIG_PATH || '').trim();

function fail(msg) {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

if (!BASE_URL) fail('BASE_URL is required (e.g. https://your-app.vercel.app).');
let parsedBase;
try {
  parsedBase = new URL(BASE_URL);
} catch {
  fail(`Invalid BASE_URL: ${BASE_URL}`);
}
if (parsedBase.protocol !== 'https:' && parsedBase.protocol !== 'http:') {
  fail(`Unsupported BASE_URL protocol: ${parsedBase.protocol}`);
}

if (!OWNER_USER || !OWNER_PASS) fail('OWNER_USER and OWNER_PASS are required.');
if (!ROTATION_CONFIG_PATH) fail('ROTATION_CONFIG_PATH is required.');

const resolvedConfigPath = path.resolve(ROTATION_CONFIG_PATH);
if (!fs.existsSync(resolvedConfigPath)) {
  fail(`ROTATION_CONFIG_PATH file not found: ${resolvedConfigPath}`);
}

let config;
try {
  config = JSON.parse(fs.readFileSync(resolvedConfigPath, 'utf8'));
} catch (err) {
  fail(`Failed to parse rotation config JSON: ${err?.message || err}`);
}

if (!config || !Array.isArray(config.accounts) || config.accounts.length === 0) {
  fail('Rotation config JSON must contain a non-empty "accounts" array.');
}

// Validate entries without printing any secret values
for (const acc of config.accounts) {
  if (!acc || typeof acc.id !== 'string' || !acc.id.trim()) {
    fail('Every account entry must have a non-empty string "id".');
  }
  if (typeof acc.password !== 'string' || acc.password.length < 8) {
    fail(`Account "${acc.id}" must supply a "password" string of at least 8 characters.`);
  }
  if (acc.supervisorPin !== undefined) {
    const pinStr = String(acc.supervisorPin).trim();
    if (!/^\d{4,8}$/.test(pinStr)) {
      fail(`Account "${acc.id}" supervisorPin must be 4-8 numeric digits.`);
    }
  }
}

async function request(method, urlPath, { token, body, rawBody } = {}) {
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  let payload;
  if (rawBody !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = rawBody;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE_URL}${urlPath}`, { method, headers, body: payload });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return {
    status: res.status,
    requestId: res.headers.get('x-request-id') || json?.requestId || null,
    json,
  };
}

function sortRotationOrder(accounts) {
  return [...accounts].sort((a, b) => {
    const idA = a.id.trim().toUpperCase();
    const idB = b.id.trim().toUpperCase();
    if (idA === 'SYS-USR-00' && idB !== 'SYS-USR-00') return 1;
    if (idB === 'SYS-USR-00' && idA !== 'SYS-USR-00') return -1;
    return idA.localeCompare(idB);
  });
}

async function main() {
  // Pre-flight guard 1: malformed JSON must return 400
  const malformedRes = await request('POST', '/api/auth/login', { rawBody: '{invalid-json' });
  if (malformedRes.status !== 400) {
    fail(`Pre-flight failed: malformed JSON returned HTTP ${malformedRes.status} (expected 400). Aborting rotation.`);
  }
  console.log(JSON.stringify({ check: 'malformed_json_guard', status: malformedRes.status, requestId: malformedRes.requestId }));

  // Pre-flight guard 2: invalid password must return 401
  const badAuthRes = await request('POST', '/api/auth/login', {
    body: { identifier: OWNER_USER, password: `INVALID_PREFLIGHT_${Date.now()}` },
  });
  if (badAuthRes.status !== 401) {
    fail(`Pre-flight failed: invalid password returned HTTP ${badAuthRes.status} (expected 401). Aborting rotation.`);
  }
  console.log(JSON.stringify({ check: 'invalid_password_guard', status: badAuthRes.status, requestId: badAuthRes.requestId }));

  // Login as Owner
  const loginRes = await request('POST', '/api/auth/login', {
    body: { identifier: OWNER_USER, password: OWNER_PASS },
  });
  if (loginRes.status !== 200 || !loginRes.json?.token) {
    fail(`Owner login failed (HTTP ${loginRes.status}, requestId=${loginRes.requestId}).`);
  }
  const token = loginRes.json.token;

  // Rotate SYS-USR-01..SYS-USR-14 first, SYS-USR-00 last
  const ordered = sortRotationOrder(config.accounts);
  let failures = 0;

  for (const acc of ordered) {
    const id = acc.id.trim();
    const patchBody = { password: acc.password };
    if (acc.supervisorPin !== undefined) {
      patchBody.supervisorPin = String(acc.supervisorPin).trim();
    }
    const r = await request('PATCH', `/api/admin/settings/users/${encodeURIComponent(id)}`, {
      token,
      body: patchBody,
    });
    console.log(JSON.stringify({ id, status: r.status, requestId: r.requestId }));
    if (r.status < 200 || r.status >= 300) {
      failures += 1;
    }
  }

  if (failures > 0) {
    console.error(`Rotation completed with ${failures} failure(s). Check requestId values above.`);
    process.exit(1);
  }
  console.log(`Rotation completed successfully for ${ordered.length} account(s).`);
}

main().catch((err) => {
  console.error(`Fatal rotation error: ${err?.message || err}`);
  process.exit(1);
});
