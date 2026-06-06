import { calculateSubnet } from "../../src/server/controllers";
import { createPostHandler } from "../../src/server/http";
import { calculateRequestSchema } from "../../src/server/schemas";

export default createPostHandler(calculateRequestSchema, calculateSubnet);
