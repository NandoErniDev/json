import type { IndentStyle } from './json';

export interface ProcessRequest {
  id: number;
  type: 'process';
  text: string;
  indent: IndentStyle;
}

export type WorkerRequest = ProcessRequest;

export interface ProcessResponse {
  id: number;
  type: 'process';
  result: import('./engine').ProcessResult;
}

export interface WorkerFailure {
  id: number;
  type: 'error';
  message: string;
}

export type WorkerResponse = ProcessResponse | WorkerFailure;
