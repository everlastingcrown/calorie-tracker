import type { PushOptions, SyncTransport } from './SyncTransport';

export interface BackupFile {
  readonly uri: string;
  text(): Promise<string>;
  write(payload: string): void;
}

/** Manual JSON import/export adapter for the shared backup transport contract. */
export class FileTransport implements SyncTransport<string> {
  constructor(private readonly file: BackupFile) {}

  async locate(_signal?: AbortSignal): Promise<string> {
    return this.file.uri;
  }

  async pull(_reference: string, _signal?: AbortSignal): Promise<string> {
    return this.file.text();
  }

  async push(payload: string, _options: PushOptions<string>): Promise<void> {
    this.file.write(payload);
  }
}
