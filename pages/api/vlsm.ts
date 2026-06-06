import { allocateVlsmSubnets } from "../../src/server/controllers";
import { createPostHandler } from "../../src/server/http";
import { vlsmRequestSchema } from "../../src/server/schemas";

export default createPostHandler(vlsmRequestSchema, allocateVlsmSubnets);
