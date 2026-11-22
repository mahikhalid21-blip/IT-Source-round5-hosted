import { AsyncLocalStorage } from "node:async_hooks";
// Request-scoped transaction. Never put request identity on the shared pool.
export const requestDatabase = new AsyncLocalStorage<any>();
