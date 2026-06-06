import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";

export interface ValidationIssue {
  readonly path: string;
  readonly message: string;
}

export interface ApiSuccess<TData> {
  readonly ok: true;
  readonly data: TData;
}

export interface ApiFailure {
  readonly ok: false;
  readonly error: {
    readonly code: "METHOD_NOT_ALLOWED" | "VALIDATION_ERROR" | "CALCULATION_ERROR" | "INTERNAL_ERROR";
    readonly message: string;
    readonly issues?: readonly ValidationIssue[];
  };
}

export type ApiResponse<TData> = ApiSuccess<TData> | ApiFailure;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected error.";
}

function validationIssues(error: z.ZodError): ValidationIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.length === 0 ? "$" : issue.path.join("."),
    message: issue.message,
  }));
}

function sendError(
  response: NextApiResponse<ApiFailure>,
  status: number,
  code: ApiFailure["error"]["code"],
  message: string,
  issues?: readonly ValidationIssue[],
): void {
  const error = issues === undefined ? { code, message } : { code, message, issues };
  response.status(status).json({ ok: false, error });
}

export function createPostHandler<TSchema extends z.ZodType, TResult>(
  schema: TSchema,
  action: (input: z.output<TSchema>) => TResult,
) {
  return function handler(request: NextApiRequest, response: NextApiResponse<ApiResponse<TResult>>): void {
    if (request.method !== "POST") {
      response.setHeader("Allow", "POST");
      sendError(response, 405, "METHOD_NOT_ALLOWED", "Only POST requests are supported.");
      return;
    }

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      sendError(response, 400, "VALIDATION_ERROR", "Request body failed validation.", validationIssues(parsed.error));
      return;
    }

    try {
      response.status(200).json({ ok: true, data: action(parsed.data) });
    } catch (error) {
      sendError(response, 400, "CALCULATION_ERROR", errorMessage(error));
    }
  };
}
