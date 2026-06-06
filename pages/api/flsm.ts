import { allocateFlsmSubnets } from "../../src/server/controllers";
import { createPostHandler } from "../../src/server/http";
import { flsmRequestSchema } from "../../src/server/schemas";

export default createPostHandler(flsmRequestSchema, allocateFlsmSubnets);
