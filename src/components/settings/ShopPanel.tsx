'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Flame, Gem, Lock, Sparkles } from 'lucide-react';
import { AvatarFrame, CardEffect, themeVars, type ProfileData } from '@/components/profile/ProfileCard';
import { playSound } from '@/lib/sfx';
import styles from './ShopPanel.module.css';
import panel from './panels.module.css';

interface ShopItem {
  id: string;
  name: string;
  description: string;
  price?: number;
  premium?: boolean;
  kind: 'frame' | 'effect' | 'title';
}
interface Plan { id: 'MONTH' | 'YEAR'; name: string; amount: number; days: number; label: string }
interface ShopState {
  shards: number;
  owned: string[];
  premium: boolean;
  premiumUntil: string | null;
  daily: { available: boolean; amount: number; streak: number };
  items: ShopItem[];
  plans: Plan[];
  perks: string[];
  payments: 'razorpay' | 'off';
}

const FIELD = { frame: 'profileFrame', effect: 'profileEffect', title: 'profileTitle' } as const;
const SECTIONS: { kind: ShopItem['kind']; title: string }[] = [
  { kind: 'frame', title: 'Avatar frames' },
  { kind: 'effect', title: 'Card effects' },
  { kind: 'title', title: 'Titles' },
];

type RazorpayCtor = new (opts: Record<string, unknown>) => { open: () => void; on: (ev: string, cb: (r: unknown) => void) => void };

function loadRazorpay(): Promise<RazorpayCtor> {
  const w = window as unknown as { Razorpay?: RazorpayCtor };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error('Checkout did not load')));
    s.onerror = () => reject(new Error('Checkout did not load. Check your connection.'));
    document.body.appendChild(s);
  });
}

export default function ShopPanel({ mode, user, token, onProfile, onAscend }: {
  mode: 'shop' | 'ascend';
  user: ProfileData;
  token: string;
  onProfile: (updated: ProfileData) => void;
  onAscend: () => void;
}) {
  const [state, setState] = useState<ShopState | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/shop', { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) { setError(data?.error || 'Could not open the shop'); return; }
    setState(data);
  }, [token]);

  useEffect(() => {
    let gone = false;
    (async () => { if (!gone) await load(); })();
    return () => { gone = true; };
  }, [load]);

  const say = (msg: string, bad = false) => { setNotice(bad ? '' : msg); setError(bad ? msg : ''); };

  const claim = async () => {
    setBusy('daily');
    const res = await fetch('/api/shop/daily', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) { say(data.error || 'Could not claim', true); return; }
    playSound('levelUp', { force: true });
    say(`+${data.amount} Shards. Day ${data.streak} in a row.`);
    await load();
  };

  const buy = async (item: ShopItem) => {
    setBusy(item.id);
    const res = await fetch('/api/shop/buy', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ itemId: item.id }) });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) { say(data.error || 'Could not buy that', true); return; }
    playSound('callConnect', { force: true });
    say(`${item.name} is yours. Equip it now or later in Profile.`);
    await load();
  };

  const equip = async (item: ShopItem) => {
    setBusy(item.id);
    const res = await fetch('/api/profile', { method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ [FIELD[item.kind]]: item.id }) });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) { say(data.error || 'Could not equip that', true); return; }
    onProfile(data);
    say(`${item.name} equipped.`);
  };

  const subscribe = async (plan: Plan) => {
    setBusy(plan.id);
    try {
      const res = await fetch('/api/premium/checkout', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ plan: plan.id }) });
      const order = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(order.error || 'Could not start the payment');
      const Razorpay = await loadRazorpay();
      const rz = new Razorpay({
        key: order.key,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: 'Bimzi',
        description: order.name,
        prefill: { name: user.displayName || user.username },
        theme: { color: '#d9b56a' },
        handler: async (r: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
          const v = await fetch('/api/premium/verify', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }) });
          const vd = await v.json().catch(() => ({}));
          if (!v.ok) { say(vd.error || 'The payment could not be verified', true); return; }
          playSound('levelUp', { force: true });
          say('Welcome to Ascend. Your perks are on.');
          await load();
        },
        modal: { ondismiss: () => setBusy(null) },
      });
      rz.on('payment.failed', () => say('The payment failed. You were not charged.', true));
      rz.open();
    } catch (e) {
      say((e as Error).message, true);
    } finally {
      setBusy(null);
    }
  };

  if (!state) {
    return (
      <div className={panel.panel}>
        <h2 className={panel.title}>{mode === 'shop' ? 'Shop' : 'Ascend'}</h2>
        {error ? <p className={styles.error}>{error}</p> : <div className={styles.skeleton} />}
      </div>
    );
  }

  const equipped = (item: ShopItem) => user[FIELD[item.kind]] === item.id;
  const until = state.premiumUntil ? new Date(state.premiumUntil).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const letter = (user.displayName || user.username).charAt(0).toUpperCase();

  const wallet = (
    <section className={styles.wallet}>
      <div className={styles.balance}>
        <span className={styles.crystal} aria-hidden="true" />
        <div>
          <strong>{state.shards.toLocaleString()}</strong>
          <span>Shards</span>
        </div>
      </div>
      <div className={styles.daily}>
        <div className={styles.streak} aria-label={`${state.daily.streak} days in a row`}>
          {Array.from({ length: 7 }, (_, i) => <i key={i} className={i < Math.min(7, state.daily.streak) ? styles.lit : ''} />)}
        </div>
        <button className={panel.primaryBtn} onClick={claim} disabled={!state.daily.available || busy === 'daily'}>
          {state.daily.available ? <><Flame size={15} /> Claim {state.daily.amount} Shards</> : <><Check size={15} /> Claimed today</>}
        </button>
      </div>
      <p className={styles.walletHint}>Earn Shards from the daily reward and every time you level up by chatting.</p>
    </section>
  );

  if (mode === 'ascend') {
    return (
      <div className={panel.panel} style={themeVars(user)}>
        <h2 className={panel.title}>Ascend</h2>
        <section className={styles.ascendHero}>
          <div className={styles.ascendArt}>
            <AvatarFrame frame="eclipse" src={user.avatarUrl} letter={letter} size={104} />
          </div>
          <div className={styles.ascendText}>
            <h3>{state.premium ? 'You have Ascended' : 'Ascend'}</h3>
            <p>{state.premium ? `Your plan is active until ${until}.` : 'The premium plan for Bimzi. Stand out in every realm and keep the servers running.'}</p>
          </div>
        </section>
        <section className={panel.card}>
          <h3 className={panel.cardTitle}>What you get</h3>
          <ul className={styles.perks}>
            {state.perks.map(p => <li key={p}><Sparkles size={15} /> {p}</li>)}
          </ul>
        </section>
        <div className={styles.plans}>
          {state.plans.map(plan => (
            <section key={plan.id} className={`${styles.plan} ${plan.id === 'YEAR' ? styles.planBest : ''}`}>
              {plan.id === 'YEAR' && <span className={styles.ribbon}>2 months free</span>}
              <h3>{plan.id === 'YEAR' ? 'Yearly' : 'Monthly'}</h3>
              <p className={styles.price}>{plan.label}</p>
              <button className={panel.primaryBtn} onClick={() => subscribe(plan)} disabled={state.payments === 'off' || busy !== null}>
                <Gem size={15} /> {state.premium ? 'Add time' : 'Ascend'}
              </button>
            </section>
          ))}
        </div>
        {state.payments === 'off' && <p className={styles.walletHint}>Payments open soon. Until then, Ascend can be given by the Bimzi team.</p>}
        {error && <p className={styles.error}>{error}</p>}
        {notice && <p className={styles.notice}>{notice}</p>}
      </div>
    );
  }

  return (
    <div className={panel.panel} style={themeVars(user)}>
      <h2 className={panel.title}>Shop</h2>
      {wallet}
      {error && <p className={styles.error}>{error}</p>}
      {notice && <p className={styles.notice}>{notice}</p>}
      {SECTIONS.map(sec => (
        <section key={sec.kind} className={panel.card}>
          <h3 className={panel.cardTitle}>{sec.title}</h3>
          <div className={styles.grid}>
            {state.items.filter(i => i.kind === sec.kind).map(item => {
              const owned = state.owned.includes(item.id) || (item.premium && state.premium);
              const short = !owned && item.price !== undefined && state.shards < item.price;
              return (
                <article key={item.id} className={`${styles.item} ${item.premium ? styles.itemPremium : ''}`}>
                  <div className={styles.preview}>
                    {item.kind === 'frame' && <AvatarFrame frame={item.id} src={user.avatarUrl} letter={letter} size={64} />}
                    {item.kind === 'effect' && <CardEffect effect={item.id} />}
                    {item.kind === 'title' && <span className={styles.titleChip}>{item.name}</span>}
                  </div>
                  <div className={styles.itemBody}>
                    <h4>{item.name}</h4>
                    <p>{item.description}</p>
                  </div>
                  {owned ? (
                    equipped(item)
                      ? <span className={styles.equipped}><Check size={14} /> Equipped</span>
                      : <button className={panel.ghostBtn} onClick={() => equip(item)} disabled={busy !== null}>Equip</button>
                  ) : item.premium ? (
                    <button className={panel.ghostBtn} onClick={onAscend}><Gem size={14} /> Ascend</button>
                  ) : (
                    <button className={panel.primaryBtn} onClick={() => buy(item)} disabled={short || busy !== null} title={short ? `You need ${(item.price || 0) - state.shards} more Shards` : undefined}>
                      {short ? <Lock size={14} /> : <span className={styles.coin} aria-hidden="true" />} {item.price?.toLocaleString()}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
