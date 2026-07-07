/**
 * Client-side authentication.
 *
 * This is intended for a local-only single-user demo app (data never leaves
 * the browser). Passwords are never stored in cleartext: we hash them with
 * SHA-256 + a per-user random salt using the Web Crypto API. For a real
 * product you would validate credentials on a server — but this keeps the
 * FHL data private to whoever unlocks the session on this device.
 */

export interface StoredUser {
  username: string;
  /** Hex-encoded SHA-256(salt + password). */
  hash: string;
  /** Hex-encoded 16-byte salt. */
  salt: string;
  createdAt: number;
}

export interface Session {
  username: string;
  /** Epoch ms when the session expires. */
  expiresAt: number;
}

const USERS_KEY = 'fhl-users';
const SESSION_KEY = 'fhl-session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function randomSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return toHex(bytes.buffer);
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const data = enc.encode(salt + password);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toHex(digest);
}

function readUsers(): Record<string, StoredUser> {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, StoredUser>) : {};
  } catch {
    return {};
  }
}

function writeUsers(users: Record<string, StoredUser>) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

export interface AuthResult {
  ok: boolean;
  error?: string;
}

function validateCredentials(username: string, password: string): string | null {
  if (!username || username.length < 3) {
    return 'Username must be at least 3 characters.';
  }
  if (!/^[a-zA-Z0-9_.-]+$/.test(username)) {
    return 'Username may only contain letters, numbers, dots, dashes, underscores.';
  }
  if (!password || password.length < 6) {
    return 'Password must be at least 6 characters.';
  }
  return null;
}

export async function register(username: string, password: string): Promise<AuthResult> {
  const invalid = validateCredentials(username, password);
  if (invalid) return { ok: false, error: invalid };

  const users = readUsers();
  const key = username.toLowerCase();
  if (users[key]) {
    return { ok: false, error: 'That username is already taken.' };
  }
  const salt = randomSalt();
  const hash = await hashPassword(password, salt);
  users[key] = { username, hash, salt, createdAt: Date.now() };
  writeUsers(users);
  startSession(username);
  return { ok: true };
}

export async function login(username: string, password: string): Promise<AuthResult> {
  if (!username || !password) {
    return { ok: false, error: 'Enter your username and password.' };
  }
  const users = readUsers();
  const key = username.toLowerCase();
  const user = users[key];
  // Always run a hash to avoid revealing whether a username exists via timing.
  const salt = user?.salt ?? '00000000000000000000000000000000';
  const hash = await hashPassword(password, salt);
  if (!user || user.hash !== hash) {
    return { ok: false, error: 'Invalid username or password.' };
  }
  startSession(user.username);
  return { ok: true };
}

export function startSession(username: string) {
  const session: Session = { username, expiresAt: Date.now() + SESSION_TTL_MS };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function getSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as Session;
    if (Date.now() > session.expiresAt) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function logout() {
  localStorage.removeItem(SESSION_KEY);
}

export function hasRegisteredUsers(): boolean {
  return Object.keys(readUsers()).length > 0;
}

/**
 * Seeds a default admin account (admin / admin123) on first run.
 * Only creates the account if no "admin" user exists yet.
 * Call this once during app initialisation.
 */
export async function seedDefaultAdmin(): Promise<void> {
  const users = readUsers();
  if (users['admin']) return; // already exists — do nothing
  const salt = randomSalt();
  const hash = await hashPassword('admin123', salt);
  users['admin'] = { username: 'admin', hash, salt, createdAt: Date.now() };
  writeUsers(users);
}
