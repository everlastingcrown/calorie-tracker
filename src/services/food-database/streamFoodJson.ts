const WHITESPACE = /\s/;

class AsyncCharacterReader {
  private iterator: AsyncIterator<string>;
  private buffer = '';
  private offset = 0;
  private ended = false;

  constructor(chunks: AsyncIterable<string>) {
    this.iterator = chunks[Symbol.asyncIterator]();
  }

  private async ensureBuffered(): Promise<boolean> {
    while (this.offset >= this.buffer.length && !this.ended) {
      const next = await this.iterator.next();
      if (next.done) {
        this.ended = true;
      } else {
        this.buffer = next.value;
        this.offset = 0;
      }
    }
    return this.offset < this.buffer.length;
  }

  async peek(): Promise<string | null> {
    return (await this.ensureBuffered()) ? this.buffer[this.offset] : null;
  }

  async read(): Promise<string | null> {
    const character = await this.peek();
    if (character !== null) this.offset += 1;
    return character;
  }

  async readJsonValue(delimiters: ReadonlySet<string>): Promise<string> {
    await skipWhitespace(this);
    if (!(await this.ensureBuffered())) throw new Error('Branded food database is invalid.');

    const parts: string[] = [];
    let depth = 0;
    let inString = false;
    let escaped = false;

    while (await this.ensureBuffered()) {
      const start = this.offset;
      while (this.offset < this.buffer.length) {
        const character = this.buffer[this.offset];
        if (!inString && depth === 0 && delimiters.has(character)) break;

        this.offset += 1;
        if (inString) {
          if (escaped) escaped = false;
          else if (character === '\\') escaped = true;
          else if (character === '"') inString = false;
        } else if (character === '"') {
          inString = true;
        } else if (character === '{' || character === '[') {
          depth += 1;
        } else if (character === '}' || character === ']') {
          depth -= 1;
        }
      }
      if (this.offset > start) parts.push(this.buffer.slice(start, this.offset));
      if (this.offset < this.buffer.length) break;
    }

    const value = parts.join('').trim();
    if (!value || inString || depth !== 0) {
      throw new Error('Branded food database is invalid.');
    }
    return value;
  }

  /**
   * Parses a bounded run of array values without crossing the async boundary for each value.
   * Only input-buffer refills suspend this method, which keeps large streams cheap on Hermes.
   */
  async readJsonArrayChunk(
    maxChunkSize: number
  ): Promise<{ values: readonly unknown[]; done: boolean }> {
    const values: unknown[] = [];

    while (values.length < maxChunkSize) {
      while (true) {
        while (this.offset < this.buffer.length && WHITESPACE.test(this.buffer[this.offset])) {
          this.offset += 1;
        }
        if (this.offset < this.buffer.length) break;
        if (!(await this.ensureBuffered())) {
          throw new Error('Branded food database is invalid.');
        }
      }

      const parts: string[] = [];
      let depth = 0;
      let inString = false;
      let escaped = false;

      while (true) {
        if (this.offset >= this.buffer.length && !(await this.ensureBuffered())) break;

        const start = this.offset;
        while (this.offset < this.buffer.length) {
          const character = this.buffer[this.offset];
          if (!inString && depth === 0 && (character === ',' || character === ']')) break;

          this.offset += 1;
          if (inString) {
            if (escaped) escaped = false;
            else if (character === '\\') escaped = true;
            else if (character === '"') inString = false;
          } else if (character === '"') {
            inString = true;
          } else if (character === '{' || character === '[') {
            depth += 1;
          } else if (character === '}' || character === ']') {
            depth -= 1;
          }
        }
        if (this.offset > start) parts.push(this.buffer.slice(start, this.offset));
        if (this.offset < this.buffer.length) break;
      }

      const rawValue = parts.join('').trim();
      if (!rawValue || inString || depth !== 0) {
        throw new Error('Branded food database is invalid.');
      }
      try {
        values.push(JSON.parse(rawValue) as unknown);
      } catch {
        throw new Error('Branded food database is invalid.');
      }

      while (true) {
        while (this.offset < this.buffer.length && WHITESPACE.test(this.buffer[this.offset])) {
          this.offset += 1;
        }
        if (this.offset < this.buffer.length) break;
        if (!(await this.ensureBuffered())) {
          throw new Error('Branded food database is invalid.');
        }
      }

      const delimiter = this.buffer[this.offset];
      this.offset += 1;
      if (delimiter === ']') return { values, done: true };
      if (delimiter !== ',') throw new Error('Branded food database is invalid.');
    }

    return { values, done: false };
  }
}

async function skipWhitespace(reader: AsyncCharacterReader): Promise<void> {
  while (WHITESPACE.test((await reader.peek()) ?? '')) await reader.read();
}

async function expectCharacter(reader: AsyncCharacterReader, expected: string): Promise<void> {
  await skipWhitespace(reader);
  if ((await reader.read()) !== expected) throw new Error('Branded food database is invalid.');
}

async function readJsonValue(
  reader: AsyncCharacterReader,
  delimiters = new Set([',', ']', '}'])
): Promise<string> {
  return reader.readJsonValue(delimiters);
}

async function* readArrayChunks(
  reader: AsyncCharacterReader,
  maxChunkSize: number
): AsyncGenerator<readonly unknown[]> {
  await expectCharacter(reader, '[');
  await skipWhitespace(reader);
  if ((await reader.peek()) === ']') {
    await reader.read();
    return;
  }

  let done = false;
  while (!done) {
    const result = await reader.readJsonArrayChunk(maxChunkSize);
    done = result.done;
    yield result.values;
  }
}

/**
 * Parses either a top-level food array or an object containing a top-level `foods` array.
 *
 * Batching the output is important on Hermes: resuming an async generator once per food adds
 * substantial overhead for large country databases. Input and output remain bounded by their
 * respective chunk sizes.
 */
export async function* streamFoodJsonChunks(
  chunks: AsyncIterable<string>,
  maxChunkSize: number
): AsyncGenerator<readonly unknown[]> {
  if (!Number.isInteger(maxChunkSize) || maxChunkSize <= 0) {
    throw new Error('Branded food database chunk size is invalid.');
  }
  const reader = new AsyncCharacterReader(chunks);
  await skipWhitespace(reader);
  const first = await reader.peek();

  if (first === '[') {
    yield* readArrayChunks(reader, maxChunkSize);
  } else if (first === '{') {
    await reader.read();
    let foundFoods = false;
    await skipWhitespace(reader);
    while ((await reader.peek()) !== '}') {
      const rawKey = await readJsonValue(reader, new Set([':']));
      let key: unknown;
      try {
        key = JSON.parse(rawKey) as unknown;
      } catch {
        throw new Error('Branded food database is invalid.');
      }
      if (typeof key !== 'string') throw new Error('Branded food database is invalid.');
      await expectCharacter(reader, ':');
      if (key === 'foods') {
        if (foundFoods) throw new Error('Branded food database is invalid.');
        foundFoods = true;
        yield* readArrayChunks(reader, maxChunkSize);
      } else {
        await readJsonValue(reader);
      }
      await skipWhitespace(reader);
      const delimiter = await reader.read();
      if (delimiter === '}') break;
      if (delimiter !== ',') throw new Error('Branded food database is invalid.');
      await skipWhitespace(reader);
    }
    if (!foundFoods) throw new Error('Branded food database is invalid.');
  } else {
    throw new Error('Branded food database is invalid.');
  }

  await skipWhitespace(reader);
  if ((await reader.read()) !== null) throw new Error('Branded food database is invalid.');
}

/** Record-at-a-time compatibility wrapper for callers that do not need batched handoff. */
export async function* streamFoodJson(chunks: AsyncIterable<string>): AsyncGenerator<unknown> {
  for await (const chunk of streamFoodJsonChunks(chunks, 1)) {
    yield chunk[0];
  }
}
