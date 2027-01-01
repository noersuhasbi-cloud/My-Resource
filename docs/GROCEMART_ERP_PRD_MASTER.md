# GroceMart ERP — Master PRD & Technical Dossier

> **Status:** Code-Verified Release Candidate (Post PR #5–#10)  
> **Repository:** `noersuhasbi-cloud/My-Resource`  
> **Verified Commit:** `6df61eb` (`origin/main`, includes PR #5, #6, #7, #8, #9, #10)  
> **Tanggal Dokumen:** 1 Januari 2027  
> **Klasifikasi:** Internal Engineering, Architecture & Client Onboarding Reference  
> **Kebijakan Keamanan:** Dokumen ini **ZERO SECRETS** — tidak memuat password, Supervisor PIN, API token, webhook secret, atau connection string `DATABASE_URL` (seluruh referensi kredensial ditulis `<REDACTED>`).

---

## Daftar Isi

1. [Document Control & Executive Summary](#1-document-control--executive-summary)
2. [Product Vision, User Personas & Commercial Packaging](#2-product-vision-user-personas--commercial-packaging)
3. [System Architecture & Infrastructure](#3-system-architecture--infrastructure)
4. [Functional Requirements & End-to-End Module Catalog](#4-functional-requirements--end-to-end-module-catalog)
5. [User Roles, RBAC & Security Controls Matrix](#5-user-roles-rbac--security-controls-matrix)
6. [API Contract Summary & Data Architecture](#6-api-contract-summary--data-architecture)
7. [Accounting, Tax & Reconciliation Rules](#7-accounting-tax--reconciliation-rules)
8. [QA Verification Evidence & Scale Readiness](#8-qa-verification-evidence--scale-readiness)
9. [Production Cutover Checklist & Post-Pilot Roadmap](#9-production-cutover-checklist--post-pilot-roadmap)

---

## 1. Document Control & Executive Summary

### 1.1 Kontrol Dokumen

| Atribut | Nilai Terverifikasi |
| --- | --- |
| **Produk** | GroceMart ERP (Omnichannel Retail, Grocery, B2B Wholesale & Horeka) |
| **Versi PRD** | `v1.0.0-rc1` (Post PR #5–#10 Hardening & Scale Port) |
| **Commit Hash (`origin/main`)** | `6df61eb` |
| **Ukuran Codebase Inti** | `server.ts` (`51.543` baris), `sql/cloudsql_schema.sql` (`804` baris), `115` file TypeScript/TSX di `src/` |
| **AdminDashboard UI Modules** | `54` komponen React di `src/components/AdminDashboard/` |
| **REST API Endpoints** | `317` route handler unik di `server.ts` |
| **Relasional PostgreSQL Schema** | `32` tabel kanonik di `sql/cloudsql_schema.sql` |
| **Chart of Accounts (COA)** | `42` akun inti terverifikasi (`#1010`–`#6090`, termasuk `#1040`, `#2010`, `#4010`, `#4020`, `#5010`) |
| **Peran Sistem (RBAC)** | `15` peran standar (`SYS-USR-00` s.d. `SYS-USR-14`) |
| **Status Kesiapan Rilis** | **CONDITIONAL GO** — seluruh E2E Phase B & Security Negative CI hijau; membutuhkan migrasi DDL idempoten Neon + smoke test staging sebelum login produksi & rotasi seed |

### 1.2 Ringkasan Eksekutif

GroceMart ERP adalah platform ERP end-to-end berbasis TypeScript (`Express` + `React` + `PostgreSQL/Neon`) yang dirancang khusus untuk operasi **supermarket modern, toko grocery multi-cabang, distributor grosir B2B, dan pemasok Horeka** di Indonesia. Seluruh alur bisnis — mulai dari pengadaan (`PR -> PO -> GRN -> 3-Way Match Vendor Bill`), manajemen stok berbasis batch/FEFO & rak gudang, kasir POS retail (`thermal 58mm/80mm`, QRIS dinamis, shift & safe drop), retur pelanggan/RMA & RTV, penjualan B2B kredit & bilyet giro, hingga akuntansi double-entry & kepatuhan pajak Indonesia (`PPN 11%/12%`, `PB1 10%`, `PPh 22/23`, ekspor CoreTax) — terintegrasi dalam satu ledger terpusat.

Dokumen ini merangkum arsitektur final pasca rangkaian hardening **PR #5 sampai PR #10**:

| PR | Commit Merge | Fokus Utama |
| --- | --- | --- |
| **PR #5** | `f49d4c9` | Master Data Security Guards: COA delete guard (`409`), validasi ketat `accountingLockBeforeDate` (`400`), masking permanen secret `/communication-gateway`, hashing `scrypt` operator PIN, dan validasi branch-scope user tanpa partial mutation |
| **PR #6** | `9a47e87` | Client Onboarding Enablers: tabel normalisasi `suppliers` + CRUD `/api/admin/suppliers`, `POST /api/b2b/customers` + branch-scoped `GET`, eksternalisasi `qrisNmid` / `qrisMerchantName` / `printerPaperWidth` (`58mm`/`80mm`) di `/api/pos/devices/:branchId` |
| **PR #7** | `5e0823d` | Network Resilience & Wajib Base: hybrid idempotency (`runWithHybridIdempotency`) + pesan `409`/`422` Bahasa Indonesia, real due-date B2B AR aging + `POST /api/b2b/payments` (alokasi parsial & multi-invoice + GL `DR #1020 / CR #1200`) + alert `H-3`/`OVERDUE`, interactive CSV/XLSX column mapping & multi-UOM import |
| **PR #8** | `f795f2c` | P0 Core Safety Hardening: Postgres atomic parity (`withErpTransaction` + `syncFullErpStateRelational`) & RAM rollback, isolasi cabang ketat (penghapusan fallback `store-jkt-senopati`), split pajak retur (`#4010`/`#2025`/`#2027`) + `remainingCostIDR`, `X-Request-Id` middleware + JSON `400` guard, dan persistensi 1-click demo reset |
| **PR #9** | `5af4778` | P1–P3 Reconciliation & 30K-SKU Scale: `POS_RETURN_RESTOCK` pada `stockLedger`, penghapusan drift COGS `#1040` sintetis di standalone QRIS, `GET /api/admin/accounting/ap-reconcile` (`#2010` vs Unbilled GRNI), indeks `Map` O(N) & paginasi opsional `limit`/`offset` dengan `X-Total-Count` |
| **PR #10** | `6df61eb` | Pre-Production Verification Gate: skrip regresi localhost-only `scripts/verify-pr5-pr9-regression.mjs` + audit statis kesiapan `cloud_sql` & tipe TypeScript frontend |

### 1.3 Profil Target Klien

- **Retail Grocery / Supermarket Multi-Cabang:** SKU tinggi (`10.000–30.000+ SKU`), manajemen kadaluarsa FEFO, barang konsinyasi UMKM, dan barang timbang (*catch-weight*).
- **Distributor Grosir B2B & Agen:** Penjualan multi-UOM (karton/pak ke pcs), plafon kredit, termin `Net 7/14/30`, dan instrumen pembayaran bilyet giro mundur.
- **Pemasok Horeka (Hotel, Restoran, Kafe):** Harga bertingkat, PPN/PB1 terpisah, standing orders, dan pelacakan lot/batch untuk kepatuhan keamanan pangan BPJPH/BPOM.

---

## 2. Product Vision, User Personas & Commercial Packaging

### 2.1 Visi Produk

Menyediakan satu sistem operasi ERP *retail-ready* yang **audit-proof secara akuntansi**, **aman secara multi-cabang**, **tahan gangguan jaringan (*offline-resilient*)**, dan **cepat pada katalog hingga 30.000 SKU** — tanpa kompleksitas implementasi ERP enterprise tradisional.

### 2.2 Persona Pengguna Utama

| Persona | Peran Sistem | Kebutuhan Inti |
| --- | --- | --- |
| **Pemilik Platform / Vendor** | `PLATFORM_OWNER` | Mengelola kebijakan lisensi, trial/demo governance, white-label, dan pemantauan kesehatan lintas tenant |
| **Pemilik Bisnis / Direktur** | `CLIENT_OWNER` | Dasbor omzet & margin lintas cabang, persetujuan akhir matriks approval, rekonsiliasi GL/AP/AR, dan audit keamanan |
| **Kepala Cabang / Store Manager** | `STORE_MANAGER` | Operasional outlet harian, otorisasi Supervisor PIN (void/retur/diskon), monitoring shift & selisih kasir cabang sendiri |
| **Kasir POS** | `POS_CASHIER` | Checkout cepat (`USB_HID`/`CAMERA`), pembayaran tunai/QRIS/EDC, cetak struk `58mm`/`80mm`, safe drop & tutup shift |
| **Tim Gudang & QC** | `WAREHOUSE_STAFF`, `WAREHOUSE_ADMIN`, `WAREHOUSE_HEAD`, `QC_INSPECTOR` | Penerimaan barang (GRN), inspeksi QC & karantina, penataan rak/bin FEFO/FIFO, stock opname buta (*blind opname*), transfer antar cabang |
| **Tim Procurement** | `PURCHASING_STAFF`, `PURCHASING_HEAD` | Pengelolaan Master Supplier, PR/PO, pemantauan vendor scorecard, dan negosiasi harga/termin |
| **Tim Finance, AR/AP & Pajak** | `AR_STAFF`, `AP_STAFF`, `ACCOUNTING_TAX`, `HEAD_ACCOUNTING`, `FINANCE_MANAGER` | Verifikasi 3-Way Match Vendor Bill, pelunasan multi-invoice B2B, pengelolaan giro, rekonsiliasi AP/GRNI, laporan keuangan & ekspor pajak CoreTax |

### 2.3 Paket Komersial (Base vs Pilot vs Upsell)

| Tier Paket | Ruang Lingkup Fitur | Status di Codebase |
| --- | --- | --- |
| **Base (Wajib Siap Jual)** | Multi-cabang RBAC (`15` peran), Master Supplier & B2B Customer, PR/PO/GRN/3-Way Match, Inventory Batch/FEFO & Stock Opname, POS Retail (`58mm`/`80mm` + QRIS), Retur/RMA/RTV, Real B2B AR Aging & Multi-Invoice Payment, Double-Entry GL (`#1010`–`#6090`), PPN/PB1/PPh, CSV/XLSX Column Mapping Import | **Ready (`PR #5–#10`)** |
| **Pilot (Onboarding Terkelola)** | Aktivasi Neon Cloud SQL + migrasi `sql/cloudsql_schema.sql`, konfigurasi perangkat POS per cabang (`qrisNmid`, `printerPaperWidth`), impor katalog awal multi-UOM, pelatihan kasir/gudang/finance, smoke test paritas Postgres staging | **Ready (Cutover Checklist §9)** |
| **Upsell (Ekspansi Lanjutan)** | Multi-currency PnL & landed cost lanjutan, otomasi webhook payment gateway produksi & e-Faktur CoreTax penuh, integrasi WhatsApp/SMTP gateway produksi, analitik forecasting AI/demand planning, dan modul White-Label multi-tenant | **Sebagian tersedia di codebase; aktivasi komersial bertahap** |

---

## 3. System Architecture & Infrastructure

### 3.1 Topologi Runtime

```mermaid
flowchart LR
  subgraph Client["Frontend SPA (React + Vite + TypeScript)"]
    UI["AdminDashboard (54 modules) / POS / Storefront"]
    SYNC["syncManager.ts + apiClient.ts (Retry & Idempotency)"]
  end

  subgraph API["Backend API (Express in server.ts)"]
    MW["X-Request-Id + CORS + JSON 400 Guard + RBAC"]
    DOMAIN["Domain Handlers (317 REST Endpoints)"]
    IDEMP["runWithHybridIdempotency / claimSyncIdempotencyLog"]
    MAP["O(N) Catalog Lookup Maps + Pre-Enrichment Slicing"]
  end

  subgraph DB["Persistence Layer (src/db/pool.ts & erpRepository.ts)"]
    PG[("Neon PostgreSQL (cloud_sql, 32 tables)")]
    MEM[("Fallback Memory / Local Snapshot (non-test dev)")]
  end

  UI --> SYNC --> MW --> DOMAIN
  DOMAIN --> IDEMP
  DOMAIN --> MAP
  DOMAIN -->|"withErpTransaction + syncFullErpStateRelational"| PG
  DOMAIN -.->|"DATABASE_URL empty"| MEM
```

### 3.2 Mode Persistensi: Neon Cloud SQL vs Fallback Memory

1. **`cloud_sql` Mode (`DATABASE_URL` terkonfigurasi):**
   - Dikelola oleh `src/db/pool.ts` (`pg.Pool`) dan `src/db/erpRepository.ts`.
   - Saat *cold start* pertama pada DB kosong, `ensureSchemaAndSeed()` mengambil **PostgreSQL advisory lock**, mengeksekusi DDL kanonik dari `sql/cloudsql_schema.sql`, dan melakukan seed awal ke `erp_runtime_state` + tabel relasional.
   - Pada DB yang sudah memiliki row `erp_runtime_state` (`state_key = 'primary_erp_state'`), *fast-path* langsung menghidrasi state tanpa menjalankan ulang DDL. **Catatan penting:** setiap penambahan tabel baru (seperti `suppliers` pada PR #6) pada DB Neon yang *sudah ada* memerlukan eksekusi manual idempoten `sql/cloudsql_schema.sql` (§9).
2. **`fallback_memory` Mode (`DATABASE_URL` kosong):**
   - Berjalan sepenuhnya in-memory untuk pengujian terisolasi (`NODE_ENV=test`) dan pengembangan lokal.
   - Sejak **PR #9**, `shouldSkipLocalDiskSnapshot()` melewati penulisan `.grocematrix-state.json` saat `NODE_ENV === 'test'`, `VERCEL`, atau `isDatabaseConfigured()`.

### 3.3 Postgres Atomic Parity & RAM Rollback (PR #8)

- Fungsi `syncFullErpStateRelational(payload, opts, existingClient?)` di `src/db/erpRepository.ts` menerima `existingClient?: PoolClient | null` sehingga sinkronisasi tabel relasional berjalan **di dalam transaksi `withErpTransaction` yang sama**.
- Pada alur mutasi transaksional (seperti `handleReceivePartialGoods`):
  1. Snapshot RAM `preGrSnapshot` diambil sebelum mutasi.
  2. Mutasi ditulis dan disinkronkan secara relasional via `syncCurrentStateRelational(false, client)` di dalam transaksi yang sama.
  3. Saat sukses, `res.locals.__relationalCommitSucceeded = true` menonaktifkan penulisan ulang `flushSnapshotAtomic()` pada interceptor `res.json()`.
  4. Bila database throw/rollback, RAM dikembalikan secara sinkron via `applyServerState(preGrSnapshot)` dan watermark direset sehingga **tidak terjadi split-brain** antara RAM dan PostgreSQL.
- Toleransi drift GL di `src/db/erpRepository.ts` diperketat menjadi `0.001` agar konsisten dengan trigger SQL `v_debit <> v_credit` di `sql/cloudsql_schema.sql`.

### 3.4 Observability (`X-Request-Id`) & Error Handling (PR #8)

- Middleware `/api` di `server.ts` menerima header `X-Request-Id` masuk (atau membuat ID baru berformat `req-<uuid8>`), memasangnya ke `req.requestId`, mengembalikannya di header response `X-Request-Id` (terdaftar di CORS `Access-Control-Allow-Headers`), dan menyimpannya pada `appendAuditTrailLog`.
- Semua respons error terstruktur (`400`, `404`, `413`, `500`) menyertakan field `requestId`.
- Error JSON rusak (`SyntaxError` / `entity.parse.failed` dari `express.json()`) ditangani eksplisit sebagai **HTTP `400 Bad Request`** (`code: 'INVALID_JSON_PAYLOAD'`) dengan pesan Bahasa Indonesia + `requestId`, bukan `500`.

---

## 4. Functional Requirements & End-to-End Module Catalog

### 4.1 Katalog Modul Utama (54 Komponen AdminDashboard)

| Domain Bisnis | Modul UI Utama (`src/components/AdminDashboard/`) | Kemampuan Fungsional Inti |
| --- | --- | --- |
| **Executive & Analytics** | `ExecutiveOverviewTab`, `ExecutiveStockTicker`, `GroceryReportsModule`, `AnalyticMarginModule`, `SmartDemandForecastTab` | Ringkasan omzet, margin kotor, SKU kritis, ticker stok real-time, analitik departemen, peramalan permintaan |
| **Master Data & Onboarding** | `SystemSettingsModule`, `SettingsModule`, `SkuImportModal`, `WarehouseRackSetupPanel`, `ThreeWayMatchingSettingsTab`, `ValuationCostingSettingsTab` | Master Supplier (`PR #6`), Master B2B Customer (`PR #6`), COA & pemetaan akun (`PR #5`), impor CSV/XLSX interaktif dengan *column mapping* & multi-UOM (`PR #7`), konfigurasi perangkat POS per cabang (`PR #6`), kebijakan periode tutup buku |
| **Purchasing & 3-Way Match** | `ProcurementModule`, `VendorBillModule`, `VendorScorecardTab`, `GoodsReceiptPrintModal`, `QuotationsModule` | PR -> PO -> GRN parsial/penuh, dukungan `supplierId` opsional (`PR #6`), toleransi 3-Way Match dinamis dari `erpSettings.threeWayMatchTolerancePct`, vendor scorecard, pembayaran Vendor Bill |
| **Inventory, WMS & FEFO** | `EnterpriseInventoryView`, `InventoryQCModule`, `FefoModule`, `FefoHeatmapRackVisualizer`, `WarehouseRoutingSettingsTab`, `StockOpnameView`, `BlindOpnamePanel`, `RackBlindOpnamePanel`, `RepackBundlePanel`, `WasteModule`, `BatchRecallTraceModal`, `ItemTraceabilityModal` | Manajemen multi-gudang & rak/bin, strategi rotasi `FEFO`/`FIFO`, pelacakan kadaluarsa & *auto-markdown*, *blind opname* per rak, transfer antar cabang, repack/bundle, pencatatan waste/shrinkage, pelacakan lot dua arah & *batch recall* |
| **POS Retail & Promotions** | `PosModule`, `PosShiftAndReturnModals`, `PromoVoucherRulesTab`, `FlashSaleClearanceModal`, `BarcodeShelfLabelModal`, `QuickBarcodeScannerBar`, `PickerModule` | Checkout kasir retail, shift & *safe drop*, cetak struk `thermal58` / `thermal80` dari config cabang (`PR #6`), QRIS dinamis (`qrisNmid` & `qrisMerchantName` per cabang), mode scanner `USB_HID`/`CAMERA`/`BOTH`, promo/voucher & PWP, pemenuhan order pick/pack |
| **Returns, RMA & RTV** | `PosShiftAndReturnModals`, `ComplianceAccountingPanels` | Retur POS & Customer RMA (`RESTOCK_INVENTORY` / `RESTOCK_ATP` / `SCRAP_QUARANTINE`), split pajak DPP/PPN/PB1 (`PR #8`), penulisan `POS_RETURN_RESTOCK` ke `stockLedger` (`PR #9`), Return-to-Vendor (RTV) & Vendor Credit Note |
| **B2B Wholesale, CRM & Giro** | `CrmLoyaltyModule`, `AccountingModule` (AR Aging), `DocumentDispatchModal` | Katalog grosir multi-UOM, checkout B2B berbasis plafon kredit & ATP, aging piutang real berbasis jatuh tempo + alert `H-3`/`OVERDUE` (`PR #7`), pelunasan parsial & multi-invoice (`POST /api/b2b/payments`), manajemen Bilyet Giro mundur & bounce reversal, standing order & kanvas ledger |
| **Accounting, GL & Tax** | `AccountingModule`, `IndonesianTaxRulesPanel`, `ConsignmentSettlementPanel`, `ComplianceAccountingPanels` | Double-entry GL real-time, Trial Balance, Balance Sheet, PnL (termasuk multi-currency), Cash Flow, rekonsiliasi settlement QRIS/EDC, rekonsiliasi AP `#2010` vs Unbilled GRNI (`PR #9`), konsinyasi titip jual UMKM, PPh 22/23, ekspor CoreTax |
| **Governance, RBAC & Audit** | `RbacModule`, `ApprovalMatrixModule`, `SecurityAuditModule`, `AuditTrailKpiTab`, `TrialGovernancePanel`, `CommunicationGatewaySettingsTab`, `ErdSpecsModule`, `NotificationCenterPopover`, `SyncStatusIndicator` | Manajemen `15` peran & matriks approval, audit trail dengan `requestId`, fraud radar, trial/demo governance, gateway SMTP/WhatsApp dengan masking permanen (`PR #5`), status sinkronisasi offline |

### 4.2 Urutan Wajib Setup Master Data (Onboarding Cabang Baru)

1. **Tenant, Outlet & Jadwal Cabang:** Daftarkan cabang baru di `/api/admin/settings/outlets` & pastikan `storeId` unik.
2. **Chart of Accounts & Pemetaan Akun (`PR #5`):** Verifikasi akun wajib (`#1010`, `#1020`, `#1030`, `#1040`, `#1200`, `#2010`, `#2015`, `#2025`, `#2026`, `#2027`, `#2028`, `#4010`, `#5010`) dan pemetaan `PUT /api/admin/settings/coa-mapping`.
3. **Pengguna & Pin Supervisor (`PR #5`):** Buat akun staf dengan `branchId` valid (peran cabang dilarang menggunakan `'ALL'`), atur Supervisor PIN (4–8 digit numerik) dan PIN operator (disimpan sebagai hash `scrypt`).
4. **Master Supplier & Master Customer B2B (`PR #6`):** Daftarkan vendor via `POST /api/admin/suppliers` (termasuk NPWP/NIK & termin default) dan pelanggan grosir via `POST /api/b2b/customers`.
5. **Rak/Bin Gudang & Impor Katalog Multi-UOM (`PR #7`):** Siapkan rak/bin per zona suhu, lalu impor katalog SKU melalui alur interaktif *column mapping* CSV/XLSX (dukungan kolom `bulk_unit_label`, `units_per_pack`, `tax_category`, `rotation_strategy`).
6. **Perangkat POS & QRIS per Cabang (`PR #6`):** Atur `qrisNmid`, `qrisMerchantName`, `printerPaperWidth` (`58mm`/`80mm`), dan `scannerMode` via `PUT /api/pos/devices/:branchId`.
7. **Kunci Periode & Saldo Awal:** Masukkan opening balances (`cash`, `bank`, `AR`, `AP`, `inventory`) lalu tetapkan `accountingLockBeforeDate` dengan format ISO ketat (`YYYY-MM-DD`).

---

## 5. User Roles, RBAC & Security Controls Matrix

### 5.1 Matriks 15 Peran Sistem (`SYS-USR-00` s.d. `SYS-USR-14`)

> **Catatan:** Kredensial awal, password, dan PIN sengaja **tidak dicantumkan**. Seluruh password dan operator PIN di-hash menggunakan `scrypt`.

| ID | Role Code | Cakupan Cabang Default | Otoritas Utama |
| --- | --- | --- | --- |
| `SYS-USR-00` | `PLATFORM_OWNER` | `ALL` | Pemilik platform vendor; akses penuh termasuk Trial/Demo Governance & white-label |
| `SYS-USR-01` | `CLIENT_OWNER` | `ALL` | Pemilik bisnis klien; akses penuh operasional, keuangan, user management & backup |
| `SYS-USR-02` | `WAREHOUSE_STAFF` | `store-jkt-senopati` | Operasional gudang dasar cabang (picking, putaway, cek stok; cost masked) |
| `SYS-USR-03` | `WAREHOUSE_ADMIN` | `store-jkt-senopati` | Admin gudang cabang (GRN, transfer, blind opname input) |
| `SYS-USR-04` | `WAREHOUSE_HEAD` | `ALL` | Kepala gudang lintas cabang; persetujuan transfer & kontrol kapasitas rak |
| `SYS-USR-05` | `PURCHASING_STAFF` | `ALL` | Pembuatan PR/PO dan pengelolaan data dasar pemasok |
| `SYS-USR-06` | `PURCHASING_HEAD` | `ALL` | Persetujuan PO, manajemen Master Supplier & evaluasi vendor scorecard |
| `SYS-USR-07` | `QC_INSPECTOR` | `store-jkt-senopati` | Inspeksi kualitas barang masuk, karantina batch & rekomendasi disposal |
| `SYS-USR-08` | `POS_CASHIER` | `store-jkt-senopati` | Checkout POS, buka/tutup shift, safe drop; **tidak** dapat akses backup/settings/GL |
| `SYS-USR-09` | `STORE_MANAGER` | `store-jkt-senopati` | Kepala cabang; otorisasi Supervisor PIN cabang sendiri, laporan cabang & opname |
| `SYS-USR-10` | `AR_STAFF` | `ALL` | Pengelolaan piutang B2B, aging, alokasi `POST /api/b2b/payments` & penagihan giro |
| `SYS-USR-11` | `AP_STAFF` | `ALL` | Input & verifikasi 3-Way Match Vendor Bill, pembayaran utang & RTV |
| `SYS-USR-12` | `ACCOUNTING_TAX` | `ALL` | Aturan pajak SKU, PPN/PB1/PPh withholding, ekspor CoreTax & jurnal pajak |
| `SYS-USR-13` | `FINANCE_MANAGER` | `ALL` | Persetujuan pembayaran Vendor Bill, kontrol arus kas, plafon kredit B2B & rekonsiliasi |
| `SYS-USR-14` | `HEAD_ACCOUNTING` | `ALL` | Kontrol COA, jurnal penyesuaian GL, rekonsiliasi AP/GRNI, tutup buku periode |

### 5.2 Kontrol Keamanan & Anti-Penyalahgunaan (Terverifikasi PR #5–#8)

- **Strict Token Auth & Rate Limiting:** Autentikasi Bearer/cookie bertanda tangan HMAC dengan proteksi *brute-force cooldown* (`MAX_CONSECUTIVE_AUTH_FAILURES`, HTTP `429` + header `Retry-After`).
- **Anti-IDOR & Isolasi Cabang Ketat (`PR #8`):** Helper `resolveRequestBranchScope(req)` dan `checkBranchIsolationViolation(req, targetStoreId)` memblokir akses lintas cabang (`403 BRANCH_SCOPE_FORBIDDEN`) pada `/api/admin/system/backup`, `/api/admin/inventory/items/:sku/traceability`, `/api/admin/procurement/vendor-bills/preview/:poId`, `/api/b2b/giro-records`, `/api/b2b/customers`, `/api/admin/settings/audit-trail`, `/api/admin/crm/kanvas-ledger`, `/api/admin/accounting/settlement-reconcile`, `/api/admin/procurement/last-purchase-price`, dan `/api/admin/accounting/ap-reconcile`. Fallback `store-jkt-senopati` pada produk POS & QRIS telah dihapus.
- **QRIS Webhook Binding & Production Lock:** `/api/qris/webhook` mengikat `storeId` secara ketat (`403 WEBHOOK_BRANCH_MISMATCH`), sedangkan `/api/qris/simulate-pay` otomatis dinonaktifkan (`403 SIMULATE_PAY_DISABLED_IN_PRODUCTION`) di mode produksi.
- **Permanent Secret Masking (`PR #5`):** `GET /api/admin/settings/communication-gateway` **selalu** menyamarkan `smtp.password`, `whatsapp.metaAccessToken`, dan `whatsapp.gatewayApiKey` menjadi `'********'` untuk semua peran termasuk Owner/Super Admin.
- **PIN Hygiene & Zero Partial Mutation (`PR #5`):** `loginPin` operator di-hash `scrypt` dan tidak pernah dikembalikan plaintext (`hasCustomPin: boolean`). `PATCH /api/admin/settings/users/:id` memvalidasi `branchId` dan `supervisorPin` (4–8 digit numerik, tidak dapat dikosongkan untuk peran supervisor) **sebelum** mutasi properti user apa pun.
- **Accounting Period Lock (`PR #5`):** `accountingLockBeforeDate` divalidasi dengan `parseStrictIsoAccountingDate()` (HTTP `400` jika format tidak valid) agar string rusak tidak bisa mematikan `checkAccountingPeriodLock`.
- **Financial Cost Masking:** Peran operasional (seperti `WAREHOUSE_STAFF` dan `POS_CASHIER`) menerima `unitCost: 0` dan `costMasked: true` pada katalog POS/inventory.

---

## 6. API Contract Summary & Data Architecture

### 6.1 Distribusi 317 REST Endpoint per Domain

| Domain Path Prefix | Jumlah Endpoint | Fitur Utama |
| --- | --- | --- |
| `/api/admin/inventory/*` | `36` | Katalog & paginasi (`limit`/`offset`/`X-Total-Count`), batch, transfer, opname, import-drafts, matrix, traceability |
| `/api/admin/settings/*` | `28` | COA CRUD & guard (`409`), COA mapping, users, operator-assignments, ERP config, communication-gateway, outlets, audit-trail |
| `/api/admin/accounting/*` | `27` | GL, Trial Balance, Balance Sheet, PnL, Cash Flow, CoreTax, consignment, `ap-reconcile`, `settlement-reconcile`, analytic departments |
| `/api/admin/procurement/*` | `24` | PR, PO (opsional `supplierId`), GRN, Vendor Bills, 3-Way Match, vendor scorecard, last-purchase-price |
| `/api/admin/crm/*` | `18` | Akun CRM, standing orders, kanvas ledger, klaim, promosi CRM |
| `/api/admin/compliance/*` | `15` | Blind opname, RMA, RTV, CoreTax export, SKU tax rules, recall trace |
| `/api/admin/logistics/*` & `/warehouse/*` | `18` | Rute pengiriman, rak/bin, stocktake commit |
| `/api/admin/hardware/*`, `/fulfillment/*`, `/promotions/*`, `/approvals/*`, `/rbac/*` | `30` | Hardware status, picker fulfillment, promo rules, approval matrix, RBAC |
| `/api/pos/*` | `15` | `products` (paginasi `X-Total-Count`), `checkout`, `returns`, `shifts`, `devices/:branchId` (`qrisNmid`, `printerPaperWidth`), `safe-drop` |
| `/api/b2b/*` | `12` | `products` (O(N) Map + paginasi), `customers` (`GET`/`POST`), `orders`, `checkout`, `payments` (multi-invoice), `giro*`, `pwp-rules` |
| `/api/admin/suppliers/*` | `3` | CRUD Master Supplier (`GET`, `POST`, `PATCH`) |
| `/api/qris/*` | `4` | `generate`, `status`, `webhook`, `simulate-pay` (non-prod only) |
| `/api/auth/*`, `/api/sync/batch`, `/api/admin/system/*`, & lainnya | `87` | Login/session, offline batch sync, health invariants, backup, demo reset, waste, recall, notifications, markdown rules, returns, scaling |

### 6.2 Arsitektur Data Relasional (32 Tabel di `sql/cloudsql_schema.sql`)

| Grup | Tabel PostgreSQL |
| --- | --- |
| **Core & Multi-Tenant** | `tenants`, `branches`, `users`, `system_settings`, `erp_runtime_state` |
| **Catalog & WMS** | `products`, `racks`, `batches`, `stock_quants`, `stock_ledger`, `waste_logs`, `qc_inspections`, `markdown_requests`, `stock_transfers`, `stock_opnames`, `returnable_containers` |
| **Procurement & AP** | `suppliers` *(PR #6)*, `purchase_requests`, `purchase_orders`, `goods_receipts`, `vendor_bills` |
| **POS, B2C & B2B** | `pos_shifts`, `pos_transactions`, `crm_accounts`, `customer_accounts`, `customer_orders`, `consignment_ledger` |
| **Accounting, Audit & Resilience** | `general_ledger`, `coa_journals`, `approval_queue`, `audit_logs`, `sync_idempotency_log` |

### 6.3 Hybrid Idempotency & Bahasa Indonesia `409`/`422` (PR #7)

- Helper `runWithHybridIdempotency` dan `claimSyncIdempotencyLog` menjaga endpoint kritikal: `/api/b2b/checkout`, `/api/b2b/payments`, `/api/pos/returns`, `/api/admin/returns`, `/api/admin/compliance/rma`, `/api/admin/compliance/rtv`, `/api/admin/procurement/vendor-bills/:id/pay`, `/api/admin/warehouse/stocktake/commit`, dan `/api/admin/inventory/import-drafts/:id/apply`.
- Jika `Idempotency-Key` sama dikirim ulang dengan *payload hash* berbeda, server mengembalikan **HTTP `409`** (`code: 'IDEMPOTENCY_KEY_PAYLOAD_MISMATCH'`) dengan pesan Bahasa Indonesia yang jelas.
- Di sisi klien, `src/services/apiClient.ts` mempertahankan HTTP `status` dan `code` pada error sehingga `src/lib/syncManager.ts` membedakan error validasi/konflik (`409`/`422`) dari gangguan jaringan (`NETWORK_ERROR` / `REQUEST_TIMEOUT`) yang layak di-retry.

### 6.4 Spesifikasi Skalabilitas 30K-SKU (PR #9)

- **Auto-Invalidated `Map` Indexes:** `getInventoryLookupMaps()` dan `getPosCatalogLookupMaps(storeId)` mengindeks `inventoryList`, `storeInventoryTiers`, `inventoryBatches`, dan `PRODUCTS` ke dalam `Map` O(1) yang otomatis invalidated saat referensi/panjang array berubah atau melebihi TTL cache.
- **Stale-Guarded Batch Expiry Sync:** `syncAllBatchesExpiryStatusIfStale()` menghindari pemindaian ulang penuh `inventoryBatches` pada setiap request dalam jendela 30 detik (kecuali jumlah batch berubah).
- **Pre-Enrichment Slicing & Paginasi Opsional:**
  - `GET /api/pos/products`: filter (`category`, `search`, `storeId`) + `slice(offset, offset + limit)` dilakukan **sebelum** pengayaan berat ATP/batch/markdown; mengembalikan header `X-Total-Count`.
  - `GET /api/admin/inventory`: mendukung `search`, `category`, `storeId`, `limit`, `offset`, mengembalikan `offset`, `limit`, `returnedCount`, `metrics.totalSkus`, dan header `X-Total-Count`.
  - `GET /api/b2b/products`: sinkronisasi stok O(N) via `invBySku` `Map` + paginasi opsional + `X-Total-Count`.
  - `POST /api/admin/inventory/import-drafts/:id/apply`: indeks `Map` per-request untuk SKU, tier cabang, rak/bin, dan aturan pajak sehingga impor ribuan baris tetap O(N).
  - Bila parameter `limit` dihilangkan, seluruh endpoint mempertahankan respons penuh 100% *backward-compatible*.

---

## 7. Accounting, Tax & Reconciliation Rules

### 7.1 Matriks Kejadian Akuntansi (Event -> Debit -> Credit -> Subledger Tie-Out)

| Kejadian Bisnis | Debit (COA) | Credit (COA) | Subledger / Invariant Tie-Out |
| --- | --- | --- | --- |
| **Opening Balance** | `#1010`/`#1020`/`#1110`/`#1040` | `#2010` / `#3010` | Total Debit = Total Credit; `glDriftIDR === 0` |
| **Goods Receipt (GRN Owned)** | `#1040` Inventory Asset | `#2010` AP (Unbilled GRNI) | `inventoryBatches` owned valuation = `#1040`; `unbilledGrniIDR` meningkat |
| **Goods Receipt (Consignment)** | *Zero GL* | *Zero GL* | Titip jual tidak menggelembungkan `#1040` / `#2010` |
| **Vendor Bill Approved (3-Way Match)** | `#2010` (clearing GRNI), `#2026` PPN Masukan (atau `#1040` jika non-creditable), variance `#1040` | `#2010` Net AP, `#2028` PPh 22/23 Dipotong | `#2010 = billedOpenApIDR + unbilledGrniIDR` (`GET /api/admin/accounting/ap-reconcile`) |
| **Vendor Prepayment Auto-Offset** | `#2010` AP | `#1150` Vendor Prepayments | `remainingBalanceIDR` Vendor Bill turun otomatis |
| **Vendor Bill Payment** | `#2010` AP | `#1020` Bank BCA / `#2030` Giro Payable | `remainingBalanceIDR` berkurang sesuai pembayaran |
| **POS Sale (Cash / QRIS / EDC)** | `#1011`/`#1030`/`#1020` + `#5010` COGS | `#4010` Revenue + `#2025` PPN Keluaran + `#2027` PB1 + `#1040` Inventory | Pembelian QRIS standalone tanpa batch **tidak** mencatat COGS sintetis `#1040` (`PR #9`) |
| **Consignment Sale** | `#1011`/`#1020`/`#1030` | `#2015` Consignment Payable + Komisi `#4010`/`#4020` | Kewajiban UMKM terlacak terpisah di `#2015` |
| **Customer Return / RMA (Restock)** | `#4010` DPP + `#2025` PPN + `#2027` PB1 + `#1040` Inventory | `#1011`/`#1020`/`#1200` + `#5010` COGS | `stockLedger` mencatat `POS_RETURN_RESTOCK` (`+qty`) (`PR #9`); pajak displit presisi (`PR #8`) |
| **Returnable Container Deposit** | `#1010`/`#1020` (atau `#1120` Deposit Recv. ke vendor) | `#2150` Returnable Container Deposit Liability | Rekonsiliasi galon/krat/tabung terpisah dari omzet |
| **B2B Credit Sale** | `#1200` B2B AR + `#5010` COGS | `#4010` B2B Revenue + `#2025` PPN + `#1040` Inventory | `outstandingAR` & `availableCredit` customer terupdate |
| **B2B Multi-Invoice Payment (`PR #7`)** | `#1020` Bank BCA | `#1200` B2B AR | `paidAmountIDR` & status invoice terupdate; real aging bucket & alert `H-3`/`OVERDUE` |
| **Waste / Blind Opname Shrinkage** | `#5210` / `#5020` / `#6030` | `#1040` Inventory Asset | `batch.remainingCostIDR` diselaraskan proporsional (`PR #8`) |
| **POS Cash Drawer Over/Short & Fees** | `#5220` / `#6090` / `#6040` Bank & MDR | `#1011` / `#1030` | Rekonsiliasi shift kasir dan settlement bank |

### 7.2 Daftar Lengkap 42 Akun COA Terverifikasi

| Grup | Akun Terverifikasi di `server.ts` |
| --- | --- |
| **Asset (`1xxx`)** | `#1010` Cash on Hand & Store Registers, `#1011` POS Cash Drawer, `#1015` Petty Cash, `#1020` Bank BCA Operational Clearing, `#1030` QRIS Settlement & PDC Giro Receivable, `#1040` Merchandise Inventory Asset, `#1050` Store Supplies & Consumables, `#1110` Opening/Trade AR, `#1120` Returnable Container Deposit Receivable, `#1150` Vendor Prepayments/Advances, `#1160` Prepaid Tax PPh 22/23, `#1200` Accounts Receivable - B2B Wholesale, `#1300` Inventory Asset (Regulatory Valuation Ledger), `#1510` Fixed Assets & Store Equipment, `#1520` POS Hardware & Warehouse Handhelds, `#2026` PPN Masukan (VAT Input Creditable) |
| **Liability (`2xxx`)** | `#2010` Trade Accounts Payable (Vendors), `#2015` Consignment Payable — Titip Jual UMKM, `#2020` Customer Omnichannel Deposit Liability, `#2025` PPN Keluaran (VAT Output Payable 11%/12%), `#2027` Pajak Daerah PB1 (10% Deli), `#2028` Utang PPh 22/23 Dipotong, `#2030` Outgoing Post-Dated Bilyet Giro Payable, `#2040` Accrued Freight/Duties/Cold-Chain Clearing, `#2100` Vendor AP (RTV / Nota Retur), `#2130` Customer Advance Deposits, `#2150` Returnable Container Deposit Liability |
| **Equity (`3xxx`)** | `#3010` Opening Balance & Paid-In Capital Equity |
| **Revenue (`4xxx`)** | `#4010` Retail/B2B Sales Revenue, `#4020` Other Sales / Commission Revenue, `#4080` Supplier Rebate & Promotional Income, `#4090` Inventory Overstock Adjustment & Other Income |
| **Expense / COGS (`5xxx–6xxx`)** | `#5010` Cost of Goods Sold (COGS), `#5020` Natural Commodity Shrinkage, `#5030` Biaya Bongkar Muat & Distribusi, `#5040` Store Supplies Expense, `#5210` Inventory Shrinkage & Blind Opname Variance Expense, `#5220` POS Cash Drawer Over/Short Variance, `#6010` Store Operational Expense, `#6030` Inventory Shrinkage & Store Operations Expense, `#6040` Bank & MDR Fee Expense, `#6090` Cash Short Expense |

---

## 8. QA Verification Evidence & Scale Readiness

### 8.1 Hasil CI GitHub Actions (PR #5–#9)

Kedua workflow resmi (`.github/workflows/e2e-phase-b.yml` dan `.github/workflows/e2e-security-negative.yml`) berjalan dengan hasil **`success` 100%** pada setiap PR:

| PR | Ruang Lingkup | E2E Security & Negative Audit | E2E Phase B (Playwright Browser Audit) |
| --- | --- | --- | --- |
| **PR #5** | Master Data Security & Accounting Guards | `53167866255` — `success` | `53167863243` — `success` |
| **PR #6** | Supplier Master, B2B Onboarding & POS Device Config | `53169553879` — `success` | `53169550899` — `success` |
| **PR #7** | Hybrid Idempotency, Real AR Aging, Multi-Invoice & CSV Mapping | `53171422665` — `success` | `53171419465` — `success` |
| **PR #8** | Postgres Atomic Parity, Branch Isolation, Tax Split & `X-Request-Id` | `53174374134` — `success` | `53174371175` — `success` |
| **PR #9** | `POS_RETURN_RESTOCK`, QRIS `#1040`, AP/GRNI Reconcile & 30K-SKU Scale | `53176088548` — `success` | `53176085632` — `success` |

### 8.2 Cakupan Skrip Verifikasi Repositori (`scripts/`)

| Skrip | Tujuan | Cara Menjalankan |
| --- | --- | --- |
| `scripts/e2e-phase-b.mjs` | Smoke & layout audit browser Playwright lintas modul | Via workflow `e2e-phase-b.yml` atau lokal |
| `scripts/e2e-security-negative.mjs` | `13/13` skenario negatif keamanan API (RBAC, IDOR, auth, period lock, tamper) | Via workflow `e2e-security-negative.yml` atau lokal |
| `scripts/smoke-postgres-parity.mjs` | Uji commit atomik `cloud_sql` & forced rollback parity | `DATABASE_URL="<neon-staging>" node scripts/smoke-postgres-parity.mjs` |
| `scripts/verify-pr5-pr9-regression.mjs` | Gate regresi terarah PR #5–#9 (localhost-only, zero hardcoded secrets) | `E2E_OWNER_USER="<u1>" E2E_OWNER_PASS="<p1>" node scripts/verify-pr5-pr9-regression.mjs` |

### 8.3 Audit Statis & Kesiapan Skala 30K-SKU

- **Tipe & Transpilasi:** Seluruh file `server.ts`, `src/db/erpRepository.ts`, `src/db/pool.ts`, dan 9 file frontend PR #5–#7 lulus `Bun.Transpiler` dengan kontrak tipe yang konsisten.
- **Performa Katalog 30K-SKU:** Endpoint katalog utama (`GET /api/pos/products`, `GET /api/admin/inventory`, `GET /api/b2b/products`) sudah beralih dari `O(N²)` `.find()` menjadi `Map` `O(1)` dengan *pre-enrichment slicing* dan header `X-Total-Count`, sehingga payload dan latensi respons tetap terkendali pada katalog besar.
- **Transaksi Konkuren (`1K-tx`):** Dilindungi `inventoryConcurrencyManager.runWithLock(...)`, *hybrid idempotency* (`sync_idempotency_log`), serta transaksi atomik PostgreSQL.

---

## 9. Production Cutover Checklist & Post-Pilot Roadmap

### 9.1 Checklist Cutover Produksi (Wajib Sebelum Login Live)

- [ ] **1. Verifikasi Lokal Laptop:** Jalankan `./node_modules/.bin/tsc --noEmit`, `npm run build`, dan `node ./scripts/verify-pr5-pr9-regression.mjs` terhadap server lokal terisolasi (`DATABASE_URL="" PGHOST="" NODE_ENV=test`).
- [ ] **2. Migrasi Manual Idempoten Neon Cloud SQL:** Eksekusi `sql/cloudsql_schema.sql` pada database Neon **staging** dan **produksi** yang sudah ada agar tabel baru `suppliers` (PR #6) dan seluruh indeks tersedia (karena fast-path `ensureSchemaAndSeed` melewati DDL saat `erp_runtime_state` sudah berisi row).
- [ ] **3. Smoke Test Paritas PostgreSQL Staging:** Jalankan `DATABASE_URL="<neon-staging-connection-string>" node ./scripts/smoke-postgres-parity.mjs` (jangan pernah dijalankan destruktif pada DB produksi).
- [ ] **4. Rotasi Seed & Kredensial:** Ganti seluruh password default 15 akun `SYS-USR-00..14`, Supervisor PIN, serta secret environment (`<REDACTED>`: signing key, QRIS webhook secret, SMTP password, WhatsApp access token).
- [ ] **5. Pengamanan Vercel & Monitoring:** Aktifkan **2FA Vercel**, pastikan `NODE_ENV=production` agar `/api/qris/simulate-pay` otomatis terkunci (`403`), dan pantau `GET /api/admin/system/health` (`glBalanced`, `inventorySubledgerDriftIDR`, `coa2010BalanceIDR` vs `billedPlusUnbilledGrniIDR`).
- [ ] **6. Onboarding Cabang Pertama:** Ikuti urutan setup Master Data §4.2, lalu kunci `accountingLockBeforeDate` sebelum transaksi operasional dimulai.

### 9.2 Roadmap Pasca-Pilot (`v1.x` & Upsell)

- **v1.1 (Reliability & CI):** Tambahkan langkah eksplisit `tsc --noEmit` dan `npm run build` di GitHub Actions CI, serta upgrade actions Node.js 20 ke Node.js 24 sebelum jadwal deprecasi runner GitHub.
- **v1.2 (Tax & Payment Automation):** Integrasi penuh konektor produksi e-Faktur CoreTax API, payment gateway QRIS/VA produksi dengan rekonsiliasi mutasi bank otomatis, dan notifikasi jatuh tempo `H-3`/`OVERDUE` via WhatsApp/SMTP gateway.
- **v1.3 (Multi-Store Analytics & AI):** Dashboard benchmarking antar cabang, auto-PO berbasis *Smart Demand Forecast* lintas musiman, dan pelaporan konsolidasi multi-entitas/multi-currency.
