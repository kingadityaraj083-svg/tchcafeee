import { EXTRA_CHEESE_PRICE, PARCEL_FEE } from '../data/menu.js';

export function formatINR(amount) {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatTime(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateTime(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isToday(isoString, now = new Date()) {
  if (!isoString) return false;
  const d = new Date(isoString);
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function toLocalDateKey(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateLabel(dateKey, now = new Date()) {
  if (!dateKey) return '';
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const target = new Date(y, m - 1, d);
  const formatted = target.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const todayKey = toLocalDateKey(now.toISOString());
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayKey = toLocalDateKey(yesterday.toISOString());
  if (dateKey === todayKey) return `Today (${formatted})`;
  if (dateKey === yesterdayKey) return `Yesterday (${formatted})`;
  return formatted;
}

export function computeDailyRevenueSummary(orders = [], now = new Date()) {
  const todayKey = toLocalDateKey(now.toISOString());
  const byDay = new Map();

  for (const order of orders) {
    const key = toLocalDateKey(order.createdAt);
    if (!key) continue;
    if (!byDay.has(key)) {
      byDay.set(key, {
        dateKey: key,
        label: formatDateLabel(key, now),
        isToday: key === todayKey,
        orderCount: 0,
        completedCount: 0,
        paidRevenue: 0,
        pendingRevenue: 0,
        totalRevenue: 0,
        orders: [],
      });
    }
    const bucket = byDay.get(key);
    const amount = Number(order.total) || 0;
    bucket.orderCount += 1;
    if (order.status === 'Completed') {
      bucket.completedCount += 1;
    }
    if (order.paymentStatus === 'Paid') {
      bucket.paidRevenue += amount;
    } else {
      bucket.pendingRevenue += amount;
    }
    bucket.totalRevenue += amount;
    bucket.orders.push(order);
  }

  const allDays = Array.from(byDay.values()).sort((a, b) =>
    b.dateKey.localeCompare(a.dateKey)
  );
  const todayBucket = byDay.get(todayKey) || {
    dateKey: todayKey,
    label: formatDateLabel(todayKey, now),
    isToday: true,
    orderCount: 0,
    completedCount: 0,
    paidRevenue: 0,
    pendingRevenue: 0,
    totalRevenue: 0,
    orders: [],
  };
  const previousDays = allDays.filter((d) => !d.isToday);
  const previousTotalRevenue = previousDays.reduce((s, d) => s + d.totalRevenue, 0);

  return {
    todayKey,
    today: todayBucket,
    previousDays,
    allDays,
    previousTotalRevenue,
  };
}

export function computeCartTotals(cartItems = [], { orderMode = 'Take Away / Parcel', applyParcelFee = true, parcelCount = 1 } = {}) {
  const subtotal = cartItems.reduce((sum, item) => {
    const unit = Number(item.basePrice) + (item.extraCheese ? EXTRA_CHEESE_PRICE : 0);
    return sum + unit * (Number(item.qty) || 0);
  }, 0);

  const totalItems = cartItems.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);

  // Take Away / Parcel enforces the fixed ₹10/parcel fee; Dine-In has ₹0 parcel fee
  const isParcelMode = orderMode === 'Take Away / Parcel';
  const count = Math.max(1, Number(parcelCount) || 1);
  const parcelCharged = isParcelMode && cartItems.length > 0;
  const parcelFee = parcelCharged ? PARCEL_FEE * count : 0;

  return {
    subtotal,
    parcelFee,
    parcelCharged,
    parcelCount: parcelCharged ? count : 0,
    total: subtotal + parcelFee,
    totalItems,
    orderMode,
  };
}
