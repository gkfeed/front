import { BlockList, isIP } from 'node:net';

const IPV4_SUBNETS: ReadonlyArray<readonly [network: string, prefix: number]> = [
  ['0.0.0.0', 8], // this network
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 3], // multicast, reserved and broadcast
];

const IPV6_SUBNETS: ReadonlyArray<readonly [network: string, prefix: number]> = [
  ['::', 96], // unspecified, loopback and IPv4-compatible
  ['::ffff:0:0:0', 96], // IPv4-translated
  ['64:ff9b:1::', 48], // local-use NAT64
  ['100::', 64], // discard-only
  ['2001::', 23], // protocol assignments, including Teredo
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4
  ['3fff::', 20], // documentation
  ['5f00::', 16], // segment routing
  ['fc00::', 7], // unique local
  ['fe80::', 10], // link-local
  ['fec0::', 10], // deprecated site-local
  ['ff00::', 8], // multicast
];

// BlockList also applies the IPv4 rules to IPv4-mapped IPv6 addresses.
const blockedAddresses = new BlockList();
for (const [network, prefix] of IPV4_SUBNETS) {
  blockedAddresses.addSubnet(network, prefix, 'ipv4');
  // NAT64 to public IPv4 must keep working on DNS64 networks.
  blockedAddresses.addSubnet(`64:ff9b::${network}`, 96 + prefix, 'ipv6');
}
for (const [network, prefix] of IPV6_SUBNETS) {
  blockedAddresses.addSubnet(network, prefix, 'ipv6');
}

/**
 * Returns true for addresses that must never be used by a public fetcher.
 *
 * This deliberately includes special-use and documentation ranges in
 * addition to RFC1918/private ranges. An address that is not globally
 * routable is not a safe destination for a server-side URL fetch.
 */
export function isPrivateAddress(address: string): boolean {
  const family = isIP(address);
  return !family || blockedAddresses.check(address, family === 4 ? 'ipv4' : 'ipv6');
}
