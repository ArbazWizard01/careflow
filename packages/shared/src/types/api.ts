export interface HealthResponse {
  name: string;
  status: 'ok';
  timestamp: string;
}

export interface ApiErrorResponse {
  statusCode: number;
  message: string;
  timestamp: string;
}
