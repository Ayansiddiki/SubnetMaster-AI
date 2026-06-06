import { describe, expect, test } from "vitest";
import {
  allocateFLSM,
  allocateVLSM,
  binaryToIPv4,
  broadcastAddress,
  cidrInfo,
  cidrOverlaps,
  cidrRange,
  findOverlaps,
  firstHost,
  hasOverlaps,
  intToIPv4,
  ipToBinary,
  isValidIPv4,
  lastHost,
  networkAddress,
  normalizeCIDR,
  parseCIDR,
  parseIPv4,
  prefixToSubnetMask,
  rangeToCIDRs,
  requiredPrefixForHosts,
  routeSummarization,
  subnetMaskToPrefix,
  subnetMaskToWildcardMask,
  totalHosts,
  usableHosts,
  wildcardMask,
  wildcardMaskToSubnetMask,
} from "../src/index";

describe("IPv4 parsing and formatting", () => {
  const examples: Array<[string, number]> = [
    ["0.0.0.0", 0],
    ["0.0.0.1", 1],
    ["10.0.0.1", 167772161],
    ["127.0.0.1", 2130706433],
    ["192.168.1.1", 3232235777],
    ["255.255.255.255", 4294967295],
  ];

  for (const [ip, integer] of examples) {
    test(`parseIPv4 ${ip}`, () => {
      expect(parseIPv4(ip)).toBe(integer);
      expect(intToIPv4(integer)).toBe(ip);
    });
  }

  const invalid = ["", "1.2.3", "1.2.3.4.5", "256.0.0.1", "01.2.3.4", "-1.0.0.0", "a.b.c.d"];
  for (const ip of invalid) {
    test(`rejects invalid IPv4 ${ip || "<empty>"}`, () => {
      expect(isValidIPv4(ip)).toBe(false);
      expect(() => parseIPv4(ip)).toThrow();
    });
  }
});

describe("subnet mask and wildcard conversion", () => {
  for (let prefix = 0; prefix <= 32; prefix += 1) {
    test(`round trips prefix /${prefix}`, () => {
      const mask = prefixToSubnetMask(prefix);
      expect(subnetMaskToPrefix(mask)).toBe(prefix);
      expect(subnetMaskToWildcardMask(mask)).toBe(wildcardMask(prefix));
    });
  }

  test("known masks", () => {
    expect(prefixToSubnetMask(0)).toBe("0.0.0.0");
    expect(prefixToSubnetMask(8)).toBe("255.0.0.0");
    expect(prefixToSubnetMask(16)).toBe("255.255.0.0");
    expect(prefixToSubnetMask(24)).toBe("255.255.255.0");
    expect(prefixToSubnetMask(30)).toBe("255.255.255.252");
    expect(prefixToSubnetMask(32)).toBe("255.255.255.255");
    expect(wildcardMask(24)).toBe("0.0.0.255");
    expect(wildcardMaskToSubnetMask("0.0.0.255")).toBe("255.255.255.0");
  });

  const invalidMasks = ["255.0.255.0", "255.255.255.1", "255.255.0.255"];
  for (const mask of invalidMasks) {
    test(`rejects non-contiguous mask ${mask}`, () => {
      expect(() => subnetMaskToPrefix(mask)).toThrow();
    });
  }

  test("rejects non-contiguous wildcard masks", () => {
    expect(() => wildcardMaskToSubnetMask("0.255.0.255")).toThrow();
  });
});

describe("CIDR calculations", () => {
  test("calculates a common /24", () => {
    const info = cidrInfo("192.168.1.42/24");
    expect(info.cidr).toBe("192.168.1.0/24");
    expect(info.subnetMask).toBe("255.255.255.0");
    expect(info.wildcardMask).toBe("0.0.0.255");
    expect(info.networkAddress).toBe("192.168.1.0");
    expect(info.broadcastAddress).toBe("192.168.1.255");
    expect(info.firstHost).toBe("192.168.1.1");
    expect(info.lastHost).toBe("192.168.1.254");
    expect(info.totalHosts).toBe(256);
    expect(info.usableHosts).toBe(254);
  });

  test("uses RFC 3021 /31 usable host semantics", () => {
    const info = cidrInfo("10.0.0.10/31");
    expect(info.networkAddress).toBe("10.0.0.10");
    expect(info.broadcastAddress).toBe("10.0.0.11");
    expect(info.firstHost).toBe("10.0.0.10");
    expect(info.lastHost).toBe("10.0.0.11");
    expect(info.usableHosts).toBe(2);
  });

  test("supports /32 host routes", () => {
    const info = cidrInfo("203.0.113.9/32");
    expect(info.networkAddress).toBe("203.0.113.9");
    expect(info.broadcastAddress).toBe("203.0.113.9");
    expect(info.firstHost).toBe("203.0.113.9");
    expect(info.lastHost).toBe("203.0.113.9");
    expect(info.usableHosts).toBe(1);
  });

  const matrix: Array<[string, number, string, string]> = [
    ["10.1.2.3", 8, "10.0.0.0", "10.255.255.255"],
    ["172.16.9.99", 20, "172.16.0.0", "172.16.15.255"],
    ["198.51.100.77", 26, "198.51.100.64", "198.51.100.127"],
    ["203.0.113.250", 30, "203.0.113.248", "203.0.113.251"],
  ];

  for (const [ip, prefix, network, broadcast] of matrix) {
    test(`network and broadcast for ${ip}/${prefix}`, () => {
      expect(networkAddress(ip, prefix)).toBe(network);
      expect(broadcastAddress(ip, prefix)).toBe(broadcast);
      expect(normalizeCIDR(`${ip}/${prefix}`)).toBe(`${network}/${prefix}`);
    });
  }
});

describe("binary conversion", () => {
  const examples = ["0.0.0.0", "1.2.3.4", "10.255.0.128", "192.168.1.1", "255.255.255.255"];
  for (const ip of examples) {
    test(`round trips binary ${ip}`, () => {
      const binary = ipToBinary(ip);
      expect(binary.compact).toHaveLength(32);
      expect(binary.dotted).toContain(".");
      expect(binaryToIPv4(binary.compact)).toBe(ip);
      expect(binaryToIPv4(binary.dotted)).toBe(ip);
    });
  }
});

describe("route summarization", () => {
  test("summarizes adjacent /25 routes into a /24", () => {
    expect(routeSummarization(["192.168.1.0/25", "192.168.1.128/25"])).toEqual(["192.168.1.0/24"]);
  });

  test("preserves exact coverage when ranges are not fully aggregatable", () => {
    expect(routeSummarization(["10.0.0.0/25", "10.0.1.0/24"])).toEqual(["10.0.0.0/25", "10.0.1.0/24"]);
  });

  test("merges overlaps and adjacency into a minimal exact cover", () => {
    expect(routeSummarization(["10.0.0.0/24", "10.0.0.128/25", "10.0.1.0/24"])).toEqual(["10.0.0.0/23"]);
  });
});

describe("VLSM allocation", () => {
  test("allocates largest first while returning caller order", () => {
    const allocations = allocateVLSM("192.168.10.0/24", [
      { name: "Users", hosts: 50 },
      { name: "Servers", hosts: 10 },
      { name: "PointToPoint", hosts: 2 },
    ]);

    expect(allocations).toEqual([
      expect.objectContaining({ name: "Users", requestedHosts: 50, cidr: "192.168.10.0/26", usableHosts: 62 }),
      expect.objectContaining({ name: "Servers", requestedHosts: 10, cidr: "192.168.10.64/28", usableHosts: 14 }),
      expect.objectContaining({ name: "PointToPoint", requestedHosts: 2, cidr: "192.168.10.80/31", usableHosts: 2 }),
    ]);
    expect(hasOverlaps(allocations.map((allocation) => allocation.cidr))).toBe(false);
  });

  test("rejects VLSM allocations that do not fit", () => {
    expect(() => allocateVLSM("192.168.0.0/30", [{ hosts: 10 }])).toThrow();
  });
});

describe("FLSM allocation", () => {
  test("splits by subnet count", () => {
    const allocations = allocateFLSM("10.0.0.0/24", 4);
    expect(allocations.map((allocation) => allocation.cidr)).toEqual([
      "10.0.0.0/26",
      "10.0.0.64/26",
      "10.0.0.128/26",
      "10.0.0.192/26",
    ]);
  });

  test("splits by count and host requirement", () => {
    const allocations = allocateFLSM("10.0.0.0/24", { subnetCount: 2, hostsPerSubnet: 50, names: ["A", "B"] });
    expect(allocations).toEqual([
      expect.objectContaining({ name: "A", cidr: "10.0.0.0/26", usableHosts: 62 }),
      expect.objectContaining({ name: "B", cidr: "10.0.0.64/26", usableHosts: 62 }),
    ]);
  });

  test("rejects fixed allocations that do not fit", () => {
    expect(() => allocateFLSM("10.0.0.0/30", { subnetCount: 4, hostsPerSubnet: 2 })).toThrow();
  });
});

describe("overlap detection", () => {
  test("detects pair overlap", () => {
    expect(cidrOverlaps("10.0.0.0/24", "10.0.0.128/25")).toBe(true);
    expect(cidrOverlaps("10.0.0.0/25", "10.0.0.128/25")).toBe(false);
  });

  test("finds all overlapping pairs", () => {
    expect(findOverlaps(["10.0.0.0/24", "10.0.0.128/25", "192.168.1.0/24"])).toEqual([
      { leftIndex: 0, rightIndex: 1, left: "10.0.0.0/24", right: "10.0.0.128/25" },
    ]);
  });
});

describe("generated RFC-style prefix invariants", () => {
  for (let prefix = 0; prefix <= 32; prefix += 1) {
    test(`prefix /${prefix} host counts`, () => {
      expect(totalHosts(prefix)).toBe(2 ** (32 - prefix));
      expect(usableHosts(prefix)).toBe(prefix === 32 ? 1 : prefix === 31 ? 2 : 2 ** (32 - prefix) - 2);
    });

    test(`prefix /${prefix} mask wildcard complements`, () => {
      const mask = prefixToSubnetMask(prefix);
      const wildcard = wildcardMask(prefix);
      expect(parseIPv4(mask) + parseIPv4(wildcard)).toBe(4294967295);
      expect(subnetMaskToPrefix(mask)).toBe(prefix);
    });
  }
});

describe("generated CIDR matrix", () => {
  const bases = [
    "0.0.0.0",
    "1.2.3.4",
    "10.20.30.40",
    "127.99.10.1",
    "172.16.200.123",
    "192.168.55.199",
    "198.51.100.77",
    "203.0.113.250",
    "224.0.0.1",
    "255.255.255.255",
  ];

  for (const ip of bases) {
    for (let prefix = 0; prefix <= 32; prefix += 1) {
      test(`CIDR invariants ${ip}/${prefix}`, () => {
        const info = cidrInfo(`${ip}/${prefix}`);
        const range = cidrRange(`${ip}/${prefix}`);
        expect(info.cidr).toBe(range.cidr);
        expect(parseIPv4(range.networkAddress)).toBeLessThanOrEqual(parseIPv4(ip));
        expect(parseIPv4(range.broadcastAddress)).toBeGreaterThanOrEqual(parseIPv4(ip));
        expect(parseIPv4(range.firstHost)).toBeGreaterThanOrEqual(range.start);
        expect(parseIPv4(range.lastHost)).toBeLessThanOrEqual(range.end);
        expect(range.end - range.start + 1).toBe(range.totalHosts);
        expect(firstHost(`${ip}/${prefix}`)).toBe(range.firstHost);
        expect(lastHost(`${ip}/${prefix}`)).toBe(range.lastHost);
      });
    }
  }
});

describe("generated integer round trips", () => {
  const values = [
    0, 1, 2, 3, 4, 5, 7, 8, 15, 16, 31, 32, 63, 64, 127, 128, 255, 256, 511, 512, 1023, 1024, 4095, 4096, 65535,
    65536, 16777215, 16777216, 2130706433, 2886729728, 3232235777, 3325256704, 3405803776, 3758096385, 4294967295,
  ];

  for (const value of values) {
    test(`integer IPv4 round trip ${value}`, () => {
      expect(parseIPv4(intToIPv4(value))).toBe(value);
    });
  }
});

describe("generated binary round trips", () => {
  for (let first = 0; first <= 255; first += 17) {
    for (let last = 0; last <= 255; last += 17) {
      const ip = `${first}.10.20.${last}`;
      test(`binary generated round trip ${ip}`, () => {
        expect(binaryToIPv4(ipToBinary(ip).dotted)).toBe(ip);
      });
    }
  }
});

describe("generated route range conversion", () => {
  const ranges: Array<[string, string, string[]]> = [
    ["192.168.1.0", "192.168.1.255", ["192.168.1.0/24"]],
    ["192.168.1.0", "192.168.1.127", ["192.168.1.0/25"]],
    ["192.168.1.64", "192.168.1.127", ["192.168.1.64/26"]],
    ["192.168.1.1", "192.168.1.1", ["192.168.1.1/32"]],
    ["192.168.1.1", "192.168.1.2", ["192.168.1.1/32", "192.168.1.2/32"]],
    ["10.0.0.0", "10.0.1.255", ["10.0.0.0/23"]],
  ];

  for (const [start, end, expected] of ranges) {
    test(`rangeToCIDRs ${start}-${end}`, () => {
      expect(rangeToCIDRs(start, end)).toEqual(expected);
    });
  }
});

describe("generated aligned block range conversion", () => {
  const prefixes = [16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];

  for (let thirdOctet = 0; thirdOctet < 16; thirdOctet += 1) {
    for (const prefix of prefixes) {
      const cidr = `10.10.${thirdOctet}.0/${prefix}`;
      test(`rangeToCIDRs exact aligned ${cidr}`, () => {
        const range = cidrRange(cidr);
        expect(rangeToCIDRs(range.start, range.end)).toEqual([range.cidr]);
      });
    }
  }
});

describe("generated overlap matrix", () => {
  for (let thirdOctet = 0; thirdOctet < 128; thirdOctet += 1) {
    test(`detects contained overlap in 172.20.${thirdOctet}.0/24`, () => {
      expect(cidrOverlaps(`172.20.${thirdOctet}.0/24`, `172.20.${thirdOctet}.128/25`)).toBe(true);
    });

    test(`does not report adjacent /25 overlap in 172.21.${thirdOctet}.0/24`, () => {
      expect(cidrOverlaps(`172.21.${thirdOctet}.0/25`, `172.21.${thirdOctet}.128/25`)).toBe(false);
    });
  }
});

describe("generated allocation invariants", () => {
  const hostRequirements = [1, 2, 3, 4, 5, 6, 14, 30, 62, 126, 254, 510, 1022];
  for (const hosts of hostRequirements) {
    test(`requiredPrefixForHosts ${hosts}`, () => {
      const prefix = requiredPrefixForHosts(hosts);
      expect(usableHosts(prefix)).toBeGreaterThanOrEqual(hosts);
      if (prefix < 32) {
        expect(usableHosts(prefix + 1)).toBeLessThan(hosts);
      }
    });
  }

  for (let subnetCount = 1; subnetCount <= 64; subnetCount += 1) {
    test(`FLSM generated split ${subnetCount}`, () => {
      const allocations = allocateFLSM("172.16.0.0/16", subnetCount);
      expect(allocations).toHaveLength(subnetCount);
      expect(hasOverlaps(allocations.map((allocation) => allocation.cidr))).toBe(false);
      for (const allocation of allocations) {
        expect(parseCIDR(allocation.cidr).prefix).toBeGreaterThanOrEqual(16);
      }
    });
  }
});
