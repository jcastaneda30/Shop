export type AsyncStatus = 'idle' | 'loading' | 'succeeded' | 'failed';

// Errors live in the store as plain data, never as Error objects.
export type SerializableError = {
  code: string;
  message: string;
  details?: Record<string, unknown>;
};
