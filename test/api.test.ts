import type { NextApiRequest, NextApiResponse } from "next";
import { describe, expect, test } from "vitest";

import { calculateSubnet, detectOverlaps, summarizeSubnets } from "../src/server/controllers";
import { createPostHandler } from "../src/server/http";
import {
  calculateRequestSchema,
  flsmRequestSchema,
  overlapRequestSchema,
  summarizeRequestSchema,
  vlsmRequestSchema,
} from "../src/server/schemas";

interface MockResponse<T> {
  readonly response: NextApiResponse<T>;
  readonly state: {
    statusCode: number;
    headers: Record<string, unknown>;
    body: T | undefined;
  };
}

function createMockResponse<T>(): MockResponse<T> {
  const state: MockResponse<T>["state"] = {
    statusCode: 200,
    headers: {},
    body: undefined,
  };

  const response = {
    setHeader(name: string, value: unknown) {
      state.headers[name] = value;
      return response;
    },
    status(statusCode: number) {
      state.statusCode = statusCode;
      return response;
    },
    json(body: T) {
      state.body = body;
      return response;
    },
  } as unknown as NextApiResponse<T>;

  return { response, state };
}

describe("API schemas", () => {
  test("accepts calculate body using CIDR", () => {
    expect(calculateRequestSchema.safeParse({ cidr: "192.168.1.42/24" }).success).toBe(true);
  });

  test("accepts calculate body using subnet mask", () => {
    expect(calculateRequestSchema.safeParse({ ip: "192.168.1.42", subnetMask: "255.255.255.0" }).success).toBe(true);
  });

  test("rejects invalid calculate body", () => {
    expect(calculateRequestSchema.safeParse({ ip: "192.168.1.42", prefix: 33 }).success).toBe(false);
  });

  test("accepts VLSM body", () => {
    expect(vlsmRequestSchema.safeParse({ baseCidr: "10.0.0.0/24", requests: [{ name: "Users", hosts: 50 }, 10] }).success).toBe(true);
  });

  test("accepts FLSM body", () => {
    expect(flsmRequestSchema.safeParse({ baseCidr: "10.0.0.0/24", subnetCount: 4, hostsPerSubnet: 50 }).success).toBe(true);
  });

  test("accepts summarize body", () => {
    expect(summarizeRequestSchema.safeParse({ cidrs: ["10.0.0.0/25", "10.0.0.128/25"] }).success).toBe(true);
  });

  test("accepts overlap body", () => {
    expect(overlapRequestSchema.safeParse({ left: "10.0.0.0/24", right: "10.0.0.128/25" }).success).toBe(true);
  });
});

describe("API controllers", () => {
  test("calculates subnet data from validated input", () => {
    expect(calculateSubnet({ cidr: "192.168.1.42/24" })).toEqual(
      expect.objectContaining({
        networkAddress: "192.168.1.0",
        broadcastAddress: "192.168.1.255",
        usableHosts: 254,
      }),
    );
  });

  test("summarizes routes", () => {
    expect(summarizeSubnets({ cidrs: ["192.168.1.0/25", "192.168.1.128/25"] })).toEqual({
      summary: ["192.168.1.0/24"],
    });
  });

  test("detects pair overlaps", () => {
    expect(detectOverlaps({ left: "10.0.0.0/24", right: "10.0.0.128/25" })).toEqual({
      hasOverlaps: true,
      left: "10.0.0.0/24",
      right: "10.0.0.128/25",
    });
  });
});

describe("API HTTP handler", () => {
  test("returns JSON success payloads", () => {
    const handler = createPostHandler(calculateRequestSchema, calculateSubnet);
    const { response, state } = createMockResponse();

    handler({ method: "POST", body: { cidr: "192.168.1.42/24" } } as NextApiRequest, response);

    expect(state.statusCode).toBe(200);
    expect(state.body).toEqual({
      ok: true,
      data: expect.objectContaining({ cidr: "192.168.1.0/24" }),
    });
  });

  test("returns validation errors as JSON", () => {
    const handler = createPostHandler(calculateRequestSchema, calculateSubnet);
    const { response, state } = createMockResponse();

    handler({ method: "POST", body: { cidr: "192.168.1.1/99" } } as NextApiRequest, response);

    expect(state.statusCode).toBe(400);
    expect(state.body).toEqual({
      ok: false,
      error: expect.objectContaining({
        code: "VALIDATION_ERROR",
        issues: expect.any(Array),
      }),
    });
  });

  test("rejects unsupported methods", () => {
    const handler = createPostHandler(calculateRequestSchema, calculateSubnet);
    const { response, state } = createMockResponse();

    handler({ method: "GET", body: undefined } as NextApiRequest, response);

    expect(state.statusCode).toBe(405);
    expect(state.headers.Allow).toBe("POST");
    expect(state.body).toEqual({
      ok: false,
      error: {
        code: "METHOD_NOT_ALLOWED",
        message: "Only POST requests are supported.",
      },
    });
  });
});
