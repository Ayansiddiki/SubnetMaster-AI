import {
  allocateFLSM,
  allocateVLSM,
  cidrInfo,
  cidrOverlaps,
  findOverlaps,
  normalizeCIDR,
  routeSummarization,
  subnetMaskToPrefix,
} from "../index";

import type {
  CalculateRequestBody,
  FLSMRequestBody,
  OverlapRequestBody,
  SummarizeRequestBody,
  VLSMRequestBody,
} from "./schemas";

export function calculateSubnet(input: CalculateRequestBody) {
  if ("cidr" in input) {
    return cidrInfo(input.cidr);
  }

  if ("subnetMask" in input) {
    return cidrInfo(`${input.ip}/${subnetMaskToPrefix(input.subnetMask)}`);
  }

  return cidrInfo(`${input.ip}/${input.prefix}`);
}

export function allocateVlsmSubnets(input: VLSMRequestBody) {
  const requests = input.requests.map((request) => {
    if (typeof request === "number") {
      return request;
    }

    return request.name === undefined ? { hosts: request.hosts } : { name: request.name, hosts: request.hosts };
  });

  return {
    baseCidr: normalizeCIDR(input.baseCidr),
    allocations: allocateVLSM(input.baseCidr, requests),
  };
}

export function allocateFlsmSubnets(input: FLSMRequestBody) {
  return {
    baseCidr: normalizeCIDR(input.baseCidr),
    allocations: allocateFLSM(input.baseCidr, {
      subnetCount: input.subnetCount,
      ...(input.hostsPerSubnet === undefined ? {} : { hostsPerSubnet: input.hostsPerSubnet }),
      ...(input.names === undefined ? {} : { names: input.names }),
    }),
  };
}

export function detectOverlaps(input: OverlapRequestBody) {
  if ("cidrs" in input) {
    const overlaps = findOverlaps(input.cidrs);
    return {
      hasOverlaps: overlaps.length > 0,
      overlaps,
    };
  }

  return {
    hasOverlaps: cidrOverlaps(input.left, input.right),
    left: normalizeCIDR(input.left),
    right: normalizeCIDR(input.right),
  };
}

export function summarizeSubnets(input: SummarizeRequestBody) {
  return {
    summary: routeSummarization(input.cidrs),
  };
}
