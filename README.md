# Subnetting

Pure TypeScript IPv4 subnetting library with CIDR calculations, subnet mask conversion, address ranges, binary conversion, route summarization, VLSM/FLSM allocation, and overlap detection.

The project also includes a no-frontend Next.js API backend with Zod validation for JSON REST endpoints.

## Install

```bash
npm install
npm run build
npm test
```

Start the API server:

```bash
npm run dev
```

The API is exposed through Next.js API Routes and root-path rewrites:

- `POST /calculate`
- `POST /vlsm`
- `POST /flsm`
- `POST /overlap`
- `POST /summarize`

See [docs/API.md](docs/API.md) for request and response examples.

## Quick Start

```ts
import {
  cidrInfo,
  routeSummarization,
  allocateVLSM,
  allocateFLSM,
  findOverlaps,
} from "subnetting";

const info = cidrInfo("192.168.1.42/24");

console.log(info.networkAddress);   // 192.168.1.0
console.log(info.broadcastAddress); // 192.168.1.255
console.log(info.firstHost);        // 192.168.1.1
console.log(info.lastHost);         // 192.168.1.254
console.log(info.subnetMask);       // 255.255.255.0
console.log(info.wildcardMask);     // 0.0.0.255
console.log(info.usableHosts);      // 254
```

## API

### IPv4 Conversion

- `parseIPv4(ip: string): number`
- `intToIPv4(value: number): string`
- `isValidIPv4(ip: string): boolean`
- `ipToBinary(ip: string): { dotted, compact, octets }`
- `binaryToIPv4(binary: string): string`

IPv4 parsing is strict dotted decimal. Leading zero octets are rejected to avoid octal-style ambiguity.

### CIDR and Masks

- `parseCIDR(cidr: string)`
- `normalizeCIDR(cidr: string): string`
- `cidrInfo(cidr: string)`
- `cidrRange(cidr: string)`
- `prefixToSubnetMask(prefix: number): string`
- `subnetMaskToPrefix(mask: string): number`
- `wildcardMask(prefixOrMask: number | string): string`
- `subnetMaskToWildcardMask(mask: string): string`
- `wildcardMaskToSubnetMask(wildcard: string): string`

`cidrInfo()` returns the normalized CIDR, subnet mask, wildcard mask, network address, broadcast address, first host, last host, total hosts, usable hosts, and binary forms.

### Address Calculations

- `networkAddress(ip: string, prefixOrMask: number | string): string`
- `broadcastAddress(ip: string, prefixOrMask: number | string): string`
- `firstHost(cidr: string): string`
- `lastHost(cidr: string): string`
- `totalHosts(prefixOrCidr: number | string): number`
- `usableHosts(prefixOrCidr: number | string): number`

The host calculations use modern IPv4 semantics:

- `/31` has two usable addresses for point-to-point links, per RFC 3021.
- `/32` has one usable address for a host route.
- Other prefixes reserve network and directed broadcast addresses.

### Route Summarization

```ts
routeSummarization(["192.168.1.0/25", "192.168.1.128/25"]);
// ["192.168.1.0/24"]
```

`routeSummarization()` normalizes input networks, merges overlapping or adjacent ranges, and returns the smallest exact CIDR cover. Alias: `summarizeRoutes`.

### VLSM Allocation

```ts
allocateVLSM("192.168.10.0/24", [
  { name: "Users", hosts: 50 },
  { name: "Servers", hosts: 10 },
  { name: "PointToPoint", hosts: 2 },
]);
```

VLSM requests are allocated largest-first internally, then returned in caller order. Each allocation includes CIDR, masks, range addresses, and host counts.

Aliases:

- `vlsmAllocate`
- `allocateVLSM`

### FLSM Allocation

```ts
allocateFLSM("10.0.0.0/24", 4);
// 10.0.0.0/26, 10.0.0.64/26, 10.0.0.128/26, 10.0.0.192/26

allocateFLSM("10.0.0.0/24", {
  subnetCount: 2,
  hostsPerSubnet: 50,
  names: ["A", "B"],
});
```

Aliases:

- `flsmAllocate`
- `allocateFLSM`

### Overlap Detection

```ts
cidrOverlaps("10.0.0.0/24", "10.0.0.128/25"); // true

findOverlaps([
  "10.0.0.0/24",
  "10.0.0.128/25",
  "192.168.1.0/24",
]);
```

Available helpers:

- `cidrOverlaps(left: string, right: string): boolean`
- `findOverlaps(cidrs: readonly string[])`
- `hasOverlaps(cidrs: readonly string[]): boolean`
- `assertNoOverlaps(cidrs: readonly string[]): void`

## Test Coverage

The test suite contains more than 1000 generated and example-based unit tests covering:

- IPv4 parsing and integer conversion
- All CIDR prefix masks from `/0` through `/32`
- Network, broadcast, first host, and last host calculations
- `/31` and `/32` host semantics
- Binary conversion
- Exact route summarization
- VLSM allocation
- FLSM allocation
- Overlap detection
- REST controller and Zod validation behavior

Run:

```bash
npm test
```
