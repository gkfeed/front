import { expect, test, type BrowserContext } from '@playwright/test';
import { measureBox } from './mockReader';

const CREDENTIALS = { username: 'automation', password: 'secret' };
const USER = { id: 0, name: CREDENTIALS.username };
const SESSION_COOKIE = 'gkfeed.session=fixture-session';
const COOKIE_ATTRIBUTES = '; Path=/; HttpOnly; SameSite=Lax';

async function mockCookieSession(context: BrowserContext) {
  function signedIn(cookie: string | undefined) {
    return cookie?.split('; ').includes(SESSION_COOKIE);
  }

  await context.route('**/api/v2/me', async (route) => {
    const headers = await route.request().allHeaders();
    expect(headers.authorization).toBeUndefined();
    await (signedIn(headers.cookie) ? route.fulfill({ json: USER }) : route.fulfill({ status: 401 }));
  });
  await context.route('**/api/v2/sessions', async (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().headers().authorization).toBeUndefined();
    expect(route.request().postDataJSON()).toEqual(CREDENTIALS);
    await route.fulfill({
      status: 201, json: USER,
      headers: { 'Set-Cookie': SESSION_COOKIE + COOKIE_ATTRIBUTES },
    });
  });
  await context.route('**/api/v2/sessions/current', async (route) => {
    expect(route.request().method()).toBe('DELETE');
    expect(signedIn((await route.request().allHeaders()).cookie)).toBe(true);
    await route.fulfill({
      status: 204,
      headers: { 'Set-Cookie': 'gkfeed.session=; Max-Age=0' + COOKIE_ATTRIBUTES },
    });
  });
  for (const [path, json] of [
    ['**/api/v1/list', []],
    ['**/api/v1/auth/credentials', []],
    ['**/api/v2/items/sync?*', { items: [], next_cursor: '', has_more: false, sync_cursor: 'fixture' }],
  ] as const) {
    await context.route(path, async (route) => {
      const headers = await route.request().allHeaders();
      expect(headers.authorization).toBeUndefined();
      expect(signedIn(headers.cookie)).toBe(true);
      await route.fulfill({ json });
    });
  }
}

test('migrates to a cookie session, reads protected data, restores on reload and logs out', async ({ browser, page, context, baseURL }) => {
  await mockCookieSession(context);
  const other = await browser.newContext({ baseURL });
  try {
    await mockCookieSession(other);
    await other.addCookies([{ name: 'gkfeed.session', value: 'fixture-session', url: baseURL!, httpOnly: true }]);
    const otherPage = await other.newPage();

    await page.addInitScript(() => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem('gkfeed.credentials', JSON.stringify({ username: 'previous-user', password: 'legacy' }));
        sessionStorage.setItem('seeded', 'true');
      }
    });
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Sign in to GKFEED' })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('gkfeed.credentials'))).toBeNull();

    await page.getByLabel('Username').fill(CREDENTIALS.username);
    await page.getByLabel('Password').fill(CREDENTIALS.password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('region', { name: 'My feeds' })).toBeVisible();

    const sync = page.waitForResponse('**/api/v2/items/sync?*');
    await page.goto('/reader');
    expect((await sync).status()).toBe(200);
    expect(await page.evaluate(() => localStorage.getItem('gkfeed.credentials'))).toBeNull();
    expect(await page.evaluate(() => document.cookie)).not.toContain('gkfeed.session');

    await page.goto('/login');
    await page.reload();
    await expect(page.getByText('Logged in as')).toContainText(USER.name);
    await page.getByRole('button', { name: 'Log out', exact: true }).click();
    await page.getByRole('button', { name: 'Log out', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Sign in to GKFEED' })).toBeVisible();
    expect((await context.cookies()).find((cookie) => cookie.name === 'gkfeed.session')).toBeUndefined();

    await otherPage.goto('/login');
    await expect(otherPage.getByText('Logged in as')).toContainText(USER.name);
  } finally {
    await other.close();
  }
});

test('finishes passkey sign-in with a browser WebAuthn assertion', async ({ page, context, baseURL }) => {
  await mockCookieSession(context);
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2', transport: 'internal', hasResidentKey: true,
      hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true,
    },
  });
  try {
    const challenge = 'AQIDBAUGBwgJCgsMDQ4PEA';
    const origin = baseURL!.replace('127.0.0.1', 'localhost');
    await page.route('**/api/v2/sessions/passkey/begin', async (route) => {
      expect(route.request().method()).toBe('POST');
      await route.fulfill({ json: { publicKey: { challenge, rpId: 'localhost', userVerification: 'required' } } });
    });
    await page.route('**/api/v2/sessions/passkey/finish', async (route) => {
      expect(route.request().method()).toBe('POST');
      const assertion = route.request().postDataJSON();
      expect(assertion).toMatchObject({
        type: 'public-key',
        response: { authenticatorData: expect.any(String), signature: expect.any(String) },
      });
      const clientData = JSON.parse(Buffer.from(assertion.response.clientDataJSON, 'base64url').toString());
      expect(clientData).toMatchObject({ type: 'webauthn.get', challenge, origin });
      await route.fulfill({
        status: 201, json: USER,
        headers: { 'Set-Cookie': SESSION_COOKIE + COOKIE_ATTRIBUTES },
      });
    });
    await page.goto(origin + '/login');
    await page.evaluate(async () => {
      await navigator.credentials.create({ publicKey: {
        rp: { id: 'localhost', name: 'Test RP' },
        user: { id: new Uint8Array([1]), name: 'automation', displayName: 'Automation' },
        challenge: new Uint8Array([2, 3, 4]),
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      } });
    });
    await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
    await expect(page.getByRole('region', { name: 'My feeds' })).toBeVisible();
  } finally {
    await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId });
    await cdp.detach();
  }
});

test('keeps the sign-in form readable and usable on a narrow screen', async ({ page }) => {
  await page.route('**/api/v2/me', (route) => route.fulfill({ status: 401 }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');

  await expect(page.getByRole('heading', { name: 'Sign in to GKFEED' })).toBeAttached();

  const username = page.getByLabel('Username');
  const password = page.getByLabel('Password');
  const submit = page.getByRole('button', { name: 'Sign in', exact: true });

  for (const control of [username, password, submit]) {
    const box = await measureBox(control);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  await expect(submit).toBeDisabled();
  await username.fill(CREDENTIALS.username);
  await password.fill(CREDENTIALS.password);
  await expect(submit).toBeEnabled();
});

test('registers a passkey from the login reminder and confirms last-key deletion', async ({ context, page, baseURL }) => {
  await mockCookieSession(context);
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2', transport: 'internal', hasResidentKey: true,
      hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true,
    },
  });
  const origin = baseURL!.replace('127.0.0.1', 'localhost');
  const keys: { id: string; name: string; created_at: string; last_used_at: null }[] = [];
  await page.route('**/api/v1/auth/credentials', (route) => route.fulfill({ json: keys }));
  await page.route('**/api/v1/auth/register/begin', async (route) => {
    expect(route.request().postDataJSON()).toEqual({ name: 'Laptop' });
    await route.fulfill({ json: { publicKey: {
      rp: { id: 'localhost', name: 'GKFEED' },
      user: { id: 'AQ', name: USER.name, displayName: USER.name },
      challenge: 'AQIDBAUGBwgJCgsMDQ4PEA',
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    } } });
  });
  await page.route('**/api/v1/auth/register/finish', async (route) => {
    const credential = route.request().postDataJSON();
    expect(credential.response.attestationObject).toEqual(expect.any(String));
    const key = { id: credential.id, name: 'Laptop' };
    keys.push({ ...key, created_at: '2026-03-20T12:00:00Z', last_used_at: null });
    await route.fulfill({ json: key });
  });
  await page.route('**/api/v1/auth/credentials/*', async (route) => {
    expect(route.request().method()).toBe('DELETE');
    expect(route.request().url()).toBe(origin + '/api/v1/auth/credentials/' + keys[0].id);
    keys.pop();
    await route.fulfill({ status: 204 });
  });
  await page.goto(origin + '/login');
  await page.getByLabel('Username').fill(USER.name);
  await page.getByLabel('Password').fill(CREDENTIALS.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('link', { name: 'Add passkey' }).click();
  await expect(page.locator('#security')).toBeInViewport();
  await expect(page.getByText('No passkeys yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add passkey' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Passkey name').fill('Laptop');
  await page.evaluate(() => {
    Object.defineProperty(navigator.credentials, 'create', {
      configurable: true,
      value: () => { throw new DOMException('Cancelled', 'NotAllowedError'); },
    });
  });
  await dialog.getByText('Continue').click();
  await expect(dialog.getByLabel('Passkey name')).toBeEnabled();
  await expect(dialog.getByLabel('Passkey name')).toHaveValue('Laptop');
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await page.evaluate(() => Reflect.deleteProperty(navigator.credentials, 'create'));
  await dialog.getByText('Continue').click();
  await expect(page.getByText('Never used')).toBeVisible();
  await page.locator('#security').getByText('Delete').click();
  await expect(dialog).toContainText('last passkey');
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('No passkeys yet.')).toBeVisible();
});

test('keeps existing keys manageable without browser registration support', async ({ context, page, baseURL }) => {
  await mockCookieSession(context);
  await context.addCookies([{ name: 'gkfeed.session', value: 'fixture-session', url: baseURL!, httpOnly: true }]);
  await page.addInitScript(() => {
    Object.defineProperty(PublicKeyCredential, 'parseCreationOptionsFromJSON', { value: undefined });
  });
  const key = { id: 'AQ', name: 'Phone', created_at: '2026-03-20T12:00:00Z', last_used_at: '2026-03-21T12:00:00Z' };
  await page.route('**/api/v1/auth/credentials', (route) => route.fulfill({ json: [key, { ...key, id: 'Ag', name: '' }] }));
  await page.goto('/settings');
  const security = page.locator('#security');
  await security.locator('summary').click();
  await expect(security.getByText('Add passkey')).toBeDisabled();
  await expect(security.getByText(/This browser can’t create passkeys/)).toBeVisible();
  await expect(security.getByText(/^Used .+ at /)).toHaveCount(2);
  await security.getByText('Delete').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Phone');
  await expect(dialog).not.toContainText('last passkey');
  await dialog.getByText('Cancel').click();
  await expect(dialog).toHaveCount(0);
});

test('aligns passkey actions and identifies unnamed keys by creation date on removal', async ({ context, page, baseURL }) => {
  await mockCookieSession(context);
  await context.addCookies([{ name: 'gkfeed.session', value: 'fixture-session', url: baseURL!, httpOnly: true }]);
  const key = { id: 'AQ', name: 'Laptop'.repeat(12), created_at: '2026-03-20T12:00:00Z', last_used_at: null };
  await page.route('**/api/v1/auth/credentials', (route) => route.fulfill({ json: [key, { ...key, id: 'Ag', name: '' }] }));
  await page.goto('/settings#security');
  const security = page.locator('#security');
  await expect(security.getByText('Unnamed')).toBeVisible();
  const buttons = security.getByRole('button', { name: 'Delete' });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const positions = await buttons.evaluateAll((elements, width) => elements.map((button) => {
      const row = button.parentElement!.getBoundingClientRect();
      const text = button.previousElementSibling!.getBoundingClientRect();
      const action = button.getBoundingClientRect();
      return width === 390
        ? action.right === row.right && action.left >= text.right
        : action.left === row.left && action.top >= text.bottom;
    }), width);
    expect(positions).toEqual([true, true]);
  }
  const created = await security.getByText(/^Created /).last().innerText();
  await buttons.last().click();
  await expect(page.getByRole('dialog')).toHaveAccessibleName(`Delete “${created.slice('Created '.length)}”?`);
});

test('keeps the security card closed until it is opened by keyboard', async ({ context, page, baseURL }) => {
  await mockCookieSession(context);
  await context.addCookies([{ name: 'gkfeed.session', value: 'fixture-session', url: baseURL!, httpOnly: true }]);
  await page.route('**/api/v1/auth/credentials', (route) => route.fulfill({ json: [] }));
  await page.goto('/settings');
  const security = page.locator('#security');
  const add = security.getByRole('button', { name: 'Add passkey' });
  await expect(security.getByRole('heading', { name: 'Security' })).toBeVisible();
  await expect(add).toBeHidden();
  await security.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(security.getByText('No passkeys yet.')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(add).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog').getByLabel('Passkey name')).toBeVisible();
});

test('dismisses the reminder until sign-in or permanently for this browser account', async ({ context, page }) => {
  await mockCookieSession(context);
  async function signIn() {
    await page.goto('/login');
    await page.getByLabel('Username').fill(USER.name);
    await page.getByLabel('Password').fill(CREDENTIALS.password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('region', { name: 'My feeds' })).toBeVisible();
  }
  const link = page.getByRole('link', { name: 'Add passkey' });
  await signIn();
  const dismiss = page.getByRole('button', { name: 'Dismiss reminder' });
  const button = await measureBox(dismiss);
  const icon = await measureBox(dismiss.locator('svg'));
  expect([button.width, button.height, icon.width, icon.height]).toEqual([40, 44, 20, 20]);
  expect(icon.x + icon.width / 2).toBeCloseTo(button.x + button.width / 2, 1);
  expect(icon.y + icon.height / 2).toBeCloseTo(button.y + button.height / 2, 1);
  await page.mouse.click(icon.x + icon.width / 2, icon.y + icon.height / 2);
  await expect(link).toHaveCount(0);
  await context.clearCookies();
  await signIn();
  await page.getByText('Don’t show again').click();
  await expect(link).toHaveCount(0);
  await context.clearCookies();
  await signIn();
  await expect(link).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('gkfeed.hidePasskeyReminder.0'))).toBe('true');
});
