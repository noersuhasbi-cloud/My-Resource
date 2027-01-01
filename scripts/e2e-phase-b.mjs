import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';
const ARTIFACTS_DIR = path.resolve(process.cwd(), 'e2e-artifacts');
const OWNER_IDENTIFIER = process.env.E2E_OWNER_USER || 'owner';
const OWNER_PASSWORD = process.env.E2E_OWNER_PASS || 'Groce@2026';

// Minimal valid 1x1 PNG (RGBA) for testing photo upload + canvas compression
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** @typedef {{ scenarioId: string; method: string; url: string; status: number; body: string }} HttpErrorRecord */
/** @typedef {{ id: string; title: string; status: 'PASS' | 'FAIL'; consoleErrors: string[]; pageErrors: string[]; httpErrors: HttpErrorRecord[]; http5xx: HttpErrorRecord[]; note: string }} ScenarioResult */

/** @type {ScenarioResult[]} */
const results = [];
const globalConsoleErrors = [];
const globalPageErrors = [];
/** @type {HttpErrorRecord[]} */
const globalHttpErrors = [];
/** @type {HttpErrorRecord[]} */
const globalHttp5xx = [];
/** @type {Promise<void>[]} */
const pendingHttpBodyReads = [];
let currentScenario = null;

function formatHttpErrorRecord(rec, includeScenario = false) {
  const prefix = includeScenario && rec.scenarioId ? `[${rec.scenarioId}] ` : '';
  const bodyPart = rec.body ? ` | body: ${rec.body}` : '';
  return `${prefix}${rec.method} ${rec.url} ${rec.status}${bodyPart}`;
}

function attachListeners(page) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      globalConsoleErrors.push(text);
      if (currentScenario) currentScenario.consoleErrors.push(text);
    }
  });
  page.on('pageerror', (err) => {
    const text = err?.message || String(err);
    globalPageErrors.push(text);
    if (currentScenario) currentScenario.pageErrors.push(text);
  });
  page.on('response', (res) => {
    const status = res.status();
    if (status >= 400) {
      /** @type {HttpErrorRecord} */
      const rec = {
        scenarioId: currentScenario ? currentScenario.id : 'GLOBAL',
        method: res.request().method(),
        url: res.url(),
        status,
        body: '',
      };
      globalHttpErrors.push(rec);
      if (currentScenario) currentScenario.httpErrors.push(rec);
      if (status >= 500) {
        globalHttp5xx.push(rec);
        if (currentScenario) currentScenario.http5xx.push(rec);
      }

      const readBodyPromise = res
        .text()
        .then((raw) => {
          const compact = String(raw || '').replace(/\s+/g, ' ').trim();
          rec.body = compact.length > 300 ? `${compact.slice(0, 297)}...` : compact;
        })
        .catch(() => {
          // Ignore body read errors (e.g. redirects, aborted requests, closed context)
        });
      pendingHttpBodyReads.push(readBodyPromise);
    }
  });
}

async function fillNumericInput(page, locator, rawValue) {
  await locator.scrollIntoViewIfNeeded();
  await locator.click();
  // CurrencyIdrInput / QuantityInput selects text on focus via requestAnimationFrame
  await page.waitForTimeout(80);
  await locator.press('ControlOrMeta+a');
  await locator.press('Backspace');
  await page.waitForTimeout(40);
  await locator.type(String(rawValue), { delay: 20 });
  await locator.blur();
  await page.waitForTimeout(80);
}

async function dismissOpenModalsAndBackdrops(page) {
  for (let i = 0; i < 4; i++) {
    const overlay = page
      .locator(
        '[data-testid="manual-import-modal"], [data-testid="receive-goods-modal"], [role="dialog"], [role="menu"], div.fixed.inset-0'
      )
      .first();
    if (!(await overlay.isVisible().catch(() => false))) break;

    const closeBtn = overlay
      .locator(
        'button:has-text("Close & Clear"), button:has-text("Tutup & Kosongkan"), button[aria-label="Tutup"], button[aria-label="Close"], button:has-text("Batal"), button:has-text("Cancel"), button:has-text("Tutup"), button:has-text("Close")'
      )
      .first();

    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click({ force: true }).catch(() => {});
      await page.waitForTimeout(150);
      continue;
    }

    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(150);

    // If still visible and overlay itself is a backdrop, click corner or break if no close control
    if (await overlay.isVisible().catch(() => false)) {
      await overlay.click({ position: { x: 8, y: 8 }, force: true }).catch(() => {});
      await page.waitForTimeout(150);
    }
  }
}

async function ensureSidebarReadyForNavigation(page) {
  // Close any lingering modal, dialog, dropdown menu, or z-[100] backdrop before navigating sidebar
  await dismissOpenModalsAndBackdrops(page);

  // Ensure desktop sidebar is expanded so sidebar-accordion-trigger-* buttons render (not compact rail)
  const sidebarAside = page.locator('[data-testid="admin-sidebar-desktop"]');
  if (await sidebarAside.isVisible().catch(() => false)) {
    const collapsed = await sidebarAside.getAttribute('data-collapsed');
    if (collapsed === 'true') {
      const toggleBtn = page.locator('[data-testid="sidebar-collapse-toggle"]');
      await toggleBtn.waitFor({ state: 'visible', timeout: 10000 });
      await toggleBtn.click();
      await page.waitForFunction(
        () => document.querySelector('[data-testid="admin-sidebar-desktop"]')?.getAttribute('data-collapsed') === 'false',
        { timeout: 10000 }
      );
      await page.waitForTimeout(150);
    }
  }

  // Ensure Quick Menu Search is empty so accordion groups render instead of search results
  const menuSearch = page.locator('[data-testid="sidebar-menu-search"]');
  if (await menuSearch.isVisible().catch(() => false)) {
    const currentSearch = await menuSearch.inputValue().catch(() => '');
    if (currentSearch.trim().length > 0) {
      await menuSearch.fill('');
      await page.waitForTimeout(150);
    }
  }
}

async function navigateSidebar(page, groupId, itemId) {
  await ensureSidebarReadyForNavigation(page);

  const itemLocator = page.locator(`[data-testid="sidebar-nav-item-${itemId}"]`);
  if (!(await itemLocator.isVisible().catch(() => false))) {
    const trigger = page.locator(`[data-testid="sidebar-accordion-trigger-${groupId}"]`);
    await trigger.waitFor({ state: 'visible', timeout: 15000 });
    await trigger.click();
    await page.waitForTimeout(150);
  }
  await itemLocator.waitFor({ state: 'visible', timeout: 15000 });
  await itemLocator.click();
  await page.waitForTimeout(500);
}

async function ensureLoggedIn(page) {
  const headerVisible = await page
    .locator('[data-testid="erp-top-header"]')
    .isVisible()
    .catch(() => false);
  if (headerVisible) return;

  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.locator('#admin-login-identifier').waitFor({ state: 'visible', timeout: 20000 });
  await page.locator('#admin-login-identifier').fill(OWNER_IDENTIFIER);
  await page.locator('#admin-login-password').fill(OWNER_PASSWORD);
  await Promise.all([
    page.waitForResponse(
      (res) => res.url().includes('/api/auth/login') || res.url().includes('/api/admin/auth/login'),
      { timeout: 20000 }
    ),
    page.locator('button[type="submit"]').click(),
  ]);
  await page.locator('[data-testid="erp-top-header"]').waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(800);
}

async function checkViewportLayout(page, label) {
  const audit = await page.evaluate(() => {
    const doc = document.documentElement;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const overflowX = doc.scrollWidth > doc.clientWidth;

    const header = document.querySelector('[data-testid="erp-top-header"]');
    const headerRect = header ? header.getBoundingClientRect() : null;

    const signOutBtn = document.querySelector('[data-testid="header-signout-btn"]');
    const signOutRect = signOutBtn ? signOutBtn.getBoundingClientRect() : null;
    const signOutClipped =
      !signOutRect ||
      signOutRect.width === 0 ||
      signOutRect.height === 0 ||
      signOutRect.left < 0 ||
      signOutRect.right > vw + 1 ||
      signOutRect.top < 0 ||
      signOutRect.bottom > vh + 1;

    // Check right-side header controls for overlap or multi-row wrapping
    let headerOverlap = false;
    if (header) {
      const rightControls = Array.from(header.querySelectorAll('button, select')).filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      for (let i = 0; i < rightControls.length; i++) {
        const a = rightControls[i].getBoundingClientRect();
        if (a.right > vw + 1 || a.bottom > (headerRect?.bottom || 60) + 4) {
          headerOverlap = true;
        }
        for (let j = i + 1; j < rightControls.length; j++) {
          const b = rightControls[j].getBoundingClientRect();
          if (rightControls[i].contains(rightControls[j]) || rightControls[j].contains(rightControls[i])) continue;
          const xOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const yOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (xOverlap > 2 && yOverlap > 2) {
            headerOverlap = true;
          }
        }
      }
    }

    return {
      vw,
      vh,
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      overflowX,
      headerHeight: headerRect ? Math.round(headerRect.height) : null,
      headerOverlap,
      signOutClipped,
      signOutRect: signOutRect
        ? { left: Math.round(signOutRect.left), right: Math.round(signOutRect.right), width: Math.round(signOutRect.width) }
        : null,
    };
  });

  if (audit.overflowX) {
    throw new Error(`[${label}] Horizontal overflow detected: scrollWidth=${audit.scrollWidth} > clientWidth=${audit.clientWidth}`);
  }
  if (audit.headerHeight && audit.headerHeight > 64) {
    throw new Error(`[${label}] Header wrapped/too tall: height=${audit.headerHeight}px`);
  }
  if (audit.headerOverlap) {
    throw new Error(`[${label}] Header controls overlapped or exceeded viewport`);
  }
  if (audit.signOutClipped) {
    throw new Error(`[${label}] Sign Out button clipped or missing: ${JSON.stringify(audit.signOutRect)}`);
  }
  return audit;
}

async function assertInViewport(page, selector, label) {
  const el = page.locator(selector).first();
  await el.waitFor({ state: 'visible', timeout: 10000 });
  const box = await el.boundingBox();
  const vp = page.viewportSize();
  if (!box || !vp) throw new Error(`[${label}] Could not measure ${selector}`);
  if (box.x < -1 || box.y < -1 || box.x + box.width > vp.width + 2 || box.y + box.height > vp.height + 2) {
    throw new Error(
      `[${label}] Element ${selector} clipped outside viewport ${vp.width}x${vp.height}: ${JSON.stringify(box)}`
    );
  }
  return box;
}

async function runScenario(id, title, page, fn) {
  /** @type {ScenarioResult} */
  const record = {
    id,
    title,
    status: 'PASS',
    consoleErrors: [],
    pageErrors: [],
    httpErrors: [],
    http5xx: [],
    note: '',
  };
  currentScenario = record;
  console.log(`\n=== Running ${id}: ${title} ===`);
  try {
    const note = await fn();
    record.note = note || 'OK';
    console.log(`[PASS] ${id}: ${record.note}`);
  } catch (err) {
    record.status = 'FAIL';
    record.note = err?.message || String(err);
    console.error(`[FAIL] ${id}: ${record.note}`);
    try {
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, `FAIL-${id}.png`), fullPage: false });
    } catch {}
  } finally {
    await dismissOpenModalsAndBackdrops(page).catch(() => {});
    if (pendingHttpBodyReads.length > 0) {
      await Promise.allSettled(pendingHttpBodyReads.splice(0, pendingHttpBodyReads.length));
    }
    currentScenario = null;
    results.push(record);
  }
}

await fs.mkdir(ARTIFACTS_DIR, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
const page = await context.newPage();
attachListeners(page);

let createdManualSku = `SKU-E2E-${Date.now().toString().slice(-5)}`;
let baselineMetrics = null;

try {
  // ---------------------------------------------------------------------------
  // UI-01: Login Owner & Responsive Layout Audit (1366x768 & 1280x720)
  // ---------------------------------------------------------------------------
  await runScenario('UI-01', 'Login Owner & Layout Audit (1366x768 & 1280x720)', page, async () => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await ensureLoggedIn(page);

    // Capture baseline health/valuation before test mutations
    baselineMetrics = await page.evaluate(async () => {
      const [h, inv] = await Promise.all([
        fetch('/api/admin/system/health', { credentials: 'include' }).then((r) => r.json()).catch(() => null),
        fetch('/api/admin/inventory', { credentials: 'include' }).then((r) => r.json()).catch(() => null),
      ]);
      return { health: h, invMetrics: inv?.metrics || null };
    });

    const audit1366 = await checkViewportLayout(page, '1366x768');
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'UI-01-1366x768.png'), fullPage: false });

    // Switch to 1280x720 and audit header, More dropdown, FEFO popover, and Sign Out
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(400);
    const audit1280 = await checkViewportLayout(page, '1280x720');

    // Open Inventory -> verify More ▾ dropdown not clipped
    await navigateSidebar(page, 'warehouse', 'inventory');
    await checkViewportLayout(page, '1280x720-inventory');

    const invMoreBtn = page.locator('[data-testid="inv-more-tabs-btn"]');
    if (await invMoreBtn.isVisible().catch(() => false)) {
      await invMoreBtn.click();
      await assertInViewport(page, '[data-testid="inv-more-tabs-menu"]', '1280x720-inv-more');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
    }

    // Open FEFO Heatmap -> click a slot -> verify FEFO rack popover not clipped
    const fefoHeatmapTab = page.locator('[data-testid="inv-tab-fefo-heatmap"]');
    await fefoHeatmapTab.waitFor({ state: 'visible', timeout: 10000 });
    await fefoHeatmapTab.click();
    await page.waitForTimeout(700);

    const rackSlotBtn = page.locator('button:has-text("pcs")').first();
    await rackSlotBtn.waitFor({ state: 'visible', timeout: 15000 });
    await rackSlotBtn.click();
    await assertInViewport(page, '[data-testid="fefo-slot-popover"]', '1280x720-fefo-popover');
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'UI-01-1280x720.png'), fullPage: false });

    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    // Restore 1366x768 for subsequent functional flows
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.waitForTimeout(200);

    return `1366x768 & 1280x720 zero overflow, header=${audit1280.headerHeight}px, More▾ & FEFO popover in-bounds, SignOut ok`;
  });

  // ---------------------------------------------------------------------------
  // UI-02: Settings & Modular Inventory
  // ---------------------------------------------------------------------------
  await runScenario('UI-02', 'Settings & Modular Inventory Toggle', page, async () => {
    await ensureLoggedIn(page);
    await navigateSidebar(page, 'system', 'system_settings');

    await page.locator('[data-testid="inventory-submodules-panel"]').waitFor({ state: 'visible', timeout: 15000 });
    const repackToggle = page.locator('[data-testid="inv-submodule-toggle-repacking"]');
    await repackToggle.waitFor({ state: 'visible', timeout: 10000 });

    const initialChecked = await repackToggle.getAttribute('aria-checked');
    // Toggle off (if initially true)
    await repackToggle.click();
    const afterToggle = await repackToggle.getAttribute('aria-checked');
    if (afterToggle === initialChecked) {
      throw new Error('Repacking toggle aria-checked did not change on click');
    }

    const saveBtn = page.locator('button:has-text("Simpan Pengaturan"), button:has-text("Save Settings")').first();
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/admin/system-settings') && r.status() < 400, { timeout: 15000 }),
      saveBtn.click(),
    ]);
    await page.waitForTimeout(500);

    // Verify effect in Inventory UI (repack tab hidden when disabled)
    await navigateSidebar(page, 'warehouse', 'inventory');
    const invMoreBtn = page.locator('[data-testid="inv-more-tabs-btn"]');
    if (await invMoreBtn.isVisible().catch(() => false)) {
      await invMoreBtn.click();
      await page.waitForTimeout(200);
      const repackMenuVisible = await page.locator('[data-testid="inv-tab-repack"]').isVisible().catch(() => false);
      if (afterToggle === 'false' && repackMenuVisible) {
        throw new Error('Repacking tab still visible in Inventory More menu after disabling');
      }
      await page.keyboard.press('Escape');
    }

    // Restore original state (enabled) and verify persisted
    await navigateSidebar(page, 'system', 'system_settings');
    await repackToggle.waitFor({ state: 'visible', timeout: 10000 });
    await repackToggle.click();
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/admin/system-settings') && r.status() < 400, { timeout: 15000 }),
      saveBtn.click(),
    ]);
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'UI-02-settings-modular-inventory.png'), fullPage: false });

    return `Toggled repacking (${initialChecked} -> ${afterToggle} -> ${initialChecked}), persisted via API & verified Inventory UI`;
  });

  // ---------------------------------------------------------------------------
  // UI-03: Manual Item Entry + Numeric Inputs + Photo + Multi-UOM
  // ---------------------------------------------------------------------------
  await runScenario('UI-03', 'Manual Item Entry + NumericInputs + Photo + Multi-UOM', page, async () => {
    await ensureLoggedIn(page);
    await navigateSidebar(page, 'warehouse', 'inventory');

    // Open Stock Adjustment & Import tab (either inside More menu or top-level)
    const directAdjTab = page.locator('[data-testid="inv-tab-stock-adjustment"]');
    if (await directAdjTab.isVisible().catch(() => false)) {
      await directAdjTab.click();
    } else {
      await page.locator('[data-testid="inv-more-tabs-btn"]').click();
      await page.locator('[data-testid="inv-tab-stock-adjustment"]').waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('[data-testid="inv-tab-stock-adjustment"]').click();
    }
    await page.waitForTimeout(400);

    await page.locator('[data-testid="open-manual-import-modal-btn"]').waitFor({ state: 'visible', timeout: 15000 });
    await page.locator('[data-testid="open-manual-import-modal-btn"]').click();

    const modal = page.locator('[data-testid="manual-import-modal"]');
    await modal.waitFor({ state: 'visible', timeout: 10000 });

    // Select Opening Balance intent so Qty > 0 is enabled
    await modal.locator('[data-testid="manual-intent-opening_balance"]').click();

    await modal.locator('[data-testid="manual-form-sku"]').fill(createdManualSku);
    await modal.locator('[data-testid="manual-form-name"]').fill('Kopi Arabika E2E 250g');

    // Verify CurrencyIdrInput & QuantityInput formatting (no stuck-zero / format errors)
    const costInput = modal.locator('[data-testid="manual-form-cost"]');
    const priceInput = modal.locator('[data-testid="manual-form-price"]');
    const qtyInput = modal.locator('[data-testid="manual-form-qty"]');

    await fillNumericInput(page, costInput, '25000');
    await fillNumericInput(page, priceInput, '42000');
    await fillNumericInput(page, qtyInput, '20');

    const costVal = await costInput.inputValue();
    const priceVal = await priceInput.inputValue();
    const qtyVal = await qtyInput.inputValue();
    if (costVal !== '25.000' || priceVal !== '42.000' || qtyVal !== '20') {
      throw new Error(`Numeric format mismatch: cost="${costVal}", price="${priceVal}", qty="${qtyVal}"`);
    }

    // Photo upload (file input compression) with URL fallback
    const fileInput = modal.locator('input[type="file"][accept*="image/png"]');
    await fileInput.setInputFiles({
      name: 'e2e-item.png',
      mimeType: 'image/png',
      buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
    });
    await page.waitForTimeout(400);

    // Enable Multi-UOM in optional section
    await modal.locator('[data-testid="manual-form-toggle-optional"]').click();
    const multiUomToggle = modal.locator('[data-testid="manual-form-multi-uom-toggle"]');
    await multiUomToggle.waitFor({ state: 'visible', timeout: 5000 });
    await multiUomToggle.check();

    await modal.locator('[data-testid="manual-form-bulk-unit"]').fill('Carton');
    await fillNumericInput(page, modal.locator('[data-testid="manual-form-bulk-factor"]'), '12');
    await fillNumericInput(page, modal.locator('[data-testid="manual-form-bulk-price"]'), '480000');

    await modal.locator('[data-testid="manual-form-add-btn"]').click();
    await page.waitForTimeout(250);

    if (await modal.locator('[data-testid="manual-form-error"]').isVisible().catch(() => false)) {
      const errText = await modal.locator('[data-testid="manual-form-error"]').innerText();
      throw new Error(`Manual form validation error: ${errText}`);
    }

    // Stage to draft & Apply draft to live inventory
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/admin/inventory') && r.status() < 400, { timeout: 15000 }),
      modal.locator('[data-testid="manual-modal-stage-btn"]').click(),
    ]);
    await page.waitForTimeout(400);

    const applyBtn = page.locator('button:has-text("Apply Draft to Live Inventory")');
    await applyBtn.waitFor({ state: 'visible', timeout: 10000 });
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/apply') && r.status() < 400, { timeout: 15000 }),
      applyBtn.click(),
    ]);
    await page.waitForTimeout(600);

    // Verify SKU appears in Stock List using dedicated Inventory Omni-Search (never sidebar search)
    await page.locator('[data-testid="inv-tab-list"]').click();
    await page.waitForTimeout(400);
    const searchBox = page.locator('[data-testid="inv-omni-search"]');
    await searchBox.waitFor({ state: 'visible', timeout: 10000 });
    await searchBox.fill(createdManualSku);
    await page.waitForTimeout(500);
    const skuVisible = await page.locator(`text=${createdManualSku}`).first().isVisible().catch(() => false);
    if (!skuVisible) {
      throw new Error(`Newly created SKU ${createdManualSku} not visible in Stock List`);
    }

    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'UI-03-manual-item-entry.png'), fullPage: false });
    await searchBox.fill('');
    await ensureSidebarReadyForNavigation(page);
    return `Created ${createdManualSku} (cost=${costVal}, price=${priceVal}, qty=${qtyVal}, Photo + 1 Carton=12 pcs) & applied to live inventory`;
  });

  // ---------------------------------------------------------------------------
  // UI-04: Multi-UOM PO -> Partial GR + FOC + Landed Cost -> 3-Way Match / Vendor Bill
  // ---------------------------------------------------------------------------
  await runScenario('UI-04', 'Multi-UOM PO -> Partial GR + FOC + Landed Cost -> Vendor Bill', page, async () => {
    await ensureLoggedIn(page);
    await navigateSidebar(page, 'purchasing', 'procurement');

    // Open Create Direct PO Modal
    const directPoBtn = page.locator('button:has-text("PO Langsung"), button:has-text("Direct PO")').first();
    await directPoBtn.waitFor({ state: 'visible', timeout: 15000 });
    await directPoBtn.click();
    await page.waitForTimeout(300);

    const poModalHeading = page.locator('h3:has-text("Create Direct Purchase Order")');
    await poModalHeading.waitFor({ state: 'visible', timeout: 10000 });
    const poModal = poModalHeading.locator('xpath=ancestor::div[contains(@class,"rounded-2xl")]').first();

    // Select Store, Supplier, SKU
    const selects = poModal.locator('select');
    // select[0] = store, select[1] = supplier, select[2] = SKU, select[3] = paymentTerms
    const supOpts = await selects.nth(1).locator('option').allInnerTexts();
    const validSupIdx = supOpts.findIndex((txt, i) => i > 0 && txt.trim().length > 0);
    if (validSupIdx < 1) throw new Error('No supplier options found in Direct PO modal');
    await selects.nth(1).selectOption({ index: validSupIdx });

    const skuSelect = selects.nth(2);
    const skuOptionValues = await skuSelect.locator('option').evaluateAll((opts) =>
      opts.map((o) => o.value).filter(Boolean)
    );
    const targetSku = skuOptionValues.includes(createdManualSku) ? createdManualSku : skuOptionValues[0];
    if (!targetSku) throw new Error('No SKU options found in Direct PO modal');
    await skuSelect.selectOption(targetSku);
    await page.waitForTimeout(200);

    // Order Qty (Paid) = 4, FOC Bonus = 1, Purchase UOM = Carton, Units/Pack = 12, Pack Price = 240000
    const qtyInputs = poModal.locator('input[inputmode="numeric"], input[inputmode="decimal"]');
    // Order inside modal: [0]=Order Qty, [1]=FOC Bonus, [2]=Units/Pack, [3]=Pack Price
    await fillNumericInput(page, qtyInputs.nth(0), '4');
    await fillNumericInput(page, qtyInputs.nth(1), '1');

    const uomInput = poModal.locator('input[list="direct-po-uom-options"]');
    await uomInput.fill('Carton');
    await fillNumericInput(page, qtyInputs.nth(2), '12');
    await fillNumericInput(page, qtyInputs.nth(3), '240000');

    const [poResponse] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/api/admin/procurement/orders') &&
          r.request().method() === 'POST',
        { timeout: 15000 }
      ),
      poModal.locator('button:has-text("Issue Direct Purchase Order")').click(),
    ]);
    if (!poResponse.ok()) {
      const errBody = await poResponse.text().catch(() => '');
      throw new Error(`Direct PO failed HTTP ${poResponse.status()}: ${errBody.slice(0, 300)}`);
    }
    const poJson = await poResponse.json();
    const createdPoId = poJson?.purchaseOrder?.id;
    if (!createdPoId) throw new Error('Direct PO response missing purchaseOrder.id');
    await page.waitForTimeout(600);

    // Locate PO row in PO table
    const poRow = page.locator(`tr[data-doc-id="${createdPoId}"]`);
    await poRow.waitFor({ state: 'visible', timeout: 15000 });

    // Approve PO if pending approval
    const approvePoBtn = poRow.locator('button:has-text("Approve PO")');
    if (await approvePoBtn.isVisible().catch(() => false)) {
      const [approveRes] = await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes('/api/admin/procurement/purchase-orders/') &&
            r.url().includes('/approve') &&
            r.request().method() === 'POST',
          { timeout: 15000 }
        ),
        approvePoBtn.click(),
      ]);
      if (!approveRes.ok()) {
        const errBody = await approveRes.text().catch(() => '');
        throw new Error(`Approve PO failed HTTP ${approveRes.status()}: ${errBody.slice(0, 300)}`);
      }
      await page.waitForTimeout(500);
    }

    // Open Receive GR modal
    await poRow.locator('button:has-text("Receive GR")').click();
    await page.locator('[data-testid="confirm-receive-goods-btn"]').waitFor({ state: 'visible', timeout: 10000 });

    const grCard = page.locator(`[data-testid="gr-receive-item-card-${targetSku}"]`);
    const grQtyInput = grCard.locator('input[inputmode="numeric"], input[inputmode="decimal"]').nth(0);
    const grBonusInput = grCard.locator('input[inputmode="numeric"], input[inputmode="decimal"]').nth(1);

    const remainingVal = Number(await grQtyInput.inputValue()) || 48;
    const partialQty = Math.max(1, Math.floor(remainingVal / 2));
    await fillNumericInput(page, grQtyInput, String(partialQty));
    await fillNumericInput(page, grBonusInput, '1');

    // Expand Landed Cost & add Freight Rp 50.000
    await page.locator('[data-testid="gr-landed-cost-toggle"]').click();
    await page.waitForTimeout(200);
    const freightInput = page
      .locator('label:has-text("Freight (IDR)")')
      .locator('xpath=following-sibling::input')
      .first();
    await fillNumericInput(page, freightInput, '50000');

    const [grResponse] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/api/admin/procurement/gr/receive-partial') &&
          r.request().method() === 'POST',
        { timeout: 15000 }
      ),
      page.locator('[data-testid="confirm-receive-goods-btn"]').click(),
    ]);
    if (!grResponse.ok()) {
      const errBody = await grResponse.text().catch(() => '');
      throw new Error(`Receive GR failed HTTP ${grResponse.status()}: ${errBody.slice(0, 300)}`);
    }
    await page.waitForTimeout(700);

    // Click Create Vendor Bill on the PO row (3-Way Match)
    const createBillBtn = poRow.locator('button:has-text("Create Vendor Bill")');
    await createBillBtn.waitFor({ state: 'visible', timeout: 15000 });
    await createBillBtn.click();
    await page.waitForTimeout(600);

    const invNoInput = page.locator('input[placeholder*="INV-KSB"]');
    await invNoInput.waitFor({ state: 'visible', timeout: 15000 });
    const invNum = `INV-E2E-${Date.now().toString().slice(-5)}`;
    await invNoInput.fill(invNum);

    const submitBillBtn = page.locator('button[type="submit"]:has-text("Confirm & Post Vendor Bill")');
    const [billResponse] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/api/admin/procurement/vendor-bills') &&
          r.request().method() === 'POST',
        { timeout: 15000 }
      ),
      submitBillBtn.click(),
    ]);
    if (!billResponse.ok()) {
      const errBody = await billResponse.text().catch(() => '');
      throw new Error(`Create Vendor Bill failed HTTP ${billResponse.status()}: ${errBody.slice(0, 300)}`);
    }
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'UI-04-procurement-3way-match.png'), fullPage: false });

    return `PO ${createdPoId} (4 Carton x 12 + 1 FOC) -> Partial GR (${partialQty}/${remainingVal} + FOC + Freight 50.000) -> Vendor Bill ${invNum} posted`;
  });

  // ---------------------------------------------------------------------------
  // UI-05: POS Retail Checkout & PPN Keluaran #2025 Mapping Verification
  // ---------------------------------------------------------------------------
  await runScenario('UI-05', 'POS Retail Checkout & PPN Keluaran (#2025) Verification', page, async () => {
    await ensureLoggedIn(page);
    await navigateSidebar(page, 'pos', 'pos');
    await page.waitForTimeout(500);

    // Open register shift if closed (inline gate form OR button)
    const gateInput = page.locator('input[placeholder="Rp 500.000"]');
    if (await gateInput.isVisible().catch(() => false)) {
      const gateSubmit = page.locator('form button[type="submit"]').first();
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/pos/shifts/open') && r.status() < 400, { timeout: 15000 }),
        gateSubmit.click(),
      ]);
      await page.waitForTimeout(500);
    } else {
      const openRegBtn = page.locator('button:has-text("Open Register / Start Shift")');
      if (await openRegBtn.isVisible().catch(() => false)) {
        await openRegBtn.click();
        await page.waitForTimeout(300);
        const shiftSubmit = page.locator('form button[type="submit"]').last();
        await shiftSubmit.waitFor({ state: 'visible', timeout: 10000 });
        await Promise.all([
          page.waitForResponse((r) => r.url().includes('/pos/shifts/open') && r.status() < 400, { timeout: 15000 }),
          shiftSubmit.click(),
        ]);
        await page.waitForTimeout(500);
      }
    }

    // Search our taxable SKU (PPN_BKP_11) or fallback to any POS product
    const posSearch = page.locator('input[placeholder="Filter items..."]');
    await posSearch.waitFor({ state: 'visible', timeout: 15000 });
    await posSearch.fill(createdManualSku);
    await page.waitForTimeout(400);

    let addBtn = page.locator('button[title="Add unit to cart"]').first();
    if (!(await addBtn.isVisible().catch(() => false))) {
      await posSearch.fill('');
      await page.waitForTimeout(400);
      addBtn = page.locator('button[title="Add unit to cart"]').first();
    }
    await addBtn.waitFor({ state: 'visible', timeout: 15000 });
    await addBtn.click();
    await page.waitForTimeout(300);

    // Tender payment
    const tenderBtn = page.locator('button:has-text("Tender Payment")');
    await tenderBtn.waitFor({ state: 'visible', timeout: 10000 });
    await tenderBtn.click();
    await page.waitForTimeout(300);

    const completeBtn = page.locator('button:has-text("Selesaikan & Cetak Struk")');
    await completeBtn.waitFor({ state: 'visible', timeout: 10000 });
    const [checkoutRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/pos/checkout') && r.status() < 400, { timeout: 15000 }),
      completeBtn.click(),
    ]);
    const checkoutData = await checkoutRes.json();
    const receiptNo = checkoutData?.receipt?.receiptNumber || 'POS';
    await page.waitForTimeout(500);

    // Close receipt modal cleanly
    const newSaleBtn = page.locator('button:has-text("New Sale (F2)")');
    if (await newSaleBtn.isVisible().catch(() => false)) {
      await newSaleBtn.click();
      await page.waitForTimeout(200);
    } else {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
    }

    // Verify PPN Keluaran posted to COA #2025 in General Ledger
    await navigateSidebar(page, 'finance', 'accounting-gl');
    const glSearchInput = page.locator('input[placeholder*="Search voucher or description"]');
    await glSearchInput.waitFor({ state: 'visible', timeout: 15000 });
    await glSearchInput.fill('2025');
    await page.waitForTimeout(400);

    const glAccount2025Visible = await page.locator('text=/2025.*PPN Keluaran/i').first().isVisible().catch(() => false);
    const glEntries = await page.evaluate(async () => {
      const res = await fetch('/api/admin/accounting/general-ledger', { credentials: 'include' });
      if (!res.ok) throw new Error(`GL fetch failed with HTTP ${res.status}`);
      return res.json();
    });
    const ppnEntries = Array.isArray(glEntries)
      ? glEntries.filter((e) => String(e.accountCode) === '2025' && Number(e.credit) > 0)
      : [];

    if (ppnEntries.length === 0) {
      throw new Error(`No GL credit entry found on account #2025 (PPN Keluaran) after POS checkout ${receiptNo}`);
    }

    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'UI-05-pos-ppn-2025.png'), fullPage: false });
    return `POS checkout ${receiptNo} completed; #2025 PPN Keluaran GL entries=${ppnEntries.length} (UI visible=${glAccount2025Visible})`;
  });

  // ---------------------------------------------------------------------------
  // UI-06: Finance Parity (Trial Balance / GL #1040 vs Sub-Ledger Batch, glDrift === 0) & Print Safety
  // ---------------------------------------------------------------------------
  await runScenario('UI-06', 'Finance Parity (Trial Balance / #1040 vs Sub-Ledger, glDrift=0) & Print Safety', page, async () => {
    await ensureLoggedIn(page);
    await navigateSidebar(page, 'finance', 'accounting-trial_balance');
    await page.waitForTimeout(600);

    await page.locator('h3:has-text("Trial Balance")').waitFor({ state: 'visible', timeout: 15000 });
    const balancedBadgeVisible = await page.locator('text=Balanced (DR = CR)').isVisible().catch(() => false);
    if (!balancedBadgeVisible) {
      throw new Error('Trial Balance does not show "Balanced (DR = CR)" badge');
    }

    const parity = await page.evaluate(async () => {
      const fetchJson = async (url) => {
        const r = await fetch(url, { credentials: 'include' });
        if (!r.ok) throw new Error(`${url} returned HTTP ${r.status}`);
        return r.json();
      };
      const [health, tb, coa, inv, batches] = await Promise.all([
        fetchJson('/api/admin/system/health'),
        fetchJson('/api/admin/accounting/trial-balance?storeId=CONSOLIDATED'),
        fetchJson('/api/admin/accounting/coa'),
        fetchJson('/api/admin/inventory'),
        fetchJson('/api/admin/inventory/batches'),
      ]);
      const coa1040 = Array.isArray(coa) ? coa.find((c) => c.accountCode === '1040')?.balance ?? 0 : null;
      const tb1040 = Array.isArray(tb?.accounts) ? tb.accounts.find((a) => a.accountCode === '1040')?.endingBalance ?? 0 : null;
      const calcBatchVal = (b) => {
        const stock = Math.max(0, Number(b.currentStock ?? b.remainingQuantity ?? b.quantity) || 0);
        if (stock <= 0) return 0;
        if (typeof b.remainingCostIDR === 'number' && Number.isFinite(b.remainingCostIDR)) {
          return Math.max(0, Math.round(b.remainingCostIDR));
        }
        return Math.round(stock * (Number(b.unitCost) || 0));
      };
      const ownedBatchesVal = Array.isArray(batches)
        ? batches.filter((b) => !b.isConsignment).reduce((s, b) => s + calcBatchVal(b), 0)
        : 0;
      const allBatchesVal = Array.isArray(batches)
        ? batches.reduce((s, b) => s + calcBatchVal(b), 0)
        : 0;
      return {
        glBalanced: health?.invariants?.glBalanced,
        glDriftIDR: health?.invariants?.glDriftIDR,
        inventorySubledgerDriftIDR: health?.invariants?.inventorySubledgerDriftIDR,
        tbIsBalanced: tb?.isBalanced,
        tbVariance: tb?.variance,
        coa1040,
        tb1040,
        invWac: inv?.metrics?.totalValuationWAC ?? null,
        ownedBatchesVal,
        allBatchesVal,
      };
    });

    if (parity.glBalanced !== true || parity.glDriftIDR !== 0) {
      throw new Error(`GL drift non-zero: glBalanced=${parity.glBalanced}, glDriftIDR=${parity.glDriftIDR}`);
    }
    if (parity.tbIsBalanced !== true || Math.abs(Number(parity.tbVariance)) !== 0) {
      throw new Error(`Trial Balance variance non-zero: isBalanced=${parity.tbIsBalanced}, variance=${parity.tbVariance}`);
    }
    if (parity.coa1040 !== parity.tb1040) {
      throw new Error(`#1040 mismatch between COA (${parity.coa1040}) and Trial Balance (${parity.tb1040})`);
    }
    if (parity.inventorySubledgerDriftIDR !== 0) {
      throw new Error(
        `Inventory sub-ledger drift non-zero: inventorySubledgerDriftIDR=${parity.inventorySubledgerDriftIDR} (#1040=${parity.coa1040}, ownedBatches=${parity.ownedBatchesVal})`
      );
    }
    if (parity.coa1040 !== parity.ownedBatchesVal) {
      throw new Error(`#1040 (${parity.coa1040}) mismatch with owned non-consignment batches (${parity.ownedBatchesVal})`);
    }

    // Print Safety: open Accounting Print Preview modal and verify clean A4 render & zero overflow
    const printBtn = page.locator('[data-testid="accounting-print-btn"]');
    await printBtn.waitFor({ state: 'visible', timeout: 10000 });
    await printBtn.click();

    const printDialog = page.locator('[role="dialog"][aria-label="Print Preview"]');
    await printDialog.waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(400);

    const printMetrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      previewTextLen: document.querySelector('[role="dialog"][aria-label="Print Preview"]')?.textContent?.trim().length || 0,
    }));
    if (printMetrics.scrollWidth > printMetrics.clientWidth) {
      throw new Error(`Print preview caused horizontal overflow: ${printMetrics.scrollWidth} > ${printMetrics.clientWidth}`);
    }
    if (printMetrics.previewTextLen < 50) {
      throw new Error('Print preview rendered empty document');
    }

    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'UI-06-finance-parity-print.png'), fullPage: false });
    await printDialog.locator('button:has-text("Cancel")').click();

    return `glDrift=${parity.glDriftIDR}, subledgerDrift=${parity.inventorySubledgerDriftIDR}, TB variance=${parity.tbVariance}, #1040=${parity.tb1040} (ownedBatches=${parity.ownedBatchesVal}, allBatches=${parity.allBatchesVal}, sub-ledger WAC=${parity.invWac}), Print Preview OK`;
  });
} finally {
  if (pendingHttpBodyReads.length > 0) {
    await Promise.allSettled(pendingHttpBodyReads.splice(0, pendingHttpBodyReads.length));
  }
  await context.close();
  await browser.close();
}

// Build Markdown Report
const lines = [
  '# E2E Phase B Browser & Accounting Audit Report',
  '',
  `- Base URL: \`${BASE_URL}\``,
  `- Executed At: \`${new Date().toISOString()}\``,
  `- Global Console Errors: **${globalConsoleErrors.length}**`,
  `- Global Page Errors: **${globalPageErrors.length}**`,
  `- Global HTTP >= 400: **${globalHttpErrors.length}**`,
  `- Global HTTP 5xx: **${globalHttp5xx.length}**`,
  '',
  '| Skenario | Judul | Status | Console Error | HTTP >= 400 | HTTP 5xx | Catatan |',
  '| :--- | :--- | :---: | :---: | :---: | :---: | :--- |',
];

for (const r of results) {
  const httpErrDetail =
    r.httpErrors.length > 0
      ? ` [HTTP>=400: ${r.httpErrors.map((rec) => formatHttpErrorRecord(rec, false)).join('; ')}]`
      : '';
  const safeNote = `${String(r.note || '')}${httpErrDetail}`.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  lines.push(
    `| ${r.id} | ${r.title} | **${r.status}** | ${r.consoleErrors.length} | ${r.httpErrors.length} | ${r.http5xx.length} | ${safeNote} |`
  );
}

if (globalConsoleErrors.length > 0) {
  lines.push('', '## Console Errors', ...globalConsoleErrors.map((e) => `- \`${e}\``));
}
if (globalPageErrors.length > 0) {
  lines.push('', '## Page Errors', ...globalPageErrors.map((e) => `- \`${e}\``));
}
if (globalHttpErrors.length > 0) {
  lines.push(
    '',
    '## HTTP >= 400 Responses',
    ...globalHttpErrors.map((rec) => `- \`${formatHttpErrorRecord(rec, true)}\``)
  );
}
if (globalHttp5xx.length > 0) {
  lines.push(
    '',
    '## HTTP 5xx Responses',
    ...globalHttp5xx.map((rec) => `- \`${formatHttpErrorRecord(rec, true)}\``)
  );
}

const reportMarkdown = lines.join('\n') + '\n';
await fs.writeFile(path.join(ARTIFACTS_DIR, 'e2e-report.md'), reportMarkdown, 'utf8');
console.log('\n' + reportMarkdown);

const hasFailure =
  results.some((r) => r.status === 'FAIL') ||
  globalPageErrors.length > 0 ||
  globalHttp5xx.length > 0;

if (hasFailure) {
  process.exitCode = 1;
}
