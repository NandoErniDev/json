/// <reference lib="webworker" />

import { processDocument } from './engine';
import type { WorkerRequest, WorkerResponse } from './protocol';

const context = self as unknown as DedicatedWorkerGlobalScope;

const respond = (message: WorkerResponse): void => {
  context.postMessage(message);
};

context.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  try {
    const result = processDocument(request.text, { indent: request.indent });
    respond({ id: request.id, type: 'process', result });
  } catch (error) {
    respond({
      id: request.id,
      type: 'error',
      message: error instanceof Error ? error.message : 'The JSON processor failed unexpectedly.',
    });
  }
});

export {};
