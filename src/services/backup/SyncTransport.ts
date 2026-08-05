export interface PushOptions<TReference> {
  existingReference: TReference | null;
  exportedAt: string;
  signal?: AbortSignal;
}

/** Moves an opaque canonical backup payload without interpreting it. */
export interface SyncTransport<TReference> {
  locate(signal?: AbortSignal): Promise<TReference | null>;
  pull(reference: TReference, signal?: AbortSignal): Promise<string>;
  push(payload: string, options: PushOptions<TReference>): Promise<void>;
}
