declare module "pg" {
  export interface PoolConfig {
    connectionString?: string;
  }

  export interface PoolClient {
    query(text: string, values?: unknown[]): Promise<unknown>;
    release(): void;
  }

  export class Pool {
    constructor(config?: PoolConfig);
    connect(): Promise<PoolClient>;
    end(): Promise<void>;
  }
}
