import { useCallback, useEffect, useRef, useState } from 'react';
import { processDocument, type ProcessResult } from '../core/engine';
import type { IndentStyle } from '../core/json';
import type { WorkerRequest, WorkerResponse } from '../core/protocol';

const DEBOUNCE_MS = 160;
const LARGE_DEBOUNCE_MS = 500;
const LARGE_THRESHOLD = 1_500_000;

export interface JsonProcessor {
  result: ProcessResult;
  pending: boolean;
  failure: string | null;
  /** Process a document immediately and resolve with its result. */
  request: (text: string, indent: IndentStyle) => Promise<ProcessResult | null>;
}

/**
 * Runs validation, formatting and minification in a module worker so typing in
 * a large document never blocks the interface. Falls back to synchronous
 * processing when workers are unavailable.
 */
export function useJsonProcessor(initialText: string, indent: IndentStyle): JsonProcessor {
  const [result, setResult] = useState<ProcessResult>(() =>
    processDocument(initialText, { indent }),
  );
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);
  const latestIdRef = useRef(0);
  const resolversRef = useRef(new Map<number, (value: ProcessResult | null) => void>());

  const resolveRequest = useCallback((id: number, value: ProcessResult | null) => {
    const resolver = resolversRef.current.get(id);
    if (resolver) {
      resolversRef.current.delete(id);
      resolver(value);
    }
  }, []);

  useEffect(() => {
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL('../core/engine.worker.ts', import.meta.url), {
        type: 'module',
        name: 'json-processor',
      });
    } catch {
      worker = null;
    }

    if (!worker) return;
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      if (message.type === 'error') {
        resolveRequest(message.id, null);
        if (message.id === latestIdRef.current) {
          setPending(false);
          setFailure(message.message);
        }
        return;
      }

      resolveRequest(message.id, message.result);
      if (message.id === latestIdRef.current) {
        setResult(message.result);
        setPending(false);
        setFailure(null);
      }
    };

    worker.onerror = () => {
      setPending(false);
      setFailure('The background processor stopped unexpectedly. Reload the page to restart it.');
    };

    return () => {
      worker?.terminate();
      workerRef.current = null;
      for (const [id, resolver] of resolversRef.current) {
        resolver(null);
        resolversRef.current.delete(id);
      }
    };
  }, [resolveRequest]);

  const request = useCallback(
    (text: string, style: IndentStyle): Promise<ProcessResult | null> => {
      const id = requestIdRef.current + 1;
      requestIdRef.current = id;
      latestIdRef.current = id;

      const worker = workerRef.current;
      if (!worker) {
        try {
          const processed = processDocument(text, { indent: style });
          setResult(processed);
          setFailure(null);
          return Promise.resolve(processed);
        } catch (error) {
          setFailure(error instanceof Error ? error.message : 'Processing failed.');
          return Promise.resolve(null);
        }
      }

      return new Promise<ProcessResult | null>((resolve) => {
        resolversRef.current.set(id, resolve);
        const payload: WorkerRequest = { id, type: 'process', text, indent: style };
        worker.postMessage(payload);
      });
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    setPending(true);
    const delay = initialText.length > LARGE_THRESHOLD ? LARGE_DEBOUNCE_MS : DEBOUNCE_MS;
    const timer = window.setTimeout(() => {
      void request(initialText, indent).then(() => {
        if (!cancelled) setPending(false);
      });
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [initialText, indent, request]);

  return { result, pending, failure, request };
}
