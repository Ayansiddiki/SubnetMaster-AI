export type IPv4Integer = number;

export interface ParsedCIDR {
  readonly cidr: string;
  readonly ip: string;
  readonly prefix: number;
}

export interface IPv4Binary {
  readonly dotted: string;
  readonly compact: string;
  readonly octets: readonly [string, string, string, string];
}

export interface CIDRInfo {
  readonly cidr: string;
  readonly ip: string;
  readonly prefix: number;
  readonly subnetMask: string;
  readonly wildcardMask: string;
  readonly networkAddress: string;
  readonly broadcastAddress: string;
  readonly firstHost: string;
  readonly lastHost: string;
  readonly totalHosts: number;
  readonly usableHosts: number;
  readonly binary: {
    readonly ip: IPv4Binary;
    readonly subnetMask: IPv4Binary;
    readonly wildcardMask: IPv4Binary;
    readonly networkAddress: IPv4Binary;
    readonly broadcastAddress: IPv4Binary;
    readonly firstHost: IPv4Binary;
    readonly lastHost: IPv4Binary;
  };
}

export interface CIDRRange {
  readonly cidr: string;
  readonly prefix: number;
  readonly networkAddress: string;
  readonly broadcastAddress: string;
  readonly firstHost: string;
  readonly lastHost: string;
  readonly totalHosts: number;
  readonly usableHosts: number;
  readonly start: IPv4Integer;
  readonly end: IPv4Integer;
}

export interface AllocationBase {
  readonly cidr: string;
  readonly prefix: number;
  readonly subnetMask: string;
  readonly wildcardMask: string;
  readonly networkAddress: string;
  readonly broadcastAddress: string;
  readonly firstHost: string;
  readonly lastHost: string;
  readonly totalHosts: number;
  readonly usableHosts: number;
}

export interface VLSMRequest {
  readonly name?: string;
  readonly hosts: number;
}

export interface VLSMAllocation extends AllocationBase {
  readonly name?: string;
  readonly requestedHosts: number;
}

export interface FLSMOptions {
  readonly subnetCount: number;
  readonly hostsPerSubnet?: number;
  readonly names?: readonly string[];
}

export interface FLSMAllocation extends AllocationBase {
  readonly name?: string;
  readonly index: number;
}

export interface CIDROverlap {
  readonly leftIndex: number;
  readonly rightIndex: number;
  readonly left: string;
  readonly right: string;
}

const IPV4_BITS = 32;
const OCTET_BITS = 8;
const OCTET_COUNT = 4;
const MAX_OCTET = 255;
const IPV4_SIZE = 2 ** IPV4_BITS;
const MAX_IPV4 = IPV4_SIZE - 1;

function assertInteger(value: number, label: string): void {
  if (!Number.isInteger(value)) {
    throw new Error(`${label} must be an integer.`);
  }
}

function assertIPv4Integer(value: number, label = "IPv4 integer"): void {
  assertInteger(value, label);
  if (value < 0 || value > MAX_IPV4) {
    throw new Error(`${label} must be between 0 and ${MAX_IPV4}.`);
  }
}

function assertPrefix(prefix: number): void {
  assertInteger(prefix, "CIDR prefix");
  if (prefix < 0 || prefix > IPV4_BITS) {
    throw new Error("CIDR prefix must be between 0 and 32.");
  }
}

function toUint32(value: number): IPv4Integer {
  return value >>> 0;
}

function parsePrefixOrMask(prefixOrMask: number | string): number {
  if (typeof prefixOrMask === "number") {
    assertPrefix(prefixOrMask);
    return prefixOrMask;
  }

  return subnetMaskToPrefix(prefixOrMask);
}

function normalizeRequest(request: number | VLSMRequest): Required<VLSMRequest> {
  if (typeof request === "number") {
    assertInteger(request, "Host requirement");
    return { name: "", hosts: request };
  }

  assertInteger(request.hosts, "Host requirement");
  return { name: request.name ?? "", hosts: request.hosts };
}

function rangeToAllocationBase(network: IPv4Integer, prefix: number): AllocationBase {
  const info = cidrInfo(`${intToIPv4(network)}/${prefix}`);
  return {
    cidr: info.cidr,
    prefix: info.prefix,
    subnetMask: info.subnetMask,
    wildcardMask: info.wildcardMask,
    networkAddress: info.networkAddress,
    broadcastAddress: info.broadcastAddress,
    firstHost: info.firstHost,
    lastHost: info.lastHost,
    totalHosts: info.totalHosts,
    usableHosts: info.usableHosts,
  };
}

function compareRanges(a: CIDRRange, b: CIDRRange): number {
  return a.start - b.start || a.end - b.end;
}

function blockSizeFromPrefix(prefix: number): number {
  assertPrefix(prefix);
  return 2 ** (IPV4_BITS - prefix);
}

function prefixFromBlockSize(blockSize: number): number {
  return IPV4_BITS - Math.log2(blockSize);
}

function largestAlignedBlock(start: number): number {
  if (start === 0) {
    return IPV4_SIZE;
  }

  let blockSize = 1;
  while (blockSize < IPV4_SIZE && start % (blockSize * 2) === 0) {
    blockSize *= 2;
  }
  return blockSize;
}

/**
 * Parses a strict dotted-decimal IPv4 address into an unsigned 32-bit integer.
 * Leading zero octets are rejected to avoid ambiguous octal-looking input.
 */
export function parseIPv4(ip: string): IPv4Integer {
  if (typeof ip !== "string") {
    throw new Error("IPv4 address must be a string.");
  }

  const parts = ip.split(".");
  if (parts.length !== OCTET_COUNT) {
    throw new Error(`Invalid IPv4 address "${ip}". Expected four decimal octets.`);
  }

  let result = 0;
  for (const part of parts) {
    if (!/^(0|[1-9]\d*)$/.test(part)) {
      throw new Error(`Invalid IPv4 octet "${part}" in "${ip}".`);
    }

    const octet = Number(part);
    if (octet > MAX_OCTET) {
      throw new Error(`IPv4 octet "${part}" in "${ip}" must be between 0 and 255.`);
    }

    result = result * 256 + octet;
  }

  return result;
}

export function isValidIPv4(ip: string): boolean {
  try {
    parseIPv4(ip);
    return true;
  } catch {
    return false;
  }
}

export function intToIPv4(value: IPv4Integer): string {
  assertIPv4Integer(value);
  return [
    Math.floor(value / 256 ** 3) % 256,
    Math.floor(value / 256 ** 2) % 256,
    Math.floor(value / 256) % 256,
    value % 256,
  ].join(".");
}

export function prefixToSubnetMask(prefix: number): string {
  return intToIPv4(prefixToSubnetMaskInt(prefix));
}

export function prefixToSubnetMaskInt(prefix: number): IPv4Integer {
  assertPrefix(prefix);
  return prefix === 0 ? 0 : toUint32(0xffffffff << (IPV4_BITS - prefix));
}

export function subnetMaskToPrefix(mask: string): number {
  const maskInt = parseIPv4(mask);
  const binary = maskInt.toString(2).padStart(IPV4_BITS, "0");
  const firstZero = binary.indexOf("0");

  if (firstZero === -1) {
    return IPV4_BITS;
  }

  if (binary.slice(firstZero).includes("1")) {
    throw new Error(`Invalid subnet mask "${mask}". Mask bits must be contiguous.`);
  }

  return firstZero;
}

export function wildcardMask(prefixOrMask: number | string): string {
  const prefix = parsePrefixOrMask(prefixOrMask);
  return intToIPv4(toUint32(~prefixToSubnetMaskInt(prefix)));
}

export function wildcardMaskToSubnetMask(wildcard: string): string {
  const mask = intToIPv4(toUint32(~parseIPv4(wildcard)));
  subnetMaskToPrefix(mask);
  return mask;
}

export function subnetMaskToWildcardMask(mask: string): string {
  return wildcardMask(subnetMaskToPrefix(mask));
}

export function parseCIDR(cidr: string): ParsedCIDR {
  if (typeof cidr !== "string") {
    throw new Error("CIDR block must be a string.");
  }

  const [ip, prefixText, ...extra] = cidr.split("/");
  if (ip === undefined || prefixText === undefined || extra.length > 0 || prefixText === "") {
    throw new Error(`Invalid CIDR block "${cidr}". Expected address/prefix.`);
  }

  parseIPv4(ip);
  if (!/^(0|[1-9]\d*)$/.test(prefixText)) {
    throw new Error(`Invalid CIDR prefix "${prefixText}" in "${cidr}".`);
  }

  const prefix = Number(prefixText);
  assertPrefix(prefix);
  return { cidr: `${ip}/${prefix}`, ip, prefix };
}

export function normalizeCIDR(cidr: string): string {
  const { ip, prefix } = parseCIDR(cidr);
  return `${networkAddress(ip, prefix)}/${prefix}`;
}

export function networkAddress(ip: string, prefixOrMask: number | string): string {
  return intToIPv4(networkAddressInt(parseIPv4(ip), parsePrefixOrMask(prefixOrMask)));
}

export function networkAddressInt(ip: IPv4Integer, prefix: number): IPv4Integer {
  assertIPv4Integer(ip);
  const mask = prefixToSubnetMaskInt(prefix);
  return toUint32(ip & mask);
}

export function broadcastAddress(ip: string, prefixOrMask: number | string): string {
  return intToIPv4(broadcastAddressInt(parseIPv4(ip), parsePrefixOrMask(prefixOrMask)));
}

export function broadcastAddressInt(ip: IPv4Integer, prefix: number): IPv4Integer {
  const network = networkAddressInt(ip, prefix);
  const wildcard = toUint32(~prefixToSubnetMaskInt(prefix));
  return toUint32(network | wildcard);
}

export function firstHost(cidr: string): string {
  const range = cidrRange(cidr);
  return intToIPv4(firstHostInt(range.start, range.prefix));
}

export function firstHostInt(network: IPv4Integer, prefix: number): IPv4Integer {
  assertIPv4Integer(network, "Network address");
  assertPrefix(prefix);
  return prefix >= 31 ? network : network + 1;
}

export function lastHost(cidr: string): string {
  const range = cidrRange(cidr);
  return intToIPv4(lastHostInt(range.end, range.prefix));
}

export function lastHostInt(broadcast: IPv4Integer, prefix: number): IPv4Integer {
  assertIPv4Integer(broadcast, "Broadcast address");
  assertPrefix(prefix);
  return prefix >= 31 ? broadcast : broadcast - 1;
}

export function totalHosts(prefixOrCidr: number | string): number {
  const prefix = typeof prefixOrCidr === "number" ? prefixOrCidr : parseCIDR(prefixOrCidr).prefix;
  assertPrefix(prefix);
  return blockSizeFromPrefix(prefix);
}

export function usableHosts(prefixOrCidr: number | string): number {
  const prefix = typeof prefixOrCidr === "number" ? prefixOrCidr : parseCIDR(prefixOrCidr).prefix;
  assertPrefix(prefix);

  if (prefix === 32) {
    return 1;
  }

  if (prefix === 31) {
    return 2;
  }

  return blockSizeFromPrefix(prefix) - 2;
}

export function ipToBinary(ip: string): IPv4Binary {
  const octets = ip.split(".");
  if (octets.length !== OCTET_COUNT) {
    parseIPv4(ip);
  }

  const binaryOctets = intToIPv4(parseIPv4(ip))
    .split(".")
    .map((octet) => Number(octet).toString(2).padStart(OCTET_BITS, "0")) as [string, string, string, string];

  return {
    dotted: binaryOctets.join("."),
    compact: binaryOctets.join(""),
    octets: binaryOctets,
  };
}

export function binaryToIPv4(binary: string): string {
  const compact = binary.replace(/\./g, "");
  if (!/^[01]{32}$/.test(compact)) {
    throw new Error("Binary IPv4 input must contain exactly 32 bits, optionally separated by dots.");
  }

  const octets = [];
  for (let index = 0; index < IPV4_BITS; index += OCTET_BITS) {
    octets.push(Number.parseInt(compact.slice(index, index + OCTET_BITS), 2));
  }

  return octets.join(".");
}

export function cidrRange(cidr: string): CIDRRange {
  const parsed = parseCIDR(cidr);
  const ipInt = parseIPv4(parsed.ip);
  const start = networkAddressInt(ipInt, parsed.prefix);
  const end = broadcastAddressInt(ipInt, parsed.prefix);
  const normalized = `${intToIPv4(start)}/${parsed.prefix}`;

  return {
    cidr: normalized,
    prefix: parsed.prefix,
    networkAddress: intToIPv4(start),
    broadcastAddress: intToIPv4(end),
    firstHost: intToIPv4(firstHostInt(start, parsed.prefix)),
    lastHost: intToIPv4(lastHostInt(end, parsed.prefix)),
    totalHosts: blockSizeFromPrefix(parsed.prefix),
    usableHosts: usableHosts(parsed.prefix),
    start,
    end,
  };
}

export function cidrInfo(cidr: string): CIDRInfo {
  const parsed = parseCIDR(cidr);
  const range = cidrRange(cidr);
  const subnetMask = prefixToSubnetMask(parsed.prefix);
  const wildcard = wildcardMask(parsed.prefix);

  return {
    cidr: range.cidr,
    ip: parsed.ip,
    prefix: parsed.prefix,
    subnetMask,
    wildcardMask: wildcard,
    networkAddress: range.networkAddress,
    broadcastAddress: range.broadcastAddress,
    firstHost: range.firstHost,
    lastHost: range.lastHost,
    totalHosts: range.totalHosts,
    usableHosts: range.usableHosts,
    binary: {
      ip: ipToBinary(parsed.ip),
      subnetMask: ipToBinary(subnetMask),
      wildcardMask: ipToBinary(wildcard),
      networkAddress: ipToBinary(range.networkAddress),
      broadcastAddress: ipToBinary(range.broadcastAddress),
      firstHost: ipToBinary(range.firstHost),
      lastHost: ipToBinary(range.lastHost),
    },
  };
}

export function rangeToCIDRs(start: string | IPv4Integer, end: string | IPv4Integer): string[] {
  let current = typeof start === "string" ? parseIPv4(start) : start;
  const final = typeof end === "string" ? parseIPv4(end) : end;

  assertIPv4Integer(current, "Range start");
  assertIPv4Integer(final, "Range end");
  if (current > final) {
    throw new Error("Range start must be less than or equal to range end.");
  }

  const cidrs: string[] = [];
  while (current <= final) {
    let blockSize = largestAlignedBlock(current);
    const remaining = final - current + 1;
    while (blockSize > remaining) {
      blockSize /= 2;
    }

    const prefix = prefixFromBlockSize(blockSize);
    cidrs.push(`${intToIPv4(current)}/${prefix}`);
    current += blockSize;
  }

  return cidrs;
}

export function routeSummarization(cidrs: readonly string[]): string[] {
  if (cidrs.length === 0) {
    return [];
  }

  const sorted = cidrs.map(cidrRange).sort(compareRanges);
  const mergedRanges: Array<{ start: number; end: number }> = [];

  for (const range of sorted) {
    const previous = mergedRanges.at(-1);
    if (previous !== undefined && range.start <= previous.end + 1) {
      previous.end = Math.max(previous.end, range.end);
    } else {
      mergedRanges.push({ start: range.start, end: range.end });
    }
  }

  return mergedRanges.flatMap((range) => rangeToCIDRs(range.start, range.end));
}

export const summarizeRoutes = routeSummarization;

export function requiredPrefixForHosts(hosts: number): number {
  assertInteger(hosts, "Host requirement");
  if (hosts < 1) {
    throw new Error("Host requirement must be at least 1.");
  }

  if (hosts === 1) {
    return 32;
  }

  if (hosts === 2) {
    return 31;
  }

  let hostBits = 2;
  while (2 ** hostBits - 2 < hosts) {
    hostBits += 1;
  }

  return IPV4_BITS - hostBits;
}

export function vlsmAllocate(baseCidr: string, requests: readonly (number | VLSMRequest)[]): VLSMAllocation[] {
  const base = cidrRange(baseCidr);
  if (requests.length === 0) {
    return [];
  }

  const normalizedRequests = requests.map((request, originalIndex) => ({
    ...normalizeRequest(request),
    originalIndex,
  }));

  for (const request of normalizedRequests) {
    if (request.hosts < 1) {
      throw new Error("VLSM host requirements must be at least 1.");
    }
  }

  const sortedRequests = [...normalizedRequests].sort((a, b) => b.hosts - a.hosts || a.originalIndex - b.originalIndex);
  let cursor = base.start;
  const allocations: Array<VLSMAllocation & { originalIndex: number }> = [];

  for (const request of sortedRequests) {
    const prefix = requiredPrefixForHosts(request.hosts);
    const blockSize = blockSizeFromPrefix(prefix);
    const offset = cursor % blockSize;
    const network = offset === 0 ? cursor : cursor + (blockSize - offset);
    const broadcast = network + blockSize - 1;

    if (broadcast > base.end) {
      throw new Error(`VLSM request "${request.name || request.originalIndex}" does not fit inside ${base.cidr}.`);
    }

    const allocation = {
      ...rangeToAllocationBase(network, prefix),
      requestedHosts: request.hosts,
      originalIndex: request.originalIndex,
      ...(request.name ? { name: request.name } : {}),
    };

    allocations.push(allocation);
    cursor = broadcast + 1;
  }

  return allocations
    .sort((a, b) => a.originalIndex - b.originalIndex)
    .map(({ originalIndex: _originalIndex, ...allocation }) => allocation);
}

export const allocateVLSM = vlsmAllocate;

export function flsmAllocate(baseCidr: string, options: number | FLSMOptions): FLSMAllocation[] {
  const base = cidrRange(baseCidr);
  const normalizedOptions = typeof options === "number" ? { subnetCount: options } : options;
  const { subnetCount, hostsPerSubnet, names } = normalizedOptions;

  assertInteger(subnetCount, "FLSM subnet count");
  if (subnetCount < 1) {
    throw new Error("FLSM subnet count must be at least 1.");
  }

  const prefixByCount = base.prefix + Math.ceil(Math.log2(subnetCount));
  const prefixByHosts = hostsPerSubnet === undefined ? prefixByCount : requiredPrefixForHosts(hostsPerSubnet);
  const prefix = Math.max(prefixByCount, prefixByHosts);

  assertPrefix(prefix);
  if (prefix < base.prefix) {
    throw new Error("FLSM subnet prefix cannot be shorter than the base prefix.");
  }

  const blockSize = blockSizeFromPrefix(prefix);
  const capacity = Math.floor(base.totalHosts / blockSize);
  if (subnetCount > capacity) {
    throw new Error(`${subnetCount} fixed-size subnets /${prefix} do not fit inside ${base.cidr}.`);
  }

  if (hostsPerSubnet !== undefined && usableHosts(prefix) < hostsPerSubnet) {
    throw new Error(`/${prefix} subnets do not provide ${hostsPerSubnet} usable hosts.`);
  }

  const allocations: FLSMAllocation[] = [];
  for (let index = 0; index < subnetCount; index += 1) {
    const network = base.start + index * blockSize;
    allocations.push({
      ...rangeToAllocationBase(network, prefix),
      index,
      ...(names?.[index] ? { name: names[index] } : {}),
    });
  }

  return allocations;
}

export const allocateFLSM = flsmAllocate;

export function cidrOverlaps(left: string, right: string): boolean {
  const leftRange = cidrRange(left);
  const rightRange = cidrRange(right);
  return leftRange.start <= rightRange.end && rightRange.start <= leftRange.end;
}

export function findOverlaps(cidrs: readonly string[]): CIDROverlap[] {
  const ranges = cidrs.map((cidr, index) => ({ index, input: cidr, range: cidrRange(cidr) })).sort((a, b) => compareRanges(a.range, b.range));
  const overlaps: CIDROverlap[] = [];

  for (let left = 0; left < ranges.length; left += 1) {
    const leftEntry = ranges[left];
    if (leftEntry === undefined) {
      continue;
    }

    for (let right = left + 1; right < ranges.length; right += 1) {
      const rightEntry = ranges[right];
      if (rightEntry === undefined || rightEntry.range.start > leftEntry.range.end) {
        break;
      }

      overlaps.push({
        leftIndex: leftEntry.index,
        rightIndex: rightEntry.index,
        left: leftEntry.input,
        right: rightEntry.input,
      });
    }
  }

  return overlaps.sort((a, b) => a.leftIndex - b.leftIndex || a.rightIndex - b.rightIndex);
}

export function hasOverlaps(cidrs: readonly string[]): boolean {
  return findOverlaps(cidrs).length > 0;
}

export function assertNoOverlaps(cidrs: readonly string[]): void {
  const overlaps = findOverlaps(cidrs);
  if (overlaps.length > 0) {
    const first = overlaps[0];
    throw new Error(`CIDR blocks overlap: ${first?.left} and ${first?.right}.`);
  }
}
