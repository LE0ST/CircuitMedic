// Separate Benchmark API v1.0.0 client matching contracts/benchmark.openapi.json.
// IMPORTANT: HttpBenchmarkApiClient NEVER falls back to fixture or placeholder numbers.
// LicenseRef-MITNC-1.1

import {
  BenchmarkApiError,
  parseBenchmarkResultsResponse,
  type BenchmarkResultsResponse,
} from '../types/benchmark';

export interface BenchmarkApiClient {
  readonly mode: 'api' | 'fixture';
  getResults(signal?: AbortSignal): Promise<BenchmarkResultsResponse>;
}

export class HttpBenchmarkApiClient implements BenchmarkApiClient {
  public readonly mode = 'api' as const;
  private readonly baseUrl: string;

  constructor(baseUrl = '') {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async getResults(signal?: AbortSignal): Promise<BenchmarkResultsResponse> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/api/benchmark/v1/results`, {
        headers: { Accept: 'application/json' },
        signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      throw new BenchmarkApiError(
        'NETWORK_ERROR',
        err instanceof Error ? err.message : 'Unable to reach benchmark results service.',
      );
    }

    if (!response.ok) {
      let code: string | null = null;
      let message = `Benchmark request failed with HTTP ${response.status}.`;
      try {
        const body = (await response.json()) as { code?: unknown; message?: unknown };
        if (body && typeof body.code === 'string') {
          code = body.code;
        }
        if (body && typeof body.message === 'string' && body.message.trim().length > 0) {
          message = body.message;
        }
      } catch {
        // Keep fallback HTTP error message.
      }
      if (response.status === 503 && code === 'BENCHMARK_UNAVAILABLE') {
        throw new BenchmarkApiError('UNAVAILABLE', message, 503, code);
      }
      throw new BenchmarkApiError('HTTP_ERROR', message, response.status, code);
    }

    let raw: unknown;
    try {
      raw = await response.json();
    } catch {
      throw new BenchmarkApiError(
        'INVALID_SCHEMA',
        'Benchmark results endpoint returned invalid JSON.',
        response.status,
      );
    }

    return parseBenchmarkResultsResponse(raw);
  }
}

/**
 * Default fixture-mode client fails closed with 503 BENCHMARK_UNAVAILABLE
 * so offline dev sessions never fabricate scientific results.
 */
export class UnavailableFixtureBenchmarkApiClient implements BenchmarkApiClient {
  public readonly mode = 'fixture' as const;

  async getResults(): Promise<BenchmarkResultsResponse> {
    throw new BenchmarkApiError(
      'UNAVAILABLE',
      'Verified benchmark results are unavailable in offline fixture mode.',
      503,
      'BENCHMARK_UNAVAILABLE',
    );
  }
}
