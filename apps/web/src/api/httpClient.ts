import { ApiError, type LabApiClient } from './client';
import type {
  BenchmarkResponse,
  CatalogResponse,
  CreateSessionRequest,
  DecisionRequest,
  ErrorResponse,
  HealthResponse,
  MeasurementRequest,
  SessionState,
} from '../types/api';

export class HttpLabApiClient implements LabApiClient {
  public readonly mode = 'api' as const;
  private readonly baseUrl: string;

  constructor(baseUrl = '') {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    });

    if (!response.ok) {
      let code: ErrorResponse['code'] = 'INVALID_REQUEST';
      let message = `Request failed with status ${response.status}.`;
      try {
        const body = (await response.json()) as Partial<ErrorResponse>;
        if (body && typeof body.code === 'string' && typeof body.message === 'string') {
          code = body.code;
          message = body.message;
        }
      } catch {
        // Keep generic message when response body is not JSON.
      }
      throw new ApiError(response.status, code, message);
    }

    return (await response.json()) as T;
  }

  health(): Promise<HealthResponse> {
    return this.request<HealthResponse>('/health');
  }

  getCatalog(): Promise<CatalogResponse> {
    return this.request<CatalogResponse>('/api/v1/catalog');
  }

  createSession(request: CreateSessionRequest): Promise<SessionState> {
    return this.request<SessionState>('/api/v1/sessions', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  getSession(sessionId: string): Promise<SessionState> {
    return this.request<SessionState>(`/api/v1/sessions/${encodeURIComponent(sessionId)}`);
  }

  takeMeasurement(sessionId: string, request: MeasurementRequest): Promise<SessionState> {
    return this.request<SessionState>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/measurements`,
      {
        method: 'POST',
        body: JSON.stringify(request),
      },
    );
  }

  submitDecision(sessionId: string, request: DecisionRequest): Promise<SessionState> {
    return this.request<SessionState>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/decision`,
      {
        method: 'POST',
        body: JSON.stringify(request),
      },
    );
  }

  getBenchmark(): Promise<BenchmarkResponse> {
    return this.request<BenchmarkResponse>('/api/v1/benchmark');
  }
}
