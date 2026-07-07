import { useState } from 'react';
import { login, register, hasRegisteredUsers } from './auth';
import { useToast } from './toastContext';

type Mode = 'login' | 'register';

interface LoginProps {
  onAuthenticated: (username: string) => void;
}

export default function Login({ onAuthenticated }: LoginProps) {
  const [mode, setMode] = useState<Mode>(() => (hasRegisteredUsers() ? 'login' : 'register'));
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'register') {
        if (password !== confirm) {
          setError('Passwords do not match.');
          return;
        }
        const res = await register(username.trim(), password);
        if (!res.ok) { setError(res.error ?? 'Registration failed.'); return; }
        toast.show(`Welcome, ${username.trim()}!`, 'success');
        onAuthenticated(username.trim());
      } else {
        const res = await login(username.trim(), password);
        if (!res.ok) { setError(res.error ?? 'Login failed.'); return; }
        toast.show(`Signed in as ${username.trim()}`, 'success');
        onAuthenticated(username.trim());
      }
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setConfirm('');
  }

  return (
    <div className="loginPage">
      <form className="loginCard" onSubmit={submit}>
        <div className="loginBrand">
          <span className="loginLogo">✈</span>
          <h1>FHL Parser</h1>
          <p className="loginSub">
            {mode === 'register'
              ? 'Create an account to keep your manifest data secure.'
              : 'Welcome back. Sign in to access your cargo manifest analytics.'}
          </p>
        </div>

        <hr className="loginDivider" />

        <label className="loginField">
          <span>Username</span>
          <input
            type="text"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Your username"
            autoFocus
          />
        </label>

        <label className="loginField">
          <span>Password</span>
          <span className="pwRow">
            <input
              type={showPw ? 'text' : 'password'}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
            />
            <button
              type="button"
              className="pwToggle"
              onClick={() => setShowPw((s) => !s)}
              tabIndex={-1}
              aria-label={showPw ? 'Hide password' : 'Show password'}
              title={showPw ? 'Hide password' : 'Show password'}
            >
              {showPw ? '🙈' : '👁'}
            </button>
          </span>
        </label>

        {mode === 'register' && (
          <label className="loginField">
            <span>Confirm password</span>
            <input
              type={showPw ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter your password"
            />
          </label>
        )}

        {error && <p className="loginError" role="alert">{error}</p>}

        <button type="submit" className="loginSubmit" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'register' ? 'Create Account' : 'Sign In'}
        </button>

        <p className="loginSwitch">
          {mode === 'login' ? (
            <>No account yet? <button type="button" className="linkBtn" onClick={() => switchMode('register')}>Register here</button></>
          ) : (
            <>Already have an account? <button type="button" className="linkBtn" onClick={() => switchMode('login')}>Sign in</button></>
          )}
        </p>

        <p className="loginNote">
          All your data is stored securely on this device only. Passwords are hashed with SHA-256.
        </p>
      </form>
    </div>
  );
}
