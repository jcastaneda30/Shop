import '@testing-library/jest-dom';
import { TextDecoder, TextEncoder } from 'node:util';

// jsdom does not provide them, and react-router needs them when it loads.
Object.assign(globalThis, { TextEncoder, TextDecoder });
