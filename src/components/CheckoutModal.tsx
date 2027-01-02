import React, { useState, useEffect, useRef } from 'react';
import type { CartItem, CustomerAccount, Order, StoreLocation, OrderTimelineStep, StoreOperationalStatus } from '../types/index.ts';
import { formatIDR, generateOrderId, generateQrisReference } from '../utils/formatters';
import { QRCodeSVG } from 'qrcode.react';
import confetti from 'canvas-confetti';
import { X, CheckCircle, QrCode, Truck, Store, Clock, ArrowRight, ShieldCheck, Download, ExternalLink, RefreshCw, AlertTriangle } from 'lucide-react';
import { apiClient } from '../services/apiClient';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  deliveryMethod: 'instant' | 'scheduled' | 'pickup';
  selectedPickupStore?: StoreLocation;
  appliedDiscount: number;
  voucherCode?: string;
  customerAccount?: CustomerAccount | null;
  storeStatus?: StoreOperationalStatus | null;
  onOrderSuccess: (order: Order) => void;
  onOpenOrderTracking: (orderId: string) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  items,
  deliveryMethod,
  selectedPickupStore,
  appliedDiscount,
  voucherCode,
  customerAccount,
  storeStatus,
  onOrderSuccess,
  onOpenOrderTracking,
}) => {
  // Step: 'details' -> 'qris_payment' -> 'success'
  const [step, setStep] = useState<'details' | 'qris_payment' | 'success'>('details');

  // Customer form details
  const [recipientName, setRecipientName] = useState<string>(customerAccount?.name || 'Sarah Wijaya');
  const [recipientEmail, setRecipientEmail] = useState<string>(customerAccount?.email || 'sarah.wijaya@example.com');
  const [recipientPhone, setRecipientPhone] = useState<string>(customerAccount?.phone || '+62 812 8899 4432');
  const [addressLine, setAddressLine] = useState<string>(
    customerAccount?.savedAddresses[0]?.addressLine || 'Jl. Suryo No. 42A, Kebayoran Baru, Jakarta Selatan'
  );
  const [deliveryNotes, setDeliveryNotes] = useState<string>('Please leave at front door / security guard.');
  const [deliverySlot, setDeliverySlot] = useState<string>('Immediate (within 45-60 mins)');

  // QRIS Payment state
  const [currentOrderId, setCurrentOrderId] = useState<string>('');
  const [qrisReference, setQrisReference] = useState<string>('');
  const [qrisPayloadString, setQrisPayloadString] = useState<string>('');
  const [qrisNmid, setQrisNmid] = useState<string>('');
  const [qrisMerchantName, setQrisMerchantName] = useState<string>('');
  const [qrisCountdownSeconds, setQrisCountdownSeconds] = useState<number>(900); // 15 minutes
  const [isSimulatingPayment, setIsSimulatingPayment] = useState<boolean>(false);
  const [isReservingOrder, setIsReservingOrder] = useState<boolean>(false);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [blockedNotice, setBlockedNotice] = useState<string>('');
  const reservedOrderRef = useRef<{ orderId: string; signature: string } | null>(null);

  // Standing Order / Seasonal Pre-Order DP Option
  const [enableStandingOrder, setEnableStandingOrder] = useState<boolean>(false);
  const [standingOrderType, setStandingOrderType] = useState<'WEEKLY_SUBSCRIPTION' | 'SEASONAL_PREORDER'>('WEEKLY_SUBSCRIPTION');
  const [standingScheduleDays, setStandingScheduleDays] = useState<string>('Monday, Thursday');
  const [standingTargetDate, setStandingTargetDate] = useState<string>(
    new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]
  );
  const [standingDpAmountIDR, setStandingDpAmountIDR] = useState<number>(0);

  // Sync customer account updates
  useEffect(() => {
    if (customerAccount) {
      setRecipientName(customerAccount.name);
      setRecipientEmail(customerAccount.email);
      setRecipientPhone(customerAccount.phone);
      if (customerAccount.savedAddresses.length > 0) {
        setAddressLine(customerAccount.savedAddresses[0].addressLine);
      }
    }
  }, [customerAccount]);

  // Reset modal step & notices whenever reopened
  useEffect(() => {
    if (isOpen) {
      setStep('details');
      setBlockedNotice('');
      setCompletedOrder(null);
      setIsSimulatingPayment(false);
    } else {
      reservedOrderRef.current = null;
    }
  }, [isOpen]);

  // QRIS Countdown timer
  useEffect(() => {
    let timer: any = null;
    if (step === 'qris_payment' && qrisCountdownSeconds > 0) {
      timer = setInterval(() => {
        setQrisCountdownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [step, qrisCountdownSeconds]);

  if (!isOpen) return null;

  const subtotal = items.reduce((acc, item) => acc + item.product.price * item.quantity, 0);
  const deliveryFee = deliveryMethod === 'pickup' ? 0 : deliveryMethod === 'instant' ? 15000 : 10000;
  const total = Math.max(0, subtotal + deliveryFee - appliedDiscount);
  const isNetworkClosed = !!(storeStatus && (!storeStatus.isOpen || storeStatus.isHolidayMode));
  const isPickupOutletClosed = !!(deliveryMethod === 'pickup' && selectedPickupStore?.isEmergencyClosed);
  const isStoreClosed = isNetworkClosed || isPickupOutletClosed;
  const storeClosureNotice = isNetworkClosed
    ? (storeStatus?.noticeBanner || 'GroceMart retail storefront network is currently closed. Online checkouts are temporarily paused.')
    : isPickupOutletClosed
    ? `Outlet '${selectedPickupStore?.name}' is under emergency closure (${selectedPickupStore?.closureReason || 'Maintenance'}). Orders cannot be collected from this branch.`
    : '';

  const formatCountdown = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleProceedToPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isStoreClosed) {
      setBlockedNotice(`Checkout Blocked: ${storeClosureNotice}`);
      return;
    }
    setBlockedNotice('');
    setIsReservingOrder(true);

    const orderSignature = JSON.stringify({
      storeId: selectedPickupStore?.id || 'store-jkt-senopati',
      deliveryMethod,
      items: items.map((i) => ({ sku: i.product.sku, qty: i.quantity })),
    });
    const newOrderId =
      reservedOrderRef.current && reservedOrderRef.current.signature === orderSignature
        ? reservedOrderRef.current.orderId
        : generateOrderId();
    setCurrentOrderId(newOrderId);

    try {
      // Reserve branch stock & enqueue omnichannel fulfillment order on backend
      await apiClient.createStorefrontOrder({
        orderId: newOrderId,
        storeId: selectedPickupStore?.id || 'store-jkt-senopati',
        fulfillmentType: deliveryMethod === 'pickup' ? 'PICKUP_IN_STORE' : 'DELIVERY',
        deliveryMethod,
        customerName: recipientName,
        customerEmail: recipientEmail,
        customerPhone: recipientPhone,
        deliveryAddress: addressLine,
        crmAccountId: customerAccount?.id,
        voucherCode,
        discount: appliedDiscount,
        deliveryFee,
        paymentStatus: 'pending',
        notes: deliveryNotes,
        items,
      });
      reservedOrderRef.current = { orderId: newOrderId, signature: orderSignature };
    } catch (err: any) {
      setIsReservingOrder(false);
      setBlockedNotice(err?.message || 'Unable to reserve inventory for your order. Please adjust quantities.');
      return;
    }

    try {
      // Connect to Open API endpoint on backend
      const res = await apiClient.generateQRIS(
        newOrderId,
        total,
        recipientName,
        recipientEmail,
        selectedPickupStore?.id
      );
      setQrisReference(res.qrisReference);
      setQrisPayloadString(res.qrPayloadString);
      setQrisNmid(res.nmid || '');
      setQrisMerchantName(res.merchantName || '');
      setQrisCountdownSeconds(900);
      setStep('qris_payment');
    } catch {
      // Graceful fallback for QRIS QR payload string after reservation succeeded
      const fallbackRef = generateQrisReference();
      const fallbackMerchant = (selectedPickupStore?.name || 'GROCEMART RETAIL').toUpperCase().slice(0, 25);
      const fallbackNmid = qrisNmid || 'UNCONFIGURED';
      setQrisReference(fallbackRef);
      setQrisMerchantName(fallbackMerchant);
      setQrisPayloadString(
        `00020101021226${String(38 + fallbackNmid.length).padStart(2, '0')}0016ID.GO.BI.QRIS0118936000020102003928174402${String(fallbackNmid.length).padStart(2, '0')}${fallbackNmid}0303UME52045411530336054${String(String(total).length).padStart(2, '0')}${total}5802ID59${String(fallbackMerchant.length).padStart(2, '0')}${fallbackMerchant}6007JAKARTA61051211062${String(newOrderId.length + 4).padStart(2, '0')}01${String(newOrderId.length).padStart(2, '0')}${newOrderId}6304ABCD`
      );
      setQrisCountdownSeconds(900);
      setStep('qris_payment');
    } finally {
      setIsReservingOrder(false);
    }
  };

  const handleSimulateQRISPayment = async () => {
    setIsSimulatingPayment(true);
    setBlockedNotice('');

    try {
      // Call backend open API to settle QRIS payment, deduct inventory, and record GL entries
      await apiClient.simulateQRISPayment({
        orderId: currentOrderId,
        amount: total,
        channel: 'BCA QRIS',
        customerName: recipientName,
        customerEmail: recipientEmail,
        storeId: selectedPickupStore?.id,
        discount: appliedDiscount,
        deliveryFee,
        items,
      });
      if (enableStandingOrder) {
        apiClient
          .createStandingOrder({
            type: standingOrderType,
            title:
              standingOrderType === 'SEASONAL_PREORDER'
                ? `Pre-Order Storefront (${recipientName})`
                : `Langganan Mingguan Storefront (${recipientName})`,
            crmAccountId: customerAccount?.id,
            customerName: recipientName,
            customerPhone: recipientPhone,
            customerEmail: recipientEmail,
            deliveryAddress: addressLine,
            storeId: selectedPickupStore?.id || 'store-jkt-senopati',
            scheduleDays:
              standingOrderType === 'WEEKLY_SUBSCRIPTION'
                ? standingScheduleDays
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)
                : [],
            targetFulfillmentDate:
              standingOrderType === 'SEASONAL_PREORDER' ? standingTargetDate : undefined,
            items: items.map((it) => ({
              sku: it.product.sku || it.product.id,
              productId: it.product.id,
              productName: it.product.name,
              quantity: it.quantity,
              unitPriceIDR: it.product.price,
            })),
            downPaymentIDR: standingOrderType === 'SEASONAL_PREORDER' ? standingDpAmountIDR : 0,
            dpMethod: 'BANK_QRIS',
            notes: `Created from Storefront Checkout #${currentOrderId}`,
          })
          .catch(() => {});
      }
    } catch (err: any) {
      setIsSimulatingPayment(false);
      setBlockedNotice(err?.message || 'QRIS settlement blocked by backend validation. Please review your order or outlet.');
      return;
    }

    setTimeout(() => {
      setIsSimulatingPayment(false);

      // Trigger celebration confetti
      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#065f46', '#10b981', '#f59e0b', '#fbbf24'],
        });
      } catch (err) {
        // Safe fallback
      }

      const timeline: OrderTimelineStep[] = [
        {
          status: 'placed',
          label: 'Order Placed',
          description: `Order registered via GroceMart Online Portal (${deliveryMethod === 'pickup' ? 'Store Pickup' : 'Express Delivery'}).`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          completed: true,
        },
        {
          status: 'paid',
          label: 'QRIS Payment Verified',
          description: `Settled via Bank Indonesia QRIS National Switch · Ref ${qrisReference}.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          completed: true,
        },
        {
          status: 'packing',
          label: 'Chilled Picking & Packing',
          description: `${selectedPickupStore?.name || 'GroceMart Senopati Hub'} is picking farm-fresh items into temperature-controlled totes.`,
          timestamp: 'In Progress',
          completed: false,
        },
        {
          status: deliveryMethod === 'pickup' ? 'ready_for_pickup' : 'in_transit',
          label: deliveryMethod === 'pickup' ? 'Ready for In-Store Pickup' : 'Dispatched with GroceFleet Courier',
          description: deliveryMethod === 'pickup' ? 'Present order ID at Click & Collect counter.' : 'Courier assigned with insulated refrigerated vehicle.',
          timestamp: 'Scheduled',
          completed: false,
        },
        {
          status: 'delivered',
          label: deliveryMethod === 'pickup' ? 'Handed Over' : 'Delivered to Doorstep',
          description: 'Inspected and handed over in 100% biodegradable cassava packaging.',
          timestamp: 'Pending',
          completed: false,
        }
      ];

      const newOrder: Order = {
        id: currentOrderId,
        userId: customerAccount?.id,
        createdAt: new Date().toISOString(),
        customerName: recipientName,
        customerEmail: recipientEmail,
        customerPhone: recipientPhone,
        deliveryMethod,
        deliveryAddress: deliveryMethod !== 'pickup' ? {
          label: 'Delivery Address',
          recipient: recipientName,
          phone: recipientPhone,
          addressLine,
          city: 'Jakarta',
          notes: deliveryNotes,
        } : undefined,
        pickupStore: deliveryMethod === 'pickup' ? selectedPickupStore : undefined,
        items: [...items],
        subtotal,
        deliveryFee,
        discount: appliedDiscount,
        voucherApplied: voucherCode,
        total,
        paymentMethod: 'qris',
        paymentStatus: 'paid',
        qrisRef: qrisReference,
        qrisNmid: qrisNmid || undefined,
        qrisPaidAt: new Date().toISOString(),
        status: 'paid',
        courierName: deliveryMethod !== 'pickup' ? 'Ahmad Fauzi (GroceFleet Express)' : undefined,
        courierPhone: deliveryMethod !== 'pickup' ? '+62 812 9901 2341' : undefined,
        vehiclePlate: deliveryMethod !== 'pickup' ? 'B 3820 SKY (Chilled Electric Van)' : undefined,
        estimatedArrival: deliveryMethod === 'pickup' ? 'Ready in 30 mins' : '45 minutes',
        timeline,
      };

      setCompletedOrder(newOrder);
      onOrderSuccess(newOrder);
      setStep('success');
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white dark:bg-[#0B1714] rounded-2xl w-full max-w-[95vw] sm:max-w-2xl shadow-2xl border border-stone-200 dark:border-[#1A312A]/80 overflow-hidden relative animate-in fade-in zoom-in-95 duration-200 my-auto">
        {/* Modal Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-stone-400 hover:text-stone-700 dark:hover:text-slate-200 rounded-lg hover:bg-stone-100 dark:hover:bg-[#132822] transition-colors z-10"
        >
          <X className="w-5 h-5" />
        </button>

        {/* STEP 1: Customer Details & Payment Selection */}
        {step === 'details' && (
          <form onSubmit={handleProceedToPayment} className="p-4 sm:p-8 space-y-5 sm:space-y-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-400 uppercase tracking-wider mb-1">
                <span>Checkout</span>
                <span aria-hidden="true">·</span>
                <span>GroceMart Instant Fulfillment</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-stone-900 dark:text-slate-100 font-display">
                Fulfillment & Payment Setup
              </h2>
            </div>

            {/* Store Closed Warning Banner */}
            {isStoreClosed && (
              <div className="p-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 rounded-2xl text-xs text-amber-950 dark:text-amber-200 flex items-start gap-3 shadow-xs animate-in fade-in">
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-sm block">Checkout Blocked: Outlet Currently Closed</span>
                  <p className="text-xs text-amber-900 dark:text-amber-300 mt-1 leading-relaxed">
                    {storeClosureNotice}
                  </p>
                  <p className="text-[11px] text-amber-800 dark:text-amber-400 mt-1">
                    Cart items remain preserved. Online ordering will resume once operating hours reopen.
                  </p>
                </div>
              </div>
            )}

            {/* Customer Details */}
            <div className="space-y-4 pt-2 border-t border-stone-200 dark:border-[#1A312A]/80">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-slate-300">
                1. Recipient Information
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-stone-600 dark:text-slate-400 block mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-[#06100D] border border-stone-200 dark:border-[#1A312A]/80 rounded-lg text-xs font-medium text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-800 dark:focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-stone-600 dark:text-slate-400 block mb-1">
                    WhatsApp / Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-[#06100D] border border-stone-200 dark:border-[#1A312A]/80 rounded-lg text-xs font-medium text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-800 dark:focus:ring-emerald-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-medium text-stone-600 dark:text-slate-400 block mb-1">
                    Notification Email
                  </label>
                  <input
                    type="email"
                    required
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-[#06100D] border border-stone-200 dark:border-[#1A312A]/80 rounded-lg text-xs font-medium text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-800 dark:focus:ring-emerald-500"
                  />
                </div>
              </div>
            </div>

            {/* Delivery or Pickup Address */}
            <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-[#1A312A]/80">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-slate-300">
                2. {deliveryMethod === 'pickup' ? 'Store Pickup Location' : 'Delivery Destination'}
              </h3>
              {deliveryMethod === 'pickup' ? (
                <div className="p-3 bg-stone-50 dark:bg-[#06100D] rounded-xl border border-stone-200 dark:border-[#1A312A]/80 text-xs">
                  <p className="font-semibold text-stone-900 dark:text-slate-100">{selectedPickupStore?.name}</p>
                  <p className="text-stone-600 dark:text-slate-400 mt-0.5">{selectedPickupStore?.address}</p>
                  <p className="text-emerald-800 dark:text-emerald-400 font-medium mt-1">Ready for pickup in 30 minutes after QRIS payment</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-stone-600 dark:text-slate-400 block mb-1">
                      Street Address & Unit / House No.
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={addressLine}
                      onChange={(e) => setAddressLine(e.target.value)}
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-[#06100D] border border-stone-200 dark:border-[#1A312A]/80 rounded-lg text-xs font-medium text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-800 dark:focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-stone-600 dark:text-slate-400 block mb-1">
                      Courier Delivery Note (Optional)
                    </label>
                    <input
                      type="text"
                      value={deliveryNotes}
                      onChange={(e) => setDeliveryNotes(e.target.value)}
                      placeholder="e.g. Leave with security / gate passcode"
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-[#06100D] border border-stone-200 dark:border-[#1A312A]/80 rounded-lg text-xs text-stone-900 dark:text-slate-100 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-800 dark:focus:ring-emerald-500"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Store Closed or Stock Validation Banner Notice */}
            {(isStoreClosed || blockedNotice) && (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2.5 animate-in fade-in">
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-sm">
                    {isStoreClosed ? 'Storefront Checkout Temporarily Paused' : 'Order Stock & Fulfillment Check'}
                  </h4>
                  <p className="mt-0.5 leading-relaxed">
                    {blockedNotice || storeClosureNotice || storeStatus?.noticeBanner || 'GroceMart is currently in holiday closure or maintenance. You may browse the catalog, but new order checkouts are paused.'}
                  </p>
                </div>
              </div>
            )}

            {/* Exclusive QRIS Payment Method Card */}
            <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-[#1A312A]/80">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-slate-300">
                  3. Payment Method: National QRIS
                </h3>
                <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-500/20 px-2 py-0.5 rounded-full">
                  Zero Admin Fee
                </span>
              </div>

              <div className="p-4 rounded-2xl border-2 border-emerald-800 dark:border-emerald-700/70 bg-emerald-50/50 dark:bg-emerald-950/60 relative">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2.5">
                    <div className="px-2.5 py-1 bg-red-600 text-white font-black text-xs rounded tracking-wider shadow-xs">
                      QRIS
                    </div>
                    <div>
                      <span className="text-xs font-bold text-stone-900 dark:text-slate-100 font-display block">
                        Indonesian National Standard QR Code (ASPI / Bank Indonesia)
                      </span>
                      <span className="text-[11px] text-stone-600 dark:text-slate-400">
                        Universal instant scan via any Indonesian E-Wallet or Mobile Banking
                      </span>
                    </div>
                  </div>
                  <CheckCircle className="w-5 h-5 text-emerald-800 dark:text-emerald-400 shrink-0" />
                </div>

                <div className="pt-2.5 border-t border-emerald-800/20 dark:border-emerald-500/20 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600 dark:text-slate-400">
                  <span className="font-medium">
                    Supported: GoPay · OVO · ShopeePay · DANA · BCA mobile · Livin' Mandiri · BRImo · LinkAja
                  </span>
                  <span className="text-emerald-800 dark:text-emerald-400 font-bold font-mono">
                    Direct Backend Open API Clearing
                  </span>
                </div>
              </div>
            </div>

            {/* Optional: Langganan Mingguan / Seasonal Pre-Order DP */}
            <div className="p-3.5 rounded-xl border border-stone-200 dark:border-[#1A312A]/80 bg-stone-50/70 dark:bg-[#06100D] space-y-2.5">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <span className="text-xs font-bold text-stone-900 dark:text-slate-100 block">
                    Jadikan Langganan Mingguan / Pre-Order DP
                  </span>
                  <span className="text-[11px] text-stone-500 dark:text-slate-400">
                    Jadwalkan pengiriman rutin otomatis atau kunci slot Seasonal Pre-Order (Hampers/Durian/Kurma).
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={enableStandingOrder}
                  onChange={(e) => setEnableStandingOrder(e.target.checked)}
                  className="w-4 h-4 rounded accent-emerald-700 cursor-pointer shrink-0"
                />
              </label>

              {enableStandingOrder && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-stone-200 dark:border-[#1A312A]/80 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 dark:text-slate-400 mb-1">
                      Mode Jadwal
                    </label>
                    <select
                      value={standingOrderType}
                      onChange={(e) => setStandingOrderType(e.target.value as any)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-[#1A312A] bg-white dark:bg-[#0B1714] text-stone-900 dark:text-slate-100"
                    >
                      <option value="WEEKLY_SUBSCRIPTION">Langganan Mingguan (Standing Order)</option>
                      <option value="SEASONAL_PREORDER">Seasonal Pre-Order (dengan DP)</option>
                    </select>
                  </div>

                  {standingOrderType === 'WEEKLY_SUBSCRIPTION' ? (
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-600 dark:text-slate-400 mb-1">
                        Hari Kirim Mingguan
                      </label>
                      <input
                        type="text"
                        value={standingScheduleDays}
                        onChange={(e) => setStandingScheduleDays(e.target.value)}
                        placeholder="Monday, Thursday"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-[#1A312A] bg-white dark:bg-[#0B1714] text-stone-900 dark:text-slate-100"
                      />
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-[11px] font-semibold text-stone-600 dark:text-slate-400 mb-1">
                          Tanggal Kirim Pre-Order
                        </label>
                        <input
                          type="date"
                          value={standingTargetDate}
                          onChange={(e) => setStandingTargetDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-[#1A312A] bg-white dark:bg-[#0B1714] text-stone-900 dark:text-slate-100"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-stone-600 dark:text-slate-400 mb-1">
                          Uang Muka / DP Pre-Order (IDR · Terbukukan ke #2130 Customer Advance Deposits)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={standingDpAmountIDR}
                          onChange={(e) => setStandingDpAmountIDR(Math.max(0, Number(e.target.value) || 0))}
                          placeholder="e.g. 150000"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-[#1A312A] bg-white dark:bg-[#0B1714] text-stone-900 dark:text-slate-100 font-mono"
                        />
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Total breakdown & submit */}
            <div className="p-4 bg-stone-50 dark:bg-[#06100D] rounded-xl border border-stone-200 dark:border-[#1A312A]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs text-stone-500 dark:text-slate-400 block">Total Payment (IDR)</span>
                <span className="text-xl font-bold text-stone-900 dark:text-slate-100 font-mono tabular-nums">
                  {formatIDR(total)}
                </span>
              </div>
              <button
                type="submit"
                disabled={isStoreClosed || isReservingOrder}
                className="py-3 px-6 bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white font-semibold text-xs sm:text-sm rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>
                  {isStoreClosed
                    ? 'Checkout Paused (Store Closed)'
                    : isReservingOrder
                    ? 'Reserving Branch Stock...'
                    : 'Continue to QRIS Payment'}
                </span>
                <ArrowRight className="w-4 h-4 text-amber-300" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: Authentic QRIS Payment Screen */}
        {step === 'qris_payment' && (
          <div className="p-4 sm:p-8 space-y-5 sm:space-y-6">
            {/* Official QRIS Header */}
            <div className="flex items-center justify-between pb-4 border-b border-stone-200 dark:border-[#1A312A]/80">
              <div className="flex items-center gap-3">
                <div className="px-3 py-1 bg-red-600 text-white font-black text-sm tracking-wider rounded">
                  QRIS
                </div>
                <div>
                  <h3 className="text-xs font-bold text-stone-900 dark:text-slate-100 uppercase tracking-wider">
                    Quick Response Code Indonesian Standard
                  </h3>
                  <p className="text-[11px] text-stone-500 dark:text-slate-400">
                    National Standard Payment Switch · Bank Indonesia
                  </p>
                </div>
              </div>

              {/* Countdown badge */}
              <div className="px-3 py-1.5 bg-amber-50 dark:bg-amber-500/10 rounded-lg border border-amber-200 dark:border-amber-500/30 text-right">
                <span className="text-[10px] text-amber-800 dark:text-amber-300 block leading-tight">Expires in</span>
                <span className="text-xs font-mono font-bold text-amber-900 dark:text-amber-200 tabular-nums">
                  {formatCountdown(qrisCountdownSeconds)}
                </span>
              </div>
            </div>

            {/* Merchant Details Box */}
            <div className="p-4 bg-stone-50 dark:bg-[#06100D] rounded-xl border border-stone-200 dark:border-[#1A312A]/80 text-center space-y-1">
              <p className="text-[11px] text-stone-500 dark:text-slate-400 uppercase tracking-widest font-semibold">
                Merchant Name
              </p>
              <h4 className="text-sm sm:text-base font-bold text-stone-900 dark:text-slate-100 font-display">
                {qrisMerchantName || (selectedPickupStore?.name || 'Merchant POS').toUpperCase()}
              </h4>
              <p className="text-xs font-mono text-stone-500 dark:text-slate-400">
                NMID: {qrisNmid || 'Pending Branch NMID'} · Ref: {qrisReference}
              </p>
              <div className="pt-2">
                <span className="text-xs text-stone-500 dark:text-slate-400 block">Total Due:</span>
                <span className="text-2xl font-extrabold text-emerald-950 dark:text-emerald-400 font-mono tabular-nums">
                  {formatIDR(total)}
                </span>
              </div>
            </div>

            {/* QR Code Presentation (Keep white background for scannable contrast) */}
            <div className="flex flex-col items-center justify-center p-6 bg-white rounded-2xl border-2 border-stone-300 shadow-inner max-w-xs mx-auto">
              <div className="p-3 bg-white rounded-xl shadow-xs border border-stone-200">
                <QRCodeSVG
                  value={qrisPayloadString || `ORDER:${currentOrderId}|AMOUNT:${total}`}
                  size={200}
                  level="H"
                  includeMargin={true}
                />
              </div>

              <div className="mt-4 flex items-center gap-2 text-xs text-stone-600">
                <ShieldCheck className="w-4 h-4 text-emerald-800" />
                <span>Scan with any Indonesian e-wallet or banking app</span>
              </div>
            </div>

            {/* Supported Wallets Strip */}
            <div className="text-center">
              <p className="text-[11px] text-stone-400 mb-2">
                Supported: GoPay · OVO · ShopeePay · DANA · BCA mobile · Livin' by Mandiri · BRImo · CIMB OCTO
              </p>
            </div>

            {blockedNotice && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5 animate-in fade-in">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold">Payment Verification Failed</h4>
                  <p className="mt-0.5 leading-relaxed">{blockedNotice}</p>
                </div>
              </div>
            )}

            {/* Simulator Action Button */}
            <div className="pt-4 border-t border-stone-200 dark:border-[#1A312A]/80 flex flex-col sm:flex-row items-center gap-3">
              <button
                type="button"
                onClick={handleSimulateQRISPayment}
                disabled={isSimulatingPayment}
                className="w-full sm:flex-1 py-3 px-4 bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white font-semibold text-xs sm:text-sm rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSimulatingPayment ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-amber-300" />
                    <span>Verifying QRIS Payment via Switch...</span>
                  </>
                ) : (
                  <>
                    <QrCode className="w-4 h-4 text-amber-300" />
                    <span>Simulate QRIS Payment Scan & Pay</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setStep('details')}
                className="w-full sm:w-auto py-3 px-4 text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-100 text-xs font-semibold cursor-pointer"
              >
                Back to Details
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Order Confirmed & Success View */}
        {step === 'success' && completedOrder && (
          <div className="p-4 sm:p-8 space-y-5 sm:space-y-6 text-center">
            <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle className="w-10 h-10" />
            </div>

            <div>
              <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-400 uppercase tracking-wider mb-1">
                Payment Received · Instant Fulfillment Active
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-slate-100 font-display">
                Order #{completedOrder.id} Confirmed!
              </h2>
              <p className="mt-2 text-stone-600 dark:text-slate-300 text-xs sm:text-sm max-w-md mx-auto">
                Thank you, {completedOrder.customerName}. Your payment of{' '}
                <span className="font-mono font-bold text-stone-900 dark:text-slate-100">{formatIDR(completedOrder.total)}</span> was verified instantly via QRIS.
              </p>
            </div>

            {/* Summary Box */}
            <div className="p-4 bg-stone-50 dark:bg-[#06100D] rounded-xl border border-stone-200 dark:border-[#1A312A]/80 text-left text-xs space-y-2 max-w-md mx-auto">
              <div className="flex justify-between">
                <span className="text-stone-500 dark:text-slate-400">Order Reference</span>
                <span className="font-mono font-bold text-stone-900 dark:text-slate-100">{completedOrder.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500 dark:text-slate-400">Payment Status</span>
                <span className="font-semibold text-emerald-800 dark:text-emerald-400">QRIS Paid ({completedOrder.qrisRef})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500 dark:text-slate-400">Fulfillment</span>
                <span className="font-semibold text-stone-900 dark:text-slate-100">
                  {completedOrder.deliveryMethod === 'pickup'
                    ? `Pickup at ${completedOrder.pickupStore?.name}`
                    : `Express Delivery (${completedOrder.estimatedArrival})`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500 dark:text-slate-400">Items Ordered</span>
                <span className="text-stone-800 dark:text-slate-200">{completedOrder.items.length} grocery items</span>
              </div>
            </div>

            {/* Direct Action Buttons */}
            <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenOrderTracking(completedOrder.id);
                }}
                className="w-full sm:w-auto py-3 px-6 bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white font-semibold text-xs sm:text-sm rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Track Order Live in Portal</span>
                <ArrowRight className="w-4 h-4 text-amber-300" />
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto py-3 px-6 bg-stone-100 dark:bg-[#0B1714]/90 hover:bg-stone-200 dark:hover:bg-[#132822] border border-transparent dark:border-[#1A312A]/80 text-stone-800 dark:text-slate-200 font-semibold text-xs sm:text-sm rounded-xl transition-all cursor-pointer"
              >
                Continue Browsing
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
