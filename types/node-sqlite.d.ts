declare module 'node:sqlite' {
  export interface SQLInputValueMap {
    [key: string]: null | number | bigint | string | Uint8Array;
  }

  export type SQLOutputValue = null | number | bigint | string | Uint8Array;

  export interface StatementSync {
    run(...params: Array<null | number | bigint | string | Uint8Array>): {
      changes: number | bigint;
      lastInsertRowid: number | bigint;
    };
    get(...params: Array<null | number | bigint | string | Uint8Array>): Record<string, SQLOutputValue> | undefined;
    all(...params: Array<null | number | bigint | string | Uint8Array>): Array<Record<string, SQLOutputValue>>;
  }

  export interface DatabaseSyncOptions {
    open?: boolean;
    readOnly?: boolean;
    enableForeignKeyConstraints?: boolean;
  }

  export class DatabaseSync {
    constructor(path: string, options?: DatabaseSyncOptions);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}
