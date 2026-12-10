// jsdom without the fetch classes Node provides. react-router builds a Request for every
// navigation, and the app's API client uses Response, so they are copied from Node here.
// AbortController comes from Node too: a Node Request only accepts a Node AbortSignal.
// crypto brings Web Crypto (subtle), which jsdom lacks and jose needs.
// Uint8Array is from Node too, because TextEncoder returns Node typed arrays and jose checks instanceof.
const { TestEnvironment } = require('jest-environment-jsdom');

class JsdomWithFetchEnvironment extends TestEnvironment {
  constructor(config, context) {
    super(config, context);
    Object.assign(this.global, {
      fetch,
      Request,
      Response,
      Headers,
      FormData,
      AbortController,
      AbortSignal,
      TextEncoder,
      TextDecoder,
      ReadableStream,
      Uint8Array,
    });
    Object.defineProperty(this.global, 'crypto', { value: globalThis.crypto, configurable: true });
  }
}

module.exports = JsdomWithFetchEnvironment;
