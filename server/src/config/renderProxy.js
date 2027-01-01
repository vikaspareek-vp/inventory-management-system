import ipaddr from 'ipaddr.js';

// Render terminates public traffic at its load balancer, optionally preceded
// by Cloudflare. Trust only the immediate peer and a verified Cloudflare hop.
// Source: https://www.cloudflare.com/ips-v4 and https://www.cloudflare.com/ips-v6
const edgeNetworks = [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
  '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22', '2400:cb00::/32',
  '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32',
  '2a06:98c0::/29', '2c0f:f248::/32',
].map(range => ipaddr.parseCIDR(range));

function isCloudflare(ip) {
  return edgeNetworks.some(([network, prefix]) =>
    ip.kind() === network.kind() && ip.match(network, prefix));
}

// Diagnostic labels describe address ranges only, independent of proxy trust.
export function classifyAddress(address) {
  if (!address || address.length > 64 || !ipaddr.isValid(address)) return 'invalid';
  const ip = ipaddr.process(address);
  return isCloudflare(ip) ? 'cloudflare' : ip.range();
}

export function trustRenderProxy(address, hop) {
  if (hop === 0) return true;
  if (hop !== 1 || !ipaddr.isValid(address)) return false;
  return isCloudflare(ipaddr.process(address));
}
