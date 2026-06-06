import { summarizeSubnets } from "../../src/server/controllers";
import { createPostHandler } from "../../src/server/http";
import { summarizeRequestSchema } from "../../src/server/schemas";

export default createPostHandler(summarizeRequestSchema, summarizeSubnets);
