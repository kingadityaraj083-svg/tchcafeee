export const OWNER_UPI_ID = 'paytm.s1vp2re@pty';
export const OWNER_UPI_NAME = 'TCH CAFE';
const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

export function buildUpiPaymentUrl({
  upiId = OWNER_UPI_ID,
  payeeName = OWNER_UPI_NAME,
  amountInr = 0,
  transactionNote = 'TCH Cafe Order',
} = {}) {
  const amount = Math.max(0, Number(amountInr) || 0).toFixed(2);
  const cleanName = String(payeeName || OWNER_UPI_NAME)
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanNote = String(transactionNote || 'TCH Cafe Order')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return (
    `upi://pay?pa=${encodeURIComponent(upiId).replace(/%40/g, '@')}` +
    `&pn=${encodeURIComponent(cleanName)}` +
    `&am=${encodeURIComponent(amount)}` +
    `&cu=INR` +
    `&tn=${encodeURIComponent(cleanNote)}`
  );
}

export function isOnlineRazorpayMethod(paymentMethod) {
  return paymentMethod !== 'Cash / Pay at Counter';
}

export async function fetchRazorpayConfig() {
  try {
    const res = await fetch('/api/payments/razorpay/config', { cache: 'no-store' });
    if (!res.ok) return { configured: false, mode: 'unavailable', keyId: '' };
    return await res.json();
  } catch {
    return { configured: false, mode: 'unavailable', keyId: '' };
  }
}

export function loadRazorpayScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser window is unavailable.'));
  }
  if (window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.Razorpay));
      existing.addEventListener('error', () => reject(new Error('Failed to load Razorpay Checkout.')));
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) resolve(window.Razorpay);
      else reject(new Error('Razorpay Checkout SDK is unavailable.'));
    };
    script.onerror = () => reject(new Error('Unable to reach Razorpay Checkout.'));
    document.head.appendChild(script);
  });
}

export async function createServerRazorpayOrder({
  items,
  customerName,
  customerPhone,
  orderMode,
  tableNumber,
  applyParcelFee,
  parcelCount,
}) {
  const res = await fetch('/api/payments/razorpay/order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items,
      customerName,
      customerPhone,
      orderMode,
      tableNumber,
      applyParcelFee,
      parcelCount,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not initiate Razorpay payment.');
  }
  return data;
}

export async function verifyServerRazorpayPayment(payload) {
  const res = await fetch('/api/payments/razorpay/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.verified) {
    throw new Error(data.error || 'Payment verification failed.');
  }
  return data;
}

export async function openLiveRazorpayCheckout({
  keyId,
  order,
  customerName,
  customerPhone,
  paymentMethod,
}) {
  const RazorpayCtor = await loadRazorpayScript();

  return new Promise((resolve, reject) => {
    const methodHint =
      paymentMethod === 'UPI'
        ? { upi: true }
        : paymentMethod === 'Card'
        ? { card: true }
        : undefined;

    const rzp = new RazorpayCtor({
      key: keyId,
      amount: order.amount,
      currency: order.currency || 'INR',
      name: 'TCH & CAFÉ',
      description: 'The Cake House, Pune',
      order_id: order.id,
      prefill: {
        name: customerName || '',
        contact: customerPhone || '',
      },
      ...(methodHint ? { method: methodHint } : {}),
      theme: {
        color: '#B8512A',
      },
      handler: async (response) => {
        try {
          await verifyServerRazorpayPayment({
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
          });
          resolve({
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
        } catch (err) {
          reject(err);
        }
      },
      modal: {
        ondismiss: () => {
          reject(new Error('Payment was cancelled.'));
        },
      },
    });

    rzp.on('payment.failed', (resp) => {
      reject(new Error(resp?.error?.description || 'Razorpay payment failed.'));
    });

    rzp.open();
  });
}
