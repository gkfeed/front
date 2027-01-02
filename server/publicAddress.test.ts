import { beforeEach, describe, expect, it, vi } from 'vitest';

const dnsLookup = vi.hoisted(() => vi.fn());

vi.mock('node:dns/promises', () => ({ lookup: dnsLookup }));

import {
  createPinnedLookup,
  isPrivateAddress,
  resolvePublicAddress,
} from './publicAddress.js';

beforeEach(() => {
  dnsLookup.mockReset();
});

describe('isPrivateAddress', () => {
  it('rejects private, local, reserved, and special-use IPv4 addresses', () => {
    [
      '0.0.0.0',
      '10.0.0.1',
      '100.64.0.1',
      '127.0.0.1',
      '169.254.1.1',
      '172.16.0.1',
      '192.0.0.1',
      '192.0.2.1',
      '192.168.1.1',
      '198.18.0.1',
      '198.51.100.1',
      '203.0.113.1',
      '224.0.0.1',
      '255.255.255.255',
    ].forEach((address) => expect(isPrivateAddress(address), address).toBe(true));
  });

  it('rejects private, local, reserved, and special-use IPv6 addresses', () => {
    [
      '::',
      '::1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      '::ffff:192.168.1.1',
      '::192.0.2.1',
      'fc00::1',
      'fd12:3456::1',
      'fe80::1',
      'ff02::1',
      '2001:db8::1',
    ].forEach((address) => expect(isPrivateAddress(address), address).toBe(true));
  });

  it('accepts globally routable IPv4 and IPv6 addresses', () => {
    expect(isPrivateAddress('93.184.216.34')).toBe(false);
    expect(isPrivateAddress('2606:2800:220:1:248:1893:25c8:1946')).toBe(false);
    expect(isPrivateAddress('::ffff:93.184.216.34')).toBe(false);
  });

  // [range, first blocked, last blocked, adjacent addresses outside every blocked range]
  const ipv4Ranges: Array<[string, string, string, string[]]> = [
    ['0.0.0.0/8', '0.0.0.0', '0.255.255.255', ['1.0.0.0']],
    ['10.0.0.0/8', '10.0.0.0', '10.255.255.255', ['9.255.255.255', '11.0.0.0']],
    ['100.64.0.0/10', '100.64.0.0', '100.127.255.255', ['100.63.255.255', '100.128.0.0']],
    ['127.0.0.0/8', '127.0.0.0', '127.255.255.255', ['126.255.255.255', '128.0.0.0']],
    ['169.254.0.0/16', '169.254.0.0', '169.254.255.255', ['169.253.255.255', '169.255.0.0']],
    ['172.16.0.0/12', '172.16.0.0', '172.31.255.255', ['172.15.255.255', '172.32.0.0']],
    ['192.0.0.0/24', '192.0.0.0', '192.0.0.255', ['191.255.255.255', '192.0.1.0']],
    ['192.0.2.0/24', '192.0.2.0', '192.0.2.255', ['192.0.1.255', '192.0.3.0']],
    ['192.168.0.0/16', '192.168.0.0', '192.168.255.255', ['192.167.255.255', '192.169.0.0']],
    ['198.18.0.0/15', '198.18.0.0', '198.19.255.255', ['198.17.255.255', '198.20.0.0']],
    ['198.51.100.0/24', '198.51.100.0', '198.51.100.255', ['198.51.99.255', '198.51.101.0']],
    ['203.0.113.0/24', '203.0.113.0', '203.0.113.255', ['203.0.112.255', '203.0.114.0']],
    ['224.0.0.0/3', '224.0.0.0', '255.255.255.255', ['223.255.255.255']],
  ];

  describe.each([
    ['plain IPv4', ''],
    ['IPv4-mapped', '::ffff:'],
    ['NAT64', '64:ff9b::'],
  ])('%s', (_form, prefix) => {
    it.each(ipv4Ranges)('blocks exactly %s', (_range, first, last, neighbours) => {
      expect(isPrivateAddress(prefix + first), first).toBe(true);
      expect(isPrivateAddress(prefix + last), last).toBe(true);
      neighbours.forEach((address) => expect(isPrivateAddress(prefix + address), address).toBe(false));
    });
  });

  it.each<[string, string, string, string[]]>([
    ['::/96', '::', '::ffff:ffff', ['::1:0:0']],
    ['::ffff:0:0:0/96', '::ffff:0:0:0', '::ffff:0:ffff:ffff', ['::fffe:ffff:ffff:ffff', '::ffff:1:0:0']],
    ['64:ff9b:1::/48', '64:ff9b:1::', '64:ff9b:1:ffff:ffff:ffff:ffff:ffff', ['64:ff9b:0:ffff:ffff:ffff:ffff:ffff', '64:ff9b:2::']],
    ['100::/64', '100::', '100::ffff:ffff:ffff:ffff', ['ff:ffff:ffff:ffff:ffff:ffff:ffff:ffff', '100:0:0:1::']],
    ['2001::/23', '2001::', '2001:1ff:ffff:ffff:ffff:ffff:ffff:ffff', ['2000:ffff:ffff:ffff:ffff:ffff:ffff:ffff', '2001:200::']],
    ['2001:db8::/32', '2001:db8::', '2001:db8:ffff:ffff:ffff:ffff:ffff:ffff', ['2001:db7:ffff:ffff:ffff:ffff:ffff:ffff', '2001:db9::']],
    ['2002::/16', '2002::', '2002:ffff:ffff:ffff:ffff:ffff:ffff:ffff', ['2001:ffff:ffff:ffff:ffff:ffff:ffff:ffff', '2003::']],
    ['3fff::/20', '3fff::', '3fff:fff:ffff:ffff:ffff:ffff:ffff:ffff', ['3ffe:ffff:ffff:ffff:ffff:ffff:ffff:ffff', '3fff:1000::']],
    ['5f00::/16', '5f00::', '5f00:ffff:ffff:ffff:ffff:ffff:ffff:ffff', ['5eff:ffff:ffff:ffff:ffff:ffff:ffff:ffff', '5f01::']],
    ['fc00::/7', 'fc00::', 'fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff', ['fbff:ffff:ffff:ffff:ffff:ffff:ffff:ffff', 'fe00::']],
    ['fe80::/10', 'fe80::', 'febf:ffff:ffff:ffff:ffff:ffff:ffff:ffff', ['fe7f:ffff:ffff:ffff:ffff:ffff:ffff:ffff']],
    ['fec0::/10', 'fec0::', 'feff:ffff:ffff:ffff:ffff:ffff:ffff:ffff', []],
    ['ff00::/8', 'ff00::', 'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff', []],
  ])('blocks exactly %s', (_range, first, last, neighbours) => {
    expect(isPrivateAddress(first), first).toBe(true);
    expect(isPrivateAddress(last), last).toBe(true);
    neighbours.forEach((address) => expect(isPrivateAddress(address), address).toBe(false));
  });

  it.each([
    '64:ff9b::7f00:1',
    '64:ff9b::10.0.0.1',
    '64:ff9b:1::a00:1',
    '2002:7f00:1::',
    '2002:c0a8:101::1',
    '2001:0:4136:e378::1',
    'fec0::1',
    '100::1',
    '3fff::1',
    '::ffff:0:127.0.0.1',
  ])('blocks special-use or embedded address %s', (address) => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it.each(['fe80::1%eth0', '::ffff:127.0.0.1%eth0', '[::1]', '[2606:4700:4700::1111]'])(
    'keeps rejecting %s',
    (address) => {
      expect(isPrivateAddress(address)).toBe(true);
    },
  );

  it.each([
    '8.8.8.8',
    '::ffff:8.8.8.8',
    '::ffff:808:808',
    '2606:4700:4700::1111',
    '2a00:1450::1',
    '64:ff9b::8.8.8.8',
    '64:ff9b::808:808',
  ])('allows public address %s', (address) => {
    expect(isPrivateAddress(address)).toBe(false);
  });

  it('fails closed for invalid and hostname values', () => {
    ['localhost', '127.0.0.1.evil.example', 'not-an-address', '999.1.1.1'].forEach((address) => {
      expect(isPrivateAddress(address), address).toBe(true);
    });
  });
});

describe('resolvePublicAddress request cancellation', () => {
  it.each([
    { remaining: 10_000, reason: 'aborted' },
    { remaining: 0, reason: 'timeout' },
  ])('skips DNS for a pre-cancelled request and reports $reason', async ({ remaining, reason }) => {
    const context = {
      signal: AbortSignal.abort(),
      deadline: Date.now() + remaining,
      remainingMs: () => remaining,
    };

    await expect(resolvePublicAddress(new URL('https://example.com/'), context))
      .rejects.toMatchObject({ reason });
    expect(dnsLookup).not.toHaveBeenCalled();
  });

  it('stops waiting for DNS when the request context is aborted', async () => {
    const controller = new AbortController();
    dnsLookup.mockReturnValue(new Promise(() => {}));
    const context = {
      signal: controller.signal,
      deadline: Date.now() + 10_000,
      remainingMs: (maximum = Number.POSITIVE_INFINITY) => maximum,
    };

    const pending = resolvePublicAddress(new URL('https://example.com/'), context);
    controller.abort();

    await expect(pending).rejects.toMatchObject({ reason: 'aborted' });
  });
});

describe('resolvePublicAddress', () => {
  it('rejects a literal local address without a DNS request', async () => {
    await expect(resolvePublicAddress(new URL('http://127.0.0.1/')))
      .rejects.toMatchObject({ reason: 'private' });
    expect(dnsLookup).not.toHaveBeenCalled();
  });

  it('rejects a NAT64 loopback literal without a DNS request', async () => {
    await expect(resolvePublicAddress(new URL('http://[64:ff9b::127.0.0.1]/')))
      .rejects.toMatchObject({ reason: 'private' });
    expect(dnsLookup).not.toHaveBeenCalled();
  });

  it('rejects localhost when DNS resolves it to loopback', async () => {
    dnsLookup.mockResolvedValue([{ address: '::1', family: 6 }]);

    await expect(resolvePublicAddress(new URL('http://localhost/')))
      .rejects.toMatchObject({ reason: 'private' });
  });

  it('rejects a hostname when any DNS answer is private', async () => {
    dnsLookup.mockResolvedValue([
      { address: '93.184.216.34', family: 4 },
      { address: '10.0.0.7', family: 4 },
    ]);

    await expect(resolvePublicAddress(new URL('https://mixed.example/')))
      .rejects.toMatchObject({ reason: 'private' });
  });

  it('returns the first public DNS answer for pinning', async () => {
    dnsLookup.mockResolvedValue([
      { address: '2606:2800:220:1:248:1893:25c8:1946', family: 6 },
      { address: '93.184.216.34', family: 4 },
    ]);

    await expect(resolvePublicAddress(new URL('https://example.com/')))
      .resolves.toEqual({
        address: '2606:2800:220:1:248:1893:25c8:1946',
        family: 6,
      });
    expect(dnsLookup).toHaveBeenCalledWith('example.com', { all: true, verbatim: true });
  });

  it('maps DNS failures to an unresolvable public HTTP error', async () => {
    dnsLookup.mockRejectedValue(new Error('NXDOMAIN'));

    await expect(resolvePublicAddress(new URL('https://missing.example/')))
      .rejects.toMatchObject({ reason: 'unresolvable' });
  });
});

describe('createPinnedLookup', () => {
  it('always returns the validated address in all-address mode', async () => {
    const address = { address: '93.184.216.34', family: 4 as const };
    const lookup = createPinnedLookup(address);

    await expect(new Promise((resolve, reject) => {
      lookup('attacker-controlled.example', { all: true }, (error, addresses) => {
        if (error) reject(error);
        else resolve(addresses);
      });
    })).resolves.toEqual([address]);
  });

  it('always returns the validated address in single-address mode', async () => {
    const address = { address: '2606:2800:220:1:248:1893:25c8:1946', family: 6 as const };
    const lookup = createPinnedLookup(address);

    await expect(new Promise((resolve, reject) => {
      lookup('attacker-controlled.example', { all: false }, (error, resolvedAddress, family) => {
        if (error) reject(error);
        else resolve({ address: resolvedAddress, family });
      });
    })).resolves.toEqual(address);
  });
});
