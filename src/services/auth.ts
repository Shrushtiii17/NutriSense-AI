export interface UserRecord {
  id: string;
  email: string;
  name: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

export interface UserSession {
  id: string;
  email: string;
  name: string;
  condition?: string;
  createdAt: string;
}

const USERS_STORAGE_KEY = 'nutrisense_users';
const SESSION_STORAGE_KEY = 'nutrisense_session';

/**
 * Generates a cryptographically secure random salt in hexadecimal.
 */
function generateSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Computes SHA-256 hash of salt + password using Web Crypto API.
 */
async function hashPasswordWithSalt(password: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${salt}:${password}`);

  if (typeof crypto !== 'undefined' && crypto.subtle && crypto.subtle.digest) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  // Fallback simple hash if Web Crypto subtle is unavailable in testing environments
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    hash = (hash << 5) - hash + data[i];
    hash |= 0;
  }
  return Math.abs(hash).toString(16).padStart(16, '0');
}

/**
 * Reads all stored user records from localStorage.
 */
function loadUsers(): UserRecord[] {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UserRecord[]) : [];
  } catch {
    return [];
  }
}

/**
 * Saves user records to localStorage.
 */
function saveUsers(users: UserRecord[]): void {
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // storage unavailable
  }
}

/**
 * Signs up a new user with salted Web Crypto hash.
 */
export async function signUp(
  email: string,
  password: string,
  name: string,
  rememberMe = true
): Promise<UserSession> {
  const normalizedEmail = email.trim().toLowerCase();
  const trimmedName = name.trim();

  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('A valid email address is required.');
  }

  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }

  if (!trimmedName) {
    throw new Error('Full legal name is required.');
  }

  const users = loadUsers();
  const existing = users.find((u) => u.email === normalizedEmail);
  if (existing) {
    throw new Error('An account with this email address already exists. Please log in.');
  }

  const salt = generateSalt();
  const passwordHash = await hashPasswordWithSalt(password, salt);

  const newUser: UserRecord = {
    id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    email: normalizedEmail,
    name: trimmedName,
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
  };

  users.push(newUser);
  saveUsers(users);

  const session: UserSession = {
    id: newUser.id,
    email: newUser.email,
    name: newUser.name,
    createdAt: newUser.createdAt,
  };

  saveSession(session, rememberMe);
  return session;
}

/**
 * Logs in an existing user by verifying their salted password hash.
 */
export async function logIn(
  email: string,
  password: string,
  rememberMe = true
): Promise<UserSession> {
  const normalizedEmail = email.trim().toLowerCase();
  const users = loadUsers();

  const user = users.find((u) => u.email === normalizedEmail);
  if (!user) {
    throw new Error('No account found with this email. Please check your credentials or sign up.');
  }

  const computedHash = await hashPasswordWithSalt(password, user.salt);
  if (computedHash !== user.passwordHash) {
    throw new Error('Incorrect password. Please verify your credentials.');
  }

  const session: UserSession = {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt,
  };

  saveSession(session, rememberMe);
  return session;
}

/**
 * Saves active session to storage.
 */
function saveSession(session: UserSession, rememberMe: boolean): void {
  try {
    const serialized = JSON.stringify(session);
    if (rememberMe) {
      localStorage.setItem(SESSION_STORAGE_KEY, serialized);
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      sessionStorage.setItem(SESSION_STORAGE_KEY, serialized);
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // storage error
  }
}

/**
 * Clears session on logout.
 */
export function logOut(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // storage error
  }
}

/**
 * Retrieves the currently authenticated session, if any.
 */
export function getSession(): UserSession | null {
  try {
    const rawLocal = localStorage.getItem(SESSION_STORAGE_KEY);
    if (rawLocal) {
      return JSON.parse(rawLocal) as UserSession;
    }
    const rawSession = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (rawSession) {
      return JSON.parse(rawSession) as UserSession;
    }
    return null;
  } catch {
    return null;
  }
}

export const authService = {
  signUp,
  logIn,
  logOut,
  getSession,
};

export default authService;

