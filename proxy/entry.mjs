import { DurableObject } from "cloudflare:workers";
import { initialize, reserve } from "./quota.mjs";

export { default } from "./worker.mjs";

// RPC is available only on the Worker binding. There is no public budget route.
export class OwedQuota extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    initialize(ctx.storage);
  }

  reserve(visitor) {
    return reserve(this.ctx.storage, visitor, Date.now());
  }
}
