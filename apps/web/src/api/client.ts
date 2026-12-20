import type {
  BenchmarkResponse,
  CatalogResponse,
  CreateSessionRequest,
  DecisionRequest,
  ErrorCode,
  HealthResponse,
  MeasurementRequest,
  SessionState,
} from '../types/api';

export type DataSourceMode = 'fixture' | 'api';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: ErrorCode;

  constructor(status: number, code: ErrorCode, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export interface LabApiClient {
  readonly mode: DataSourceMode;
  health(): Promise<HealthResponse>;
  getCatalog(): Promise<CatalogResponse>;
  createSession(request: CreateSessionRequest): Promise<SessionState>;
  getSession(sessionId: string): Promise<SessionState>;
  takeMeasurement(sessionId: string, request: MeasurementRequest): Promise<SessionState>;
  submitDecision(sessionId: string, request: DecisionRequest): Promise<SessionState>;
  getBenchmark(): Promise<BenchmarkResponse>;
}
