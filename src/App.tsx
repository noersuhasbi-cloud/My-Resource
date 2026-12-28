/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { HeritageStory } from './components/HeritageStory';
import { StoreLocations } from './components/StoreLocations';
import { ProductCatalog } from './components/ProductCatalog';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { CustomerPortal } from './components/CustomerPortal';
import { B2BWholesalePortal } from './components/B2BWholesalePortal';
import { Footer } from './components/Footer';
import { ToastContainer, ToastMessage } from './components/Toast';

import {
  CartItem,
  Product,
  StoreLocation,
  CustomerAccount,
  Order,
  OrderStatus,
  StoreOperationalStatus,
  UserRole,
  StaffShiftSession,
  B2BCustomer,
  B2BCartItem,
  B2BWholesaleOrder,
  GiroPaymentRecord,
  CompanyPublicBranding,
} from './types';
import { STORE_LOCATIONS, PRODUCTS, INITIAL_DEMO_ACCOUNT, INITIAL_ORDERS } from './data/mockData';
import { AdminDashboard } from './components/AdminDashboard/AdminDashboard';
import { AdminLogin } from './components/AdminLogin';
import { apiClient } from './services/apiClient';
import { I18nProvider, useTranslation } from './i18n/I18nContext';

type PortalView = 'customer' | 'admin_login' | 'admin_erp';

export default function App() {
  return (
    <I18nProvider>
      <AppInner />
    </I18nProvider>
  );
}

function AppInner() {
  // Portal & Role View Separation ('customer' storefront vs 'admin_login' gate vs 'admin_erp' portal)
  // Session & Bearer token live strictly in memory and restore on reload via HttpOnly cookie (/api/auth/session)
  const [adminSession, setAdminSession] = useState<StaffShiftSession | null>(null);
  const adminSessionRef = useRef<StaffShiftSession | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(true);

  const [enableB2BAndStorefrontPortal, setEnableB2BAndStorefrontPortal] = useState<boolean>(false);
  const [companyBranding, setCompanyBranding] = useState<CompanyPublicBranding | null>(null);

  const [storefrontMode, setStorefrontMode] = useState<'b2c' | 'b2b'>(() => {
    try {
      const hash = window.location.hash;
      if (hash === '#b2b' || hash === '#wholesale') return 'b2b';
    } catch {}
    return 'b2c';
  });

  const [portalView, setPortalView] = useState<PortalView>('admin_login');

  const { setActiveUserId } = useTranslation();

  useEffect(() => {
    adminSessionRef.current = adminSession;
    const scopedUserKey = adminSession?.userId || adminSession?.email || null;
    setActiveUserId(scopedUserKey);
  }, [adminSession, setActiveUserId]);

  // Bootstrap verified session from server HttpOnly cookie on mount (eliminates stale localStorage 401 kickout loops)
  useEffect(() => {
    let active = true;
    try {
      localStorage.removeItem('grocemart_admin_session');
      localStorage.removeItem('grocemart_auth_token');
    } catch {}

    apiClient
      .getAuthSession()
      .then((res) => {
        if (!active) return;
        if (res?.authenticated && res.session) {
          adminSessionRef.current = res.session;
          setAdminSession(res.session);
          const hash = window.location.hash;
          if (hash !== '#admin-login' && hash !== '#b2b' && hash !== '#wholesale' && hash !== '#storefront' && hash !== '#home') {
            setPortalView('admin_erp');
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsRestoringSession(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Keep portal view in sync with URL hash & feature flag
  useEffect(() => {
    const handleHashSync = () => {
      const hash = window.location.hash;
      const activeSession = adminSessionRef.current;
      if (hash === '#admin' || hash === '#erp' || hash === '#staff' || hash === '#pos') {
        if (activeSession) {
          setPortalView((prev) => (prev === 'admin_erp' ? prev : 'admin_erp'));
        } else {
          setPortalView((prev) => (prev === 'admin_login' ? prev : 'admin_login'));
        }
      } else if (hash === '#admin-login') {
        setPortalView((prev) => (prev === 'admin_login' ? prev : 'admin_login'));
      } else if (enableB2BAndStorefrontPortal && (hash === '#b2b' || hash === '#wholesale')) {
        setPortalView((prev) => (prev === 'customer' ? prev : 'customer'));
        setStorefrontMode((prev) => (prev === 'b2b' ? prev : 'b2b'));
      } else if (enableB2BAndStorefrontPortal && (hash === '#storefront' || hash === '#home')) {
        setPortalView((prev) => (prev === 'customer' ? prev : 'customer'));
        setStorefrontMode((prev) => (prev === 'b2c' ? prev : 'b2c'));
      } else if (!enableB2BAndStorefrontPortal) {
        const targetView: PortalView = activeSession ? 'admin_erp' : 'admin_login';
        setPortalView((prev) => (prev === targetView ? prev : targetView));
      }
    };

    window.addEventListener('hashchange', handleHashSync);
    return () => window.removeEventListener('hashchange', handleHashSync);
  }, [enableB2BAndStorefrontPortal]);

  const [storeStatus, setStoreStatus] = useState<StoreOperationalStatus | null>(null);
  const [syncedStoreLocations, setSyncedStoreLocations] = useState<StoreLocation[]>(STORE_LOCATIONS);

  // Sync store operational status, portal flag & per-outlet closures from backend
  useEffect(() => {
    let active = true;
    const LEGACY_TO_OUTLET: Record<string, string> = {
      'store-sby-dharmahusada': 'store-sby-gubeng',
      'store-bdg-riau': 'store-bdg-dago',
      'store-bali-sanur': 'store-bali-canggu',
    };
    Promise.all([
      apiClient.getStoreStatus().catch(() => null),
      apiClient.getStoreOutlets().catch(() => []),
    ]).then(([statusRes, outletsRes]) => {
      if (!active) return;
      if (statusRes) {
        setStoreStatus((prev) => (JSON.stringify(prev) === JSON.stringify(statusRes) ? prev : statusRes));
        if (statusRes.primaryCompany) {
          setCompanyBranding(statusRes.primaryCompany);
        }
        const flagEnabled = Boolean(statusRes.enableB2BFeatures ?? statusRes.enableB2BAndStorefrontPortal);
        setEnableB2BAndStorefrontPortal((prev) => (prev === flagEnabled ? prev : flagEnabled));
        if (flagEnabled) {
          const hash = window.location.hash;
          if (hash === '#b2b' || hash === '#wholesale') {
            setStorefrontMode('b2b');
            setPortalView('customer');
          } else if (hash === '#storefront' || hash === '#home') {
            setStorefrontMode('b2c');
            setPortalView('customer');
          }
        }
      }
      if (Array.isArray(outletsRes) && outletsRes.length > 0) {
        setSyncedStoreLocations((prev) => {
          const next = STORE_LOCATIONS.map((loc) => {
            const mappedId = LEGACY_TO_OUTLET[loc.id] || loc.id;
            const live = outletsRes.find((o) => o.storeId === loc.id || o.storeId === mappedId);
            return live
              ? {
                  ...loc,
                  isEmergencyClosed: live.isEmergencyClosed,
                  closureReason: live.closureReason,
                }
              : loc;
          });
          return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
        });
      }
    });
    const onBrandingUpdated = (ev: Event) => {
      const customEv = ev as CustomEvent<CompanyPublicBranding | undefined>;
      if (customEv.detail) {
        setCompanyBranding(customEv.detail);
      } else {
        apiClient
          .getStoreStatus()
          .then((res) => {
            if (res?.primaryCompany) setCompanyBranding(res.primaryCompany);
          })
          .catch(() => {});
      }
    };
    window.addEventListener('grocemart-company-branding-updated', onBrandingUpdated);
    return () => {
      active = false;
      window.removeEventListener('grocemart-company-branding-updated', onBrandingUpdated);
    };
  }, []);

  // 1. Toast notifications state
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((title: string, message?: string, image?: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    setToasts((prev) => [...prev, { id, title, message, image }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    let lastRevokeHandledAt = 0;
    const onSessionRevoked = (ev: Event) => {
      if (!adminSessionRef.current) return;
      const now = Date.now();
      if (now - lastRevokeHandledAt < 1500) return;
      lastRevokeHandledAt = now;
      const customEv = ev as CustomEvent<{ message?: string }>;
      apiClient.setOperatorContext(null);
      adminSessionRef.current = null;
      setAdminSession(null);
      window.location.hash = '#admin-login';
      setPortalView('admin_login');
      showToast(
        'Session Revoked / Expired',
        customEv.detail?.message || 'Your session ended due to single-session policy or timeout. Please log in again.'
      );
    };
    window.addEventListener('grocemart-session-revoked', onSessionRevoked);
    return () => window.removeEventListener('grocemart-session-revoked', onSessionRevoked);
  }, [showToast]);

  // 1. Cart state with localStorage
  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('grocemart_cart');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      // Fallback
    }
    // Initial friendly default basket (Butterhead lettuce & Sourdough loaf)
    return [
      { product: PRODUCTS[0], quantity: 1 },
      { product: PRODUCTS[3], quantity: 1 },
    ];
  });

  // 2. Customer account state with localStorage
  const [customerAccount, setCustomerAccount] = useState<CustomerAccount | null>(() => {
    try {
      const saved = localStorage.getItem('grocemart_customer');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      // Fallback
    }
    return INITIAL_DEMO_ACCOUNT;
  });

  // 3. Orders state with localStorage
  const [orders, setOrders] = useState<Order[]>(() => {
    try {
      const saved = localStorage.getItem('grocemart_orders');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      // Fallback
    }
    return INITIAL_ORDERS;
  });

  // Hydrate B2C customer session & orders via REST API when Storefront portal is active
  useEffect(() => {
    if (!enableB2BAndStorefrontPortal || portalView !== 'customer') return;
    let active = true;
    apiClient
      .customerGetSession()
      .then((res) => {
        if (!active) return;
        if (res?.authenticated && res.account) {
          setCustomerAccount(res.account);
          if (Array.isArray(res.orders) && res.orders.length > 0) {
            setOrders(res.orders);
          }
        }
      })
      .catch((err) => {
        console.warn('[CustomerPortal] Session hydration failed:', err instanceof Error ? err.message : err);
      });
    return () => {
      active = false;
    };
  }, [enableB2BAndStorefrontPortal, portalView]);

  // 4. Modals & Drawers state
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [isPortalOpen, setIsPortalOpen] = useState<boolean>(false);
  const [trackingOrderId, setTrackingOrderId] = useState<string | undefined>(undefined);
  const [portalInitialTab, setPortalInitialTab] = useState<
    'profile' | 'orders' | 'track' | 'suggestions' | 'b2b_credit' | 'b2b_orders' | 'b2b_profile' | undefined
  >(undefined);

  // 4b. B2B Wholesale state & persistence
  const [b2bCustomers, setB2bCustomers] = useState<B2BCustomer[]>([]);
  const [selectedB2bCustomerId, setSelectedB2bCustomerId] = useState<string>('B2B-CUST-001');
  const [b2bOrders, setB2bOrders] = useState<B2BWholesaleOrder[]>([]);
  const [giroRecords, setGiroRecords] = useState<GiroPaymentRecord[]>([]);
  const [b2bCartItems, setB2bCartItems] = useState<B2BCartItem[]>(() => {
    try {
      const saved = localStorage.getItem('grocemart_b2b_cart');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });
  const [isB2bCartOpen, setIsB2bCartOpen] = useState<boolean>(false);

  // Sync B2B Wholesale Initial Data only when B2B/Storefront portal is active
  useEffect(() => {
    if (!enableB2BAndStorefrontPortal || portalView !== 'customer') return;
    let active = true;
    Promise.all([
      apiClient.getB2BCustomers(),
      apiClient.getB2BOrders(),
      apiClient.getGiroRecords(),
    ])
      .then(([custs, ords, giros]) => {
        if (!active) return;
        setB2bCustomers(custs);
        setB2bOrders(ords);
        setGiroRecords(giros);
      })
      .catch((err) => {
        console.warn('Initial B2B data fetch notice:', err);
      });
    return () => {
      active = false;
    };
  }, [enableB2BAndStorefrontPortal, portalView]);

  // Persist B2B Cart
  useEffect(() => {
    try {
      localStorage.setItem('grocemart_b2b_cart', JSON.stringify(b2bCartItems));
    } catch (e) {}
  }, [b2bCartItems]);

  // B2B Giro Action Handlers
  const handleClearGiro = async (giroId: string) => {
    try {
      const res = await apiClient.clearGiro(giroId);
      setGiroRecords((prev) => prev.map((g) => (g.id === giroId ? res.giro : g)));
      const [custs, ords] = await Promise.all([
        apiClient.getB2BCustomers(),
        apiClient.getB2BOrders(),
      ]);
      setB2bCustomers(custs);
      setB2bOrders(ords);
      showToast('Kliring Bilyet Giro Sukses', `Warkat ${giroId} telah dicairkan ke Rekening Bank Operasional.`);
    } catch (err: any) {
      showToast('Gagal Kliring Giro', err.message || String(err));
    }
  };

  const handleBounceGiro = async (giroId: string) => {
    try {
      const res = await apiClient.bounceGiro(giroId, 'Tolakan Kliring: Saldo Giro Bank Tidak Mencukupi');
      setGiroRecords((prev) => prev.map((g) => (g.id === giroId ? res.giro : g)));
      const [custs, ords] = await Promise.all([
        apiClient.getB2BCustomers(),
        apiClient.getB2BOrders(),
      ]);
      setB2bCustomers(custs);
      setB2bOrders(ords);
      showToast('Tolakan Giro Tercatat', 'Akun dibekukan (Auto-Credit Lock) & denda administratif Rp 150.000 diterapkan.');
    } catch (err: any) {
      showToast('Gagal Tolakan Giro', err.message || String(err));
    }
  };

  // 5. Store & Delivery preferences
  const [selectedPickupStoreId, setSelectedPickupStoreId] = useState<string>(STORE_LOCATIONS[0].id);
  const selectedPickupStore = syncedStoreLocations.find((s) => s.id === selectedPickupStoreId) || syncedStoreLocations[0];
  const setSelectedPickupStore = (store: StoreLocation) => setSelectedPickupStoreId(store.id);
  const [deliveryMethod, setDeliveryMethod] = useState<'instant' | 'scheduled' | 'pickup'>('instant');
  const [voucherCode, setVoucherCode] = useState<string>('');
  const [appliedDiscount, setAppliedDiscount] = useState<number>(0);

  // 6. Navigation active section
  const [activeSection, setActiveSection] = useState<string>('hero');

  // Persist cart
  useEffect(() => {
    try {
      localStorage.setItem('grocemart_cart', JSON.stringify(cartItems));
    } catch (e) {}
  }, [cartItems]);

  // Persist customer account
  useEffect(() => {
    try {
      if (customerAccount) {
        localStorage.setItem('grocemart_customer', JSON.stringify(customerAccount));
      } else {
        localStorage.removeItem('grocemart_customer');
      }
    } catch (e) {}
  }, [customerAccount]);

  // Persist orders
  useEffect(() => {
    try {
      localStorage.setItem('grocemart_orders', JSON.stringify(orders));
    } catch (e) {}
  }, [orders]);

  // Cart operations
  const handleAddToCart = (product: Product, quantity: number = 1) => {
    setCartItems((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + quantity }
            : item
        );
      }
      return [...prev, { product, quantity }];
    });
  };

  const handleUpdateQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      handleRemoveItem(productId);
      return;
    }
    setCartItems((prev) =>
      prev.map((item) =>
        item.product.id === productId ? { ...item, quantity } : item
      )
    );
  };

  const handleRemoveItem = (productId: string) => {
    setCartItems((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleApplyVoucher = async (code: string): Promise<{ success: boolean; message: string }> => {
    const normalized = code.trim().toUpperCase();
    try {
      const res = await apiClient.evaluatePromotions({
        cartItems: cartItems.map((c) => ({
          sku: c.product.sku,
          category: c.product.category,
          price: c.product.price,
          quantity: c.quantity,
        })),
        couponCode: normalized,
        memberTier: (customerAccount?.memberTier?.replace(' Member', '').toUpperCase() as any) || 'SILVER',
        memberId: customerAccount?.id,
      });
      const couponMatched = res?.appliedPromotions?.some((p) => p.ruleCode?.toUpperCase() === normalized);
      if (res && res.totalPromoDiscountIDR > 0 && couponMatched) {
        setVoucherCode(normalized);
        setAppliedDiscount(res.totalPromoDiscountIDR);
        const desc = res.appliedPromotions?.[0]?.name || `Rp ${res.totalPromoDiscountIDR.toLocaleString('id-ID')} discount`;
        showToast(`Voucher Applied: ${normalized}`, desc);
        return { success: true, message: `Voucher ${normalized} applied: Rp ${res.totalPromoDiscountIDR.toLocaleString('id-ID')} off!` };
      }
    } catch {
      // Offline fallback for standard storefront promo codes
      if (normalized === 'GROCEFRESH') {
        setVoucherCode('GROCEFRESH');
        setAppliedDiscount(10000);
        showToast('Voucher Applied: GROCEFRESH', 'Rp 10.000 discount applied to order');
        return { success: true, message: 'Voucher GROCEFRESH applied: Rp 10.000 off your order!' };
      }
      if (normalized === 'FREEDELIVERY') {
        setVoucherCode('FREEDELIVERY');
        setAppliedDiscount(15000);
        showToast('Voucher Applied: FREEDELIVERY', 'Free courier delivery waiver active');
        return { success: true, message: 'Voucher FREEDELIVERY applied: Free delivery waiver active!' };
      }
    }
    return { success: false, message: 'Invalid or ineligible voucher code. Try GROCEFRESH or FREEDELIVERY.' };
  };

  const handleRemoveVoucher = () => {
    setVoucherCode('');
    setAppliedDiscount(0);
    showToast('Voucher Removed', 'Order recalculated at standard rate');
  };

  const handleProceedToCheckout = () => {
    // Strict Store Closed Validation Check
    if (storeStatus && (!storeStatus.isOpen || storeStatus.isHolidayMode)) {
      showToast(
        'Storefront Network Closed',
        storeStatus.noticeBanner || 'Retail network is currently closed. Online checkout is temporarily paused.'
      );
      return;
    }

    if (deliveryMethod === 'pickup' && selectedPickupStore) {
      if (selectedPickupStore.isEmergencyClosed) {
        showToast(
          'Selected Outlet Closed',
          `${selectedPickupStore.name} is currently under emergency closure. Please select an alternate branch for pickup.`
        );
        return;
      }
    }

    setIsCartOpen(false);
    setIsCheckoutOpen(true);
  };

  const handleOrderSuccess = (newOrder: Order) => {
    setOrders((prev) => [newOrder, ...prev]);

    // Reward loyalty points to customer
    if (customerAccount) {
      const earnedPoints = Math.floor(newOrder.total / 1000);
      setCustomerAccount({
        ...customerAccount,
        grocePoints: customerAccount.grocePoints + earnedPoints,
      });
      showToast('Order Paid with QRIS!', `Earned +${earnedPoints} GrocePoints for this order!`);
    } else {
      showToast('Order Paid with QRIS!', `Order #${newOrder.id} confirmed!`);
      // Auto-create customer profile for verified tracking access
      if (newOrder.customerEmail) {
        setCustomerAccount({
          id: newOrder.userId || `cust-${Date.now().toString().slice(-4)}`,
          name: newOrder.customerName || 'Customer',
          email: newOrder.customerEmail,
          phone: newOrder.customerPhone || '+62 812 0000 0000',
          memberTier: 'Silver Member',
          grocePoints: Math.floor(newOrder.total / 1000),
          memberSince: 'Today',
          savedAddresses: newOrder.deliveryAddress ? [
            {
              id: 'addr-default',
              label: newOrder.deliveryAddress.label || 'Home',
              recipient: newOrder.deliveryAddress.recipient || newOrder.customerName,
              phone: newOrder.deliveryAddress.phone || newOrder.customerPhone,
              addressLine: newOrder.deliveryAddress.addressLine || '',
              city: newOrder.deliveryAddress.city || 'Jakarta',
              postalCode: '10220',
              isDefault: true,
            }
          ] : []
        });
      }
    }

    // Persist order to backend REST store when B2C storefront portal is active
    if (enableB2BAndStorefrontPortal && portalView === 'customer') {
      apiClient.customerSaveOrder(newOrder).catch((err) => {
        console.warn('[CustomerPortal] Order persistence failed:', err instanceof Error ? err.message : err);
      });
    }

    // Clear cart & voucher
    setCartItems([]);
    setVoucherCode('');
    setAppliedDiscount(0);
  };

  const handleOpenOrderTracking = (orderId: string) => {
    setTrackingOrderId(orderId);
    setIsPortalOpen(true);
  };

  const handleReorder = (order: Order) => {
    setCartItems(order.items);
    setIsCartOpen(true);
  };

  const handleUpdateOrderStatus = (orderId: string, nextStatus: OrderStatus) => {
    const updatedOrders = orders.map((ord) => {
      if (ord.id !== orderId) return ord;

      const updatedTimeline = ord.timeline.map((step) => {
        if (
          step.status === nextStatus ||
          (nextStatus === 'ready_for_pickup' && (step.status === 'ready_for_pickup' || step.status === 'in_transit')) ||
          (nextStatus === 'in_transit' && (step.status === 'ready_for_pickup' || step.status === 'in_transit'))
        ) {
          return {
            ...step,
            completed: true,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
        }
        return step;
      });

      return {
        ...ord,
        status: nextStatus,
        timeline: updatedTimeline,
      };
    });

    setOrders(updatedOrders);

    // Sync order status update via REST API when B2C storefront portal is active
    const changed = updatedOrders.find((o) => o.id === orderId);
    if (changed && enableB2BAndStorefrontPortal && portalView === 'customer') {
      apiClient.customerUpdateOrderStatus(orderId, nextStatus, changed.timeline).catch((err) => {
        console.warn('[CustomerPortal] Order status sync failed:', err instanceof Error ? err.message : err);
      });
    }
  };

  // Smooth scroll handler
  const handleNavigate = (sectionId: string) => {
    setActiveSection(sectionId);
    if (sectionId === 'tracking') {
      setIsPortalOpen(true);
      return;
    }
    const elem = document.getElementById(sectionId);
    if (elem) {
      elem.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleAdminLoginSuccess = (session: StaffShiftSession, token?: string) => {
    apiClient.setOperatorContext({ ...session, authToken: token });
    adminSessionRef.current = session;
    setAdminSession(session);
    setPortalView('admin_erp');
    window.location.hash = session.userRole === 'cashier' ? '#pos' : '#admin';
  };

  const handleAdminLogout = () => {
    apiClient.adminLogout().catch(() => {});
    apiClient.setOperatorContext(null);
    adminSessionRef.current = null;
    setAdminSession(null);
    window.location.hash = '#admin-login';
    setPortalView('admin_login');
    showToast('ERP Workstation Locked', 'Session ended. Log in to regain access.');
  };

  const handleExitToStorefront = () => {
    if (!enableB2BAndStorefrontPortal) return;
    window.location.hash = '#storefront';
    setPortalView('customer');
  };

  if (isRestoringSession && !adminSession && portalView !== 'customer') {
    return (
      <div className="min-h-screen flex items-center justify-center font-sans bg-[#EEF2F0] dark:bg-[#06100D] text-[#18221D] dark:text-slate-100 gm-surface gm-daylight-canvas">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[#0F4C3A]/30 border-t-[#0F4C3A] dark:border-emerald-400/30 dark:border-t-emerald-400 rounded-full animate-spin" />
          <p className="text-[13px] font-medium text-gray-600 dark:text-slate-400">Memverifikasi sesi kerja...</p>
        </div>
      </div>
    );
  }

  // 1. DEDICATED ADMIN LOGIN SCREEN (AUTHENTICATION GATE)
  if (portalView === 'admin_login' || (!enableB2BAndStorefrontPortal && !adminSession)) {
    return (
      <div key="portal-admin-login" className="min-h-screen flex flex-col font-sans selection:bg-[#0F4C3A] selection:text-white gm-surface gm-daylight-canvas gm-view-enter">
        <AdminLogin
          onLoginSuccess={handleAdminLoginSuccess}
          onReturnToStorefront={handleExitToStorefront}
          onShowToast={showToast}
          enableB2BAndStorefrontPortal={enableB2BAndStorefrontPortal}
          companyBranding={companyBranding}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  // 2. ADMIN ERP PORTAL (LOCKED BEHIND AUTHENTICATION GATE)
  if (portalView === 'admin_erp' || !enableB2BAndStorefrontPortal) {
    // If not authenticated, force redirect to Login Gate
    if (!adminSession) {
      return (
        <div key="portal-admin-gate" className="min-h-screen flex flex-col font-sans selection:bg-[#0F4C3A] selection:text-white gm-surface gm-daylight-canvas gm-view-enter">
          <AdminLogin
            onLoginSuccess={handleAdminLoginSuccess}
            onReturnToStorefront={handleExitToStorefront}
            onShowToast={showToast}
            enableB2BAndStorefrontPortal={enableB2BAndStorefrontPortal}
            companyBranding={companyBranding}
          />
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </div>
      );
    }

    return (
      <div key="portal-admin-erp" className="min-h-screen flex flex-col font-sans selection:bg-[#0F4C3A] selection:text-white gm-surface gm-daylight-canvas gm-view-enter">
        <AdminDashboard
          key={adminSession.userId || adminSession.email || adminSession.userRole}
          initialStaffSession={adminSession}
          onCloseToStorefront={handleExitToStorefront}
          onLogout={handleAdminLogout}
          onShowToast={showToast}
          enableB2BAndStorefrontPortal={enableB2BAndStorefrontPortal}
          companyBranding={companyBranding}
          onErpSettingsUpdated={(cfg) => {
            const nextFlag = Boolean(cfg?.enableB2BFeatures ?? cfg?.enableB2BAndStorefrontPortal);
            setEnableB2BAndStorefrontPortal((prev) => (prev === nextFlag ? prev : nextFlag));
          }}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  // 3. PUBLIC CUSTOMER STOREFRONT
  return (
    <div key="portal-customer" className="min-h-screen bg-stone-50 dark:bg-[#06100D] text-stone-900 dark:text-slate-100 flex flex-col font-sans selection:bg-emerald-800 selection:text-white gm-surface gm-daylight-canvas gm-view-enter">
      {/* Top Navigation - Customer only, completely removed Admin HQ shortcut */}
      <Header
        cartItems={cartItems}
        b2bCartItems={b2bCartItems}
        onOpenCart={() => {
          if (storefrontMode === 'b2b') {
            setIsB2bCartOpen(true);
          } else {
            setIsCartOpen(true);
          }
        }}
        onOpenPortal={() => {
          setPortalInitialTab(storefrontMode === 'b2b' ? 'b2b_credit' : 'profile');
          setIsPortalOpen(true);
        }}
        storeStatus={storeStatus}
        activeSection={activeSection}
        onNavigate={handleNavigate}
        isLoggedIn={!!customerAccount}
        customerName={customerAccount?.name}
        memberTier={customerAccount?.memberTier}
        b2bCustomerName={
          b2bCustomers.find((c) => c.id === selectedB2bCustomerId)?.companyName || 'Toko Berkah Mandiri'
        }
        b2bCustomerTier={
          b2bCustomers.find((c) => c.id === selectedB2bCustomerId)?.tier || 'Agen Grosir'
        }
        storefrontMode={storefrontMode}
        onToggleStorefrontMode={(mode) => setStorefrontMode(mode)}
      />

      <main className="flex-1">
        <div key={storefrontMode} className="gm-view-enter">
        {storefrontMode === 'b2b' ? (
          <B2BWholesalePortal
            onBackToRetailStorefront={() => setStorefrontMode('b2c')}
            onShowToast={showToast}
            isCartOpen={isB2bCartOpen}
            onCloseCart={() => setIsB2bCartOpen(false)}
            onOpenCart={() => setIsB2bCartOpen(true)}
            cartItems={b2bCartItems}
            onUpdateCartItems={setB2bCartItems}
            onOpenCustomerPortal={(tab) => {
              setPortalInitialTab(tab);
              setIsPortalOpen(true);
            }}
            customers={b2bCustomers}
            selectedCustomerId={selectedB2bCustomerId}
            onSelectCustomerId={setSelectedB2bCustomerId}
            b2bOrders={b2bOrders}
            onUpdateB2bOrders={setB2bOrders}
          />
        ) : (
          <>
            {/* Hero Section */}
            <HeroSection
              onNavigateToCatalog={() => handleNavigate('catalog')}
              onNavigateToStores={() => handleNavigate('stores')}
              onNavigateToStory={() => handleNavigate('story')}
            />

            {/* Heritage & 28-Year Story Section */}
            <HeritageStory />

            {/* Store Locations Directory */}
            <StoreLocations
              stores={syncedStoreLocations}
              selectedPickupStore={selectedPickupStore}
              onSelectPickupStore={(store) => {
                setSelectedPickupStore(store);
              }}
              onShopStoreGroceries={(store) => {
                setSelectedPickupStore(store);
                handleNavigate('catalog');
              }}
            />

            {/* Fresh Groceries Catalog */}
            <ProductCatalog
              cartItems={cartItems}
              onAddToCart={handleAddToCart}
              onUpdateQuantity={handleUpdateQuantity}
              selectedStore={selectedPickupStore}
              onShowToast={showToast}
            />
          </>
        )}
        </div>
      </main>

      {/* Corporate & Retail Footer */}
      <Footer
        onNavigate={handleNavigate}
        onOpenPortal={() => setIsPortalOpen(true)}
        onOpenAdminLogin={() => {
          if (adminSession) {
            window.location.hash = '#admin';
            setPortalView('admin_erp');
          } else {
            window.location.hash = '#admin-login';
            setPortalView('admin_login');
          }
        }}
      />

      {/* Toast Feedback Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Cart Drawer Slide-Over */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cartItems}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onProceedToCheckout={handleProceedToCheckout}
        deliveryMethod={deliveryMethod}
        onChangeDeliveryMethod={setDeliveryMethod}
        storeLocations={syncedStoreLocations}
        selectedPickupStore={selectedPickupStore}
        onSelectPickupStore={setSelectedPickupStore}
        voucherCode={voucherCode}
        appliedDiscount={appliedDiscount}
        onApplyVoucher={handleApplyVoucher}
        onRemoveVoucher={handleRemoveVoucher}
        storeStatus={storeStatus}
      />

      {/* QRIS Checkout Modal */}
      <CheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        items={cartItems}
        deliveryMethod={deliveryMethod}
        selectedPickupStore={selectedPickupStore}
        appliedDiscount={appliedDiscount}
        voucherCode={voucherCode}
        customerAccount={customerAccount}
        storeStatus={storeStatus}
        onOrderSuccess={handleOrderSuccess}
        onOpenOrderTracking={handleOpenOrderTracking}
      />

      {/* Customer Portal & Live Order Tracking Modal */}
      <CustomerPortal
        isOpen={isPortalOpen}
        onClose={() => {
          setIsPortalOpen(false);
          setTrackingOrderId(undefined);
          setPortalInitialTab(undefined);
        }}
        customerAccount={customerAccount}
        onLogin={(acc) => setCustomerAccount(acc)}
        onLogout={() => {
          setCustomerAccount(null);
          if (enableB2BAndStorefrontPortal) {
            apiClient.customerLogout().catch((err) => {
              console.warn('[CustomerPortal] Logout request failed:', err instanceof Error ? err.message : err);
            });
          }
        }}
        onUpdateAccount={(acc) => {
          setCustomerAccount(acc);
          if (enableB2BAndStorefrontPortal) {
            apiClient.customerSaveAddresses(acc.savedAddresses || []).catch((err) => {
              console.warn('[CustomerPortal] Address save failed:', err instanceof Error ? err.message : err);
            });
          }
        }}
        orders={orders}
        onUpdateOrderStatus={handleUpdateOrderStatus}
        initialTrackingOrderId={trackingOrderId}
        onReorder={handleReorder}
        onAddToCart={handleAddToCart}
        storefrontMode={storefrontMode}
        b2bCustomers={b2bCustomers}
        selectedB2bCustomerId={selectedB2bCustomerId}
        onSelectB2bCustomerId={setSelectedB2bCustomerId}
        b2bOrders={b2bOrders}
        giroRecords={giroRecords}
        onClearGiro={handleClearGiro}
        onBounceGiro={handleBounceGiro}
        initialTab={portalInitialTab}
      />
    </div>
  );
}
