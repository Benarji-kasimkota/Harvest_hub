import React, { createContext, useContext, useReducer, useEffect } from 'react';

const CartContext = createContext();

// Keep quantities between 1 and what's in stock (when we know the stock)
const clampQty = (qty, stock) => {
  const n = Math.max(1, Math.floor(Number(qty) || 1));
  return typeof stock === 'number' && stock > 0 ? Math.min(n, stock) : n;
};

// A corrupted or old cart in localStorage shouldn't crash the whole app
const loadCart = () => {
  try {
    const saved = JSON.parse(localStorage.getItem('cart'));
    return Array.isArray(saved) ? saved.filter(i => i && i._id && typeof i.price === 'number') : [];
  } catch {
    return [];
  }
};

const cartReducer = (state, action) => {
  switch (action.type) {
    case 'ADD_ITEM': {
      const exists = state.items.find(i => i._id === action.payload._id);
      const items = exists
        ? state.items.map(i => i._id === action.payload._id
            ? { ...i, ...action.payload, quantity: clampQty(i.quantity + 1, action.payload.stock ?? i.stock) }
            : i)
        : [...state.items, { ...action.payload, quantity: 1 }];
      return { ...state, items };
    }
    case 'REMOVE_ITEM':
      return { ...state, items: state.items.filter(i => i._id !== action.payload) };
    case 'UPDATE_QTY':
      return { ...state, items: state.items.map(i => i._id === action.payload.id ? { ...i, quantity: clampQty(action.payload.qty, i.stock) } : i) };
    case 'CLEAR_CART':
      return { ...state, items: [] };
    default: return state;
  }
};

export const CartProvider = ({ children }) => {
  const [state, dispatch] = useReducer(cartReducer, {
    items: loadCart()
  });

  useEffect(() => {
    localStorage.setItem('cart', JSON.stringify(state.items));
  }, [state.items]);

  const addToCart = (product) => dispatch({ type: 'ADD_ITEM', payload: product });
  const removeFromCart = (id) => dispatch({ type: 'REMOVE_ITEM', payload: id });
  const updateQuantity = (id, qty) => dispatch({ type: 'UPDATE_QTY', payload: { id, qty } });
  const clearCart = () => dispatch({ type: 'CLEAR_CART' });

  const totalItems = state.items.reduce((acc, i) => acc + i.quantity, 0);
  const totalPrice = state.items.reduce((acc, i) => acc + i.price * i.quantity, 0);

  return (
    <CartContext.Provider value={{ ...state, addToCart, removeFromCart, updateQuantity, clearCart, totalItems, totalPrice }}>
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => useContext(CartContext);
