import React, { useState } from 'react';
import { DEMO_ACCOUNTS, resetDemoData } from './demoBackend';

const bar = {
  position: 'fixed', left: '50%', bottom: 14, transform: 'translateX(-50%)', zIndex: 9999, maxWidth: '92vw',
  background: 'rgba(27, 67, 50, 0.95)', color: '#f1faee', borderRadius: 999, padding: '8px 16px',
  font: '13px/1.4 system-ui, sans-serif', boxShadow: '0 6px 24px rgba(0,0,0,.3)', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap',
};
const linkBtn = { background: 'none', border: 0, color: '#b7e4c7', cursor: 'pointer', textDecoration: 'underline', font: 'inherit', padding: 0 };

export function DemoBanner() {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <div style={bar} role="note">
      <span>Demo with sample data. No payments, emails or AI. Your changes stay in this browser only.</span>
      <button style={linkBtn} onClick={() => {
        resetDemoData(); localStorage.removeItem('token'); localStorage.removeItem('user'); localStorage.removeItem('cart');
        window.location.hash = '#/'; window.location.reload();
      }}>Reset demo</button>
      <a style={{ color: '#b7e4c7' }} href="https://github.com/Benarji-kasimkota/harvest_hub">Source code</a>
      <button style={{ ...linkBtn, textDecoration: 'none' }} aria-label="Hide" onClick={() => setHidden(true)}>✕</button>
    </div>
  );
}

export function DemoSignIn({ onPick, disabled }) {
  return (
    <div style={{ margin: '0 0 18px', padding: 14, borderRadius: 12, background: '#f1f8f4', border: '1px solid #b7e4c7' }}>
      <p style={{ margin: '0 0 10px', fontWeight: 600 }}>Try a demo account</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {DEMO_ACCOUNTS.map(a => (
          <button key={a.role} type="button" className="btn-secondary" disabled={disabled}
            onClick={() => onPick(a.email)} style={{ padding: '6px 12px' }}>
            {a.label}
          </button>
        ))}
      </div>
      <p style={{ margin: '10px 0 0', fontSize: 12, color: '#52796f' }}>No password needed. Each one opens that role's dashboard.</p>
    </div>
  );
}
