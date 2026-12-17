import { createContext, useContext, useReducer, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { P, rs } from './data.js';

const STORAGE_KEY = 'ann-cart';
const CartContext = createContext(null);

export const cartKey = (id, variantId) => (variantId ? `${id}::${variantId}` : String(id));

function buildItem(product, qty, variantId = null) {
  const maxStock = Math.max(0, Number(product.stock) || 0);
  const clamped = Math.min(maxStock, Math.max(1, Number(qty) || 1));
  return {
    key: cartKey(product.id, variantId),
    id: product.id,
    variantId: variantId || undefined,
    name: variantId ? `${product.name} (${variantId})` : product.name,
    image: product.img,
    price: product.price,
    oldPrice: product.old > product.price ? product.old : undefined,
    unit: product.weight || '',
    quantity: clamped,
    maxStock
  };
}

function reconcileCart(raw, catalog = P) {
  const notices = [];
  if (!raw) return { items: [], notices };

  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'object') {
    // Migrate legacy { [id]: qty } format safely
    list = Object.keys(raw).map(id => ({ id: Number(id), quantity: Number(raw[id]) || 0 }));
  }

  const items = [];
  const seen = new Set();

  for (const entry of list) {
    if (!entry || !entry.id || entry.quantity < 1) continue;
    const product = catalog.find(x => x.id === Number(entry.id));
    if (!product) {
      notices.push('An unavailable item was removed from your cart.');
      continue;
    }
    const key = cartKey(product.id, entry.variantId);
    if (seen.has(key)) continue;
    seen.add(key);

    const maxStock = Math.max(0, Number(product.stock) || 0);
    const outOfStock = maxStock < 1;
    const priceChanged = typeof entry.price === 'number' && entry.price !== product.price;
    const clampedQty = outOfStock ? entry.quantity : Math.min(maxStock, Math.max(1, Math.floor(Number(entry.quantity) || 1)));

    if (outOfStock) {
      notices.push(`${product.name} is currently out of stock.`);
    } else if (priceChanged) {
      notices.push(`Price updated for ${product.name}: ${rs(entry.price)} -> ${rs(product.price)}.`);
    } else if (clampedQty < entry.quantity) {
      notices.push(`Quantity adjusted to available stock (${maxStock}) for ${product.name}.`);
    }

    items.push({
      key,
      id: product.id,
      variantId: entry.variantId || undefined,
      name: entry.variantId ? `${product.name} (${entry.variantId})` : product.name,
      image: product.img,
      price: product.price,
      oldPrice: product.old > product.price ? product.old : undefined,
      unit: product.weight || '',
      quantity: clampedQty,
      maxStock,
      outOfStock,
      priceChanged,
      oldStoredPrice: priceChanged ? entry.price : undefined
    });
  }

  return { items, notices };
}

function loadInitialCart() {
  try {
    const rawStr = localStorage.getItem(STORAGE_KEY);
    if (!rawStr) return { items: [], notices: [] };
    return reconcileCart(JSON.parse(rawStr));
  } catch {
    return { items: [], notices: [] };
  }
}

function cartReducer(state, action) {
  switch (action.type) {
    case 'ADD': {
      const { product, qty, variantId } = action;
      if (!product || product.stock < 1) return state;
      const key = cartKey(product.id, variantId);
      const existing = state.find(x => x.key === key);
      if (existing) {
        const nextQty = Math.min(product.stock, existing.quantity + (qty || 1));
        return state.map(x => (x.key === key ? { ...x, quantity: nextQty, maxStock: product.stock } : x));
      }
      return [...state, buildItem(product, qty, variantId)];
    }
    case 'SET_QTY': {
      const { key, qty } = action;
      return state.map(x => {
        if (x.key !== key) return x;
        if (x.maxStock < 1) return x;
        const next = Math.min(x.maxStock, Math.max(1, Math.floor(Number(qty) || 1)));
        return { ...x, quantity: next };
      });
    }
    case 'INC': {
      const { key } = action;
      return state.map(x => {
        if (x.key !== key || x.maxStock < 1) return x;
        return { ...x, quantity: Math.min(x.maxStock, x.quantity + 1) };
      });
    }
    case 'DEC': {
      const { key } = action;
      const target = state.find(x => x.key === key);
      if (!target) return state;
      if (target.quantity <= 1) return state.filter(x => x.key !== key);
      return state.map(x => (x.key === key ? { ...x, quantity: x.quantity - 1 } : x));
    }
    case 'REMOVE':
      return state.filter(x => x.key !== action.key);
    case 'CLEAR':
      return [];
    case 'RESTORE':
      return reconcileCart(action.items).items;
    case 'ACCEPT_PRICE':
      return state.map(x => (x.key === action.key ? { ...x, priceChanged: false, oldStoredPrice: undefined } : x));
    case 'SYNC':
      return action.items;
    default:
      return state;
  }
}

export function CartProvider({ children }) {
  const initial = useMemo(() => loadInitialCart(), []);
  const [items, dispatch] = useReducer(cartReducer, initial.items);
  const [toast, setToast] = useState(() =>
    initial.notices.length ? { text: initial.notices[0], undoItems: null } : null
  );
  const [liveMsg, setLiveMsg] = useState('');
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const showToast = useCallback((text, undoItems = null, duration = 2200) => {
    setToast({ text, undoItems });
    setLiveMsg(text);
    const ms = undoItems ? 6000 : duration;
    const id = Date.now();
    window.__annToastId = id;
    setTimeout(() => {
      if (window.__annToastId === id) setToast(null);
    }, ms);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore quota errors
    }
  }, [items]);

  useEffect(() => {
    const onStorage = e => {
      if (e.key !== STORAGE_KEY) return;
      try {
        const parsed = e.newValue ? JSON.parse(e.newValue) : [];
        dispatch({ type: 'SYNC', items: reconcileCart(parsed).items });
      } catch {
        dispatch({ type: 'SYNC', items: [] });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const addItem = useCallback((product, qty = 1, variantId = null) => {
    if (!product || product.stock < 1) return;
    dispatch({ type: 'ADD', product, qty, variantId });
    showToast(`${product.name} added to cart`);
  }, [showToast]);

  const setQuantity = useCallback((key, qty) => {
    dispatch({ type: 'SET_QTY', key, qty });
  }, []);

  const increment = useCallback(key => {
    const item = items.find(x => x.key === key);
    if (item && item.quantity >= item.maxStock) {
      showToast('Max available');
      return;
    }
    dispatch({ type: 'INC', key });
    if (item) setLiveMsg(`${item.name} quantity ${Math.min(item.maxStock, item.quantity + 1)}`);
  }, [items, showToast]);

  const decrement = useCallback(key => {
    const item = items.find(x => x.key === key);
    if (!item) return;
    if (item.quantity <= 1) {
      dispatch({ type: 'REMOVE', key });
      showToast(`Removed ${item.name}`, [item]);
      return;
    }
    dispatch({ type: 'DEC', key });
    setLiveMsg(`${item.name} quantity ${item.quantity - 1}`);
  }, [items, showToast]);

  const removeItem = useCallback(key => {
    const item = items.find(x => x.key === key);
    if (!item) return;
    dispatch({ type: 'REMOVE', key });
    showToast(`Removed ${item.name}`, [item]);
  }, [items, showToast]);

  const clearCart = useCallback(() => {
    if (!items.length) return;
    const prev = [...items];
    dispatch({ type: 'CLEAR' });
    showToast(`Cleared ${prev.length} ${prev.length === 1 ? 'item' : 'items'}`, prev);
  }, [items, showToast]);

  const restoreItems = useCallback(prevItems => {
    if (!prevItems || !prevItems.length) return;
    const merged = [...items];
    for (const pi of prevItems) {
      if (!merged.some(m => m.key === pi.key)) merged.push(pi);
    }
    dispatch({ type: 'RESTORE', items: merged });
    setToast(null);
    setLiveMsg('Cart restored');
  }, [items]);

  const acceptPrice = useCallback(key => {
    dispatch({ type: 'ACCEPT_PRICE', key });
  }, []);

  const reconcileWithCatalog = useCallback(catalog => {
    if (!Array.isArray(catalog) || !catalog.length || !itemsRef.current.length) return;
    const { items: nextItems, notices } = reconcileCart(itemsRef.current, catalog);
    const changed =
      nextItems.length !== itemsRef.current.length ||
      nextItems.some((it, i) => {
        const prev = itemsRef.current[i];
        return (
          !prev ||
          it.key !== prev.key ||
          it.price !== prev.price ||
          it.maxStock !== prev.maxStock ||
          it.quantity !== prev.quantity ||
          Boolean(it.outOfStock) !== Boolean(prev.outOfStock) ||
          Boolean(it.priceChanged) !== Boolean(prev.priceChanged)
        );
      });
    if (changed) {
      dispatch({ type: 'SYNC', items: nextItems });
      if (notices.length) showToast(notices[0], null, 3500);
    }
  }, [showToast]);

  const getItem = useCallback((id, variantId = null) => {
    const k = cartKey(id, variantId);
    return items.find(x => x.key === k) || null;
  }, [items]);

  const getItemQty = useCallback((id, variantId = null) => {
    const found = getItem(id, variantId);
    return found ? found.quantity : 0;
  }, [getItem]);

  const isInCart = useCallback((id, variantId = null) => getItemQty(id, variantId) > 0, [getItemQty]);

  const totalUnits = useMemo(() => items.reduce((s, x) => s + x.quantity, 0), [items]);
  const subtotal = useMemo(() => items.reduce((s, x) => s + x.price * x.quantity, 0), [items]);
  const totalSavings = useMemo(
    () => items.reduce((s, x) => s + (x.oldPrice && x.oldPrice > x.price ? (x.oldPrice - x.price) * x.quantity : 0), 0),
    [items]
  );
  const hasBlockingIssues = useMemo(() => items.some(x => x.outOfStock || x.priceChanged), [items]);

  const value = {
    items,
    addItem,
    setQuantity,
    increment,
    decrement,
    removeItem,
    clearCart,
    restoreItems,
    acceptPrice,
    reconcileWithCatalog,
    getItem,
    getItemQty,
    isInCart,
    totalUnits,
    subtotal,
    totalSavings,
    hasBlockingIssues,
    toast,
    showToast,
    clearToast: () => setToast(null),
    liveMsg
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
