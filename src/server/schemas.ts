import { z } from "zod";

import { parseCIDR, parseIPv4, subnetMaskToPrefix } from "../index";

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : "Invalid value.";
}

export const cidrSchema = z.string().trim().min(1).superRefine((value, context) => {
  try {
    parseCIDR(value);
  } catch (error) {
    context.addIssue({ code: "custom", message: messageFrom(error) });
  }
});

export const ipv4Schema = z.string().trim().min(1).superRefine((value, context) => {
  try {
    parseIPv4(value);
  } catch (error) {
    context.addIssue({ code: "custom", message: messageFrom(error) });
  }
});

export const subnetMaskSchema = z.string().trim().min(1).superRefine((value, context) => {
  try {
    subnetMaskToPrefix(value);
  } catch (error) {
    context.addIssue({ code: "custom", message: messageFrom(error) });
  }
});

export const prefixSchema = z.number().int().min(0).max(32);

export const calculateRequestSchema = z.union([
  z.object({ cidr: cidrSchema }).strict(),
  z.object({ ip: ipv4Schema, prefix: prefixSchema }).strict(),
  z.object({ ip: ipv4Schema, subnetMask: subnetMaskSchema }).strict(),
]);

export const hostRequestSchema = z.union([
  z.number().int().min(1),
  z
    .object({
      name: z.string().trim().min(1).optional(),
      hosts: z.number().int().min(1),
    })
    .strict(),
]);

export const vlsmRequestSchema = z
  .object({
    baseCidr: cidrSchema,
    requests: z.array(hostRequestSchema).min(1),
  })
  .strict();

export const flsmRequestSchema = z
  .object({
    baseCidr: cidrSchema,
    subnetCount: z.number().int().min(1),
    hostsPerSubnet: z.number().int().min(1).optional(),
    names: z.array(z.string().trim().min(1)).optional(),
  })
  .strict();

export const summarizeRequestSchema = z
  .object({
    cidrs: z.array(cidrSchema).min(1),
  })
  .strict();

export const overlapRequestSchema = z.union([
  z
    .object({
      cidrs: z.array(cidrSchema).min(1),
    })
    .strict(),
  z
    .object({
      left: cidrSchema,
      right: cidrSchema,
    })
    .strict(),
]);

export type CalculateRequestBody = z.output<typeof calculateRequestSchema>;
export type VLSMRequestBody = z.output<typeof vlsmRequestSchema>;
export type FLSMRequestBody = z.output<typeof flsmRequestSchema>;
export type SummarizeRequestBody = z.output<typeof summarizeRequestSchema>;
export type OverlapRequestBody = z.output<typeof overlapRequestSchema>;
