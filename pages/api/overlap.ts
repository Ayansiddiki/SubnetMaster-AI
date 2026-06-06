import { detectOverlaps } from "../../src/server/controllers";
import { createPostHandler } from "../../src/server/http";
import { overlapRequestSchema } from "../../src/server/schemas";

export default createPostHandler(overlapRequestSchema, detectOverlaps);
