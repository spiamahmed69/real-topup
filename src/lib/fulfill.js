// ফুলফিলমেন্ট লেয়ার — অর্ডার ডেলিভারি দেওয়ার একমাত্র জায়গা।
// ------------------------------------------------------------------
// এখন: ডেমো/ম্যানুয়াল মোড — কোনো TopUp API চাবি বসানো নেই, তাই
// অ্যাডমিন পেমেন্ট ভেরিফাই করে অর্ডার Completed করলে ডেলিভারি
// অ্যাডমিন নিজে (গেমে সরাসরি) করেন। কোনো fake "API সফল" দেখানো হয় না।
//
// পরে: TopUp API লাগাতে শুধু env/config বদলালেই হবে — কোডে আর
// কিছু বদলাতে হবে না। Vercel-এ এই তিনটি env var বসান:
//   VITE_TOPUP_PROVIDER  — যেমন: smm / diamond-api / custom
//   VITE_TOPUP_API_URL   — প্রোভাইডারের fulfill endpoint-এর base URL
//   VITE_TOPUP_API_KEY   — প্রোভাইডারের API চাবি (কখনো কোডে লিখবেন না)
// তখন fulfillOrder() স্বয়ংক্রিয়ভাবে API মোডে চলবে, আর অ্যাডমিন
// Completed করলেই প্রোভাইডারকে ডেলিভারির অনুরোধ যাবে।
// ------------------------------------------------------------------

export function getFulfillConfig() {
  const provider = (import.meta.env.VITE_TOPUP_PROVIDER || '').trim()
  const apiUrl = (import.meta.env.VITE_TOPUP_API_URL || '').trim()
  const apiKey = (import.meta.env.VITE_TOPUP_API_KEY || '').trim()
  const apiConfigured = Boolean(apiUrl && apiKey)
  return { mode: apiConfigured ? 'api' : 'manual', provider: provider || 'manual', apiUrl, hasKey: Boolean(apiKey), apiConfigured }
}

export function isApiFulfillmentEnabled() {
  return getFulfillConfig().apiConfigured
}

/**
 * একটা অর্ডার ডেলিভারি (fulfill) করার একমাত্র এন্ট্রি পয়েন্ট।
 * @param {object} order — { id, uid, game, productId, productName, qty }
 * @returns {Promise<{ok:boolean, mode:'manual'|'api', providerRef?:string, message:string, error?:string}>}
 * কখনো throw করে না — ব্যর্থতাও result হিসেবে ফেরত আসে, যাতে অ্যাডমিন
 * প্যানেল সেটা দেখিয়ে আবার চেষ্টা করতে পারে।
 */
export async function fulfillOrder(order) {
  const cfg = getFulfillConfig()
  if (!cfg.apiConfigured) {
    return {
      ok: true,
      mode: 'manual',
      message: 'ম্যানুয়াল মোড — কোনো TopUp API বসানো নেই। অ্যাডমিন নিজে গেমে ডেলিভারি করবেন।',
    }
  }
  try {
    const res = await fetch(cfg.apiUrl.replace(/\/$/, '') + '/fulfill', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.apiKey },
      body: JSON.stringify({
        provider: cfg.provider,
        orderId: order.id,
        uid: order.uid,
        game: order.game,
        productId: order.productId,
        productName: order.productName,
        qty: order.qty || 1,
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      return { ok: false, mode: 'api', error: data?.message || ('API ভুল দিয়েছে: HTTP ' + res.status), message: 'API ডেলিভারি ব্যর্থ — অ্যাডমিন ম্যানুয়ালি ডেলিভারি করুন।' }
    }
    return {
      ok: true,
      mode: 'api',
      providerRef: data?.reference || data?.transactionId || data?.id || '',
      message: 'API দিয়ে ডেলিভারির অনুরোধ পাঠানো হয়েছে।',
    }
  } catch (e) {
    return { ok: false, mode: 'api', error: String(e?.message || e), message: 'API-তে পৌঁছানো যায়নি — অ্যাডমিন ম্যানুয়ালি ডেলিভারি করুন।' }
  }
}
