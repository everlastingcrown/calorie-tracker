export class RateLimitError extends Error {
  constructor(sourceName: string = 'Food database') {
    super(`${sourceName} rate limit exceeded. Please try again later.`);
    this.name = 'RateLimitError';
  }
}

export class NetworkSearchError extends Error {
  constructor(sourceName: string = 'Food database') {
    super(`${sourceName} is unavailable. Check your connection.`);
    this.name = 'NetworkSearchError';
  }
}
