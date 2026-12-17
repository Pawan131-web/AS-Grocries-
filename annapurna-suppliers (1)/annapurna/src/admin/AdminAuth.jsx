import { useState } from 'react';
import { ShieldCheck, Lock, KeyRound } from 'lucide-react';
import { adminFetch } from './api.js';

export function AdminGate({ onUnlocked }) {
  const [secret, setSecret] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async e => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await adminFetch('/gate', { method: 'POST', body: { secret } });
      onUnlocked();
    } catch (ex) {
      setErr(ex.message || 'Access denied');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adm-auth-wrap">
      <form className="adm-auth-card" onSubmit={submit}>
        <div className="adm-auth-brand">
          <img src="/Image/logo-transparent.png" alt="Annapurna Suppliers" />
          <div>
            <h1>Access Verification</h1>
            <span style={{ fontSize: 12, color: '#64748B' }}>Annapurna Suppliers Admin</span>
          </div>
        </div>
        <p style={{ margin: 0, color: '#6A6A70', fontSize: 14 }}>Enter the access key to continue.</p>
        <label className="adm-field">
          Access Key
          <input type="password" value={secret} onChange={e => setSecret(e.target.value)} required autoFocus />
        </label>
        {err && <div style={{ color: '#E11D2E', fontSize: 13, fontWeight: 600 }}>{err}</div>}
        <button type="submit" className="btn" disabled={busy}>{busy ? 'Verifying...' : 'Continue'}</button>
      </form>
    </div>
  );
}

export function AdminLogin({ onSuccess }) {
  const [step, setStep] = useState('login'); // login | 2fa
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const handleLogin = async e => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const res = await adminFetch('/login', { method: 'POST', body: { email, password } });
      if (res.requires2FA) {
        setStep('2fa');
      } else if (res.admin) {
        onSuccess(res.admin);
      }
    } catch (ex) {
      setErr(ex.message || 'Invalid email or password');
    } finally {
      setBusy(false);
    }
  };

  const handle2FA = async e => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const res = await adminFetch('/2fa/verify', { method: 'POST', body: { code } });
      onSuccess(res.admin);
    } catch (ex) {
      setErr(ex.message || 'Invalid code');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adm-auth-wrap">
      {step === 'login' ? (
        <form className="adm-auth-card" onSubmit={handleLogin}>
          <div className="adm-auth-brand">
            <img src="/Image/logo-transparent.png" alt="Annapurna Suppliers" />
            <div>
              <h1>Annapurna Admin</h1>
              <span style={{ fontSize: 12, color: '#64748B' }}>Storefront &amp; Inventory Console</span>
            </div>
          </div>
          <p style={{ margin: 0, color: '#6A6A70', fontSize: 14 }}>Sign in with your administrator credentials.</p>
          <label className="adm-field">
            Email
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="username" />
          </label>
          <label className="adm-field">
            Password
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} required autoComplete="current-password" />
          </label>
          {err && <div style={{ color: '#E11D2E', fontSize: 13, fontWeight: 600 }}>{err}</div>}
          <button type="submit" className="btn" disabled={busy}>{busy ? 'Signing in...' : 'Sign In'}</button>
        </form>
      ) : (
        <form className="adm-auth-card" onSubmit={handle2FA}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <KeyRound size={22} strokeWidth={1.8} color="#E11D2E" />
            <h1>Two-Factor Code</h1>
          </div>
          <p style={{ margin: 0, color: '#6A6A70', fontSize: 14 }}>Enter the 6-digit code from your authenticator app or a backup code.</p>
          <label className="adm-field">
            Authentication Code
            <input type="text" value={code} onChange={e => setCode(e.target.value)} placeholder="123456" required autoFocus />
          </label>
          {err && <div style={{ color: '#E11D2E', fontSize: 13, fontWeight: 600 }}>{err}</div>}
          <button type="submit" className="btn" disabled={busy}>{busy ? 'Verifying...' : 'Verify & Enter'}</button>
          <button type="button" className="btn ghost sm" onClick={() => { setStep('login'); setErr(''); }}>Back to login</button>
        </form>
      )}
    </div>
  );
}

export function TotpSetupCard({ onDone }) {
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const startSetup = async () => {
    setErr('');
    setBusy(true);
    try {
      const data = await adminFetch('/2fa/setup', { method: 'POST', body: {} });
      setSetup(data);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmSetup = async e => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await adminFetch('/2fa/enable', { method: 'POST', body: { code } });
      onDone();
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adm-card" style={{ maxWidth: 520 }}>
      <h2 style={{ margin: '0 0 8px' }}>Enable Two-Factor Authentication (Required)</h2>
      <p style={{ margin: '0 0 14px', color: '#6A6A70', fontSize: 14 }}>Scan the QR code with Google Authenticator or Authy, save your backup codes, and enter a 6-digit code to activate.</p>
      {!setup ? (
        <button type="button" className="btn" onClick={startSetup} disabled={busy}>{busy ? 'Generating...' : 'Generate 2FA QR Code'}</button>
      ) : (
        <form onSubmit={confirmSetup} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <img src={setup.qrDataUrl} alt="2FA QR Code" style={{ width: 180, height: 180, border: '1px solid #E8E6E1', borderRadius: 12 }} />
          <div style={{ fontSize: 12.5, color: '#6A6A70' }}>Manual key: <code>{setup.manualKey}</code></div>
          <div style={{ background: '#F5F4F1', padding: 12, borderRadius: 10 }}>
            <strong style={{ fontSize: 12.5, display: 'block', marginBottom: 6 }}>Backup Codes (save safely):</strong>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4, fontSize: 12 }}>
              {setup.backupCodes.map(c => <code key={c}>{c}</code>)}
            </div>
          </div>
          <label className="adm-field">
            Verify 6-digit code
            <input type="text" value={code} onChange={e => setCode(e.target.value)} placeholder="123456" required />
          </label>
          {err && <div style={{ color: '#E11D2E', fontSize: 13 }}>{err}</div>}
          <button type="submit" className="btn" disabled={busy}>{busy ? 'Enabling...' : 'Activate 2FA'}</button>
        </form>
      )}
    </div>
  );
}
