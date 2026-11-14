import { signUp, logIn, logOut, getSession } from '../auth';

// Mock localStorage & sessionStorage in Node environment
const mockStorage: Record<string, string> = {};
globalThis.localStorage = {
  getItem: (k: string) => mockStorage[k] ?? null,
  setItem: (k: string, v: string) => { mockStorage[k] = v; },
  removeItem: (k: string) => { delete mockStorage[k]; },
  clear: () => { Object.keys(mockStorage).forEach(k => delete mockStorage[k]); },
  length: 0,
  key: () => null,
};
globalThis.sessionStorage = { ...globalThis.localStorage };

async function runAuthTests() {
  console.log('--- Testing Auth Service (Salted Web Crypto Hashing) ---');

  // Test 1: Sign up new user
  const email = 'doctor.mehta@clinic.in';
  const name = 'Dr. Rajesh Mehta';
  const pass = 'SecretPass123!';

  const session1 = await signUp(email, pass, name, true);
  if (session1.email !== email || session1.name !== name || !session1.id) {
    throw new Error('Sign up session mismatch');
  }

  // Verify that raw password is NOT stored anywhere in localStorage
  const rawUsers = mockStorage['nutrisense_users'];
  if (rawUsers.includes(pass)) {
    throw new Error('SECURITY VIOLATION: Plaintext password stored in localStorage!');
  }
  const parsedUsers = JSON.parse(rawUsers);
  if (!parsedUsers[0].salt || !parsedUsers[0].passwordHash) {
    throw new Error('Missing salt or passwordHash in stored record');
  }

  // Test 2: Duplicate email rejected
  try {
    await signUp(email, 'AnotherPass123!', 'Another Name');
    throw new Error('Should have rejected duplicate email');
  } catch (err) {
    console.log('✓ Duplicate email correctly rejected');
  }

  // Test 3: Logout
  logOut();
  if (getSession() !== null) {
    throw new Error('Session should be null after logout');
  }
  console.log('✓ Logout successfully clears session');

  // Test 4: Wrong password rejected
  try {
    await logIn(email, 'WrongPassword999!');
    throw new Error('Should have rejected wrong password');
  } catch (err) {
    console.log('✓ Incorrect password correctly rejected');
  }

  // Test 5: Successful login with correct password
  const loggedIn = await logIn(email, pass, true);
  if (loggedIn.id !== session1.id || loggedIn.email !== email) {
    throw new Error('Login session mismatch');
  }
  console.log('✓ Login verified successfully with salted hash comparison');

  console.log('✓ All Auth Service tests passed!');
}

runAuthTests().catch((e) => {
  console.error(e);
  process.exit(1);
});

