// jsdom without the fetch classes Node provides. react-router builds a Request for every
// navigation, and the app's API client uses Response, so they are copied from Node here.
// AbortController comes from Node too: a Node Request only accepts a Node AbortSignal.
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
    });
  }
}

module.exports = JsdomWithFetchEnvironment;
