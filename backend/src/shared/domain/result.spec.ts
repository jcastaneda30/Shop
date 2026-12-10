import {
  andThen,
  andThenAsync,
  combine,
  err,
  isErr,
  isOk,
  map,
  mapErr,
  ok,
  type Result,
} from './result';

type Failure = { code: string };
const failure: Failure = { code: 'FAILED' };
const double = (value: number) => value * 2;

describe('Result', () => {
  it('builds and tells apart the two tracks', () => {
    expect(ok(1)).toEqual({ ok: true, value: 1 });
    expect(err(failure)).toEqual({ ok: false, error: failure });
    expect(isOk(ok(1))).toBe(true);
    expect(isErr(ok(1))).toBe(false);
    expect(isErr(err(failure))).toBe(true);
    expect(isOk(err(failure))).toBe(false);
  });

  it('map transforms only a success', () => {
    expect(map(ok(2), double)).toEqual(ok(4));
    expect(map(err(failure), double)).toEqual(err(failure));
  });

  it('mapErr transforms only a failure', () => {
    const wrap = (error: Failure) => ({ code: `WRAPPED_${error.code}` });
    expect(mapErr(err(failure), wrap)).toEqual(err({ code: 'WRAPPED_FAILED' }));
    expect(mapErr(ok(1), wrap)).toEqual(ok(1));
  });

  it('andThen chains on success and stops at the first failure', () => {
    const half = (value: number): Result<number, Failure> =>
      value % 2 === 0 ? ok(value / 2) : err(failure);
    const next = jest.fn(half);

    expect(andThen(ok(8), half)).toEqual(ok(4));
    expect(andThen(ok(3), half)).toEqual(err(failure));
    expect(andThen(err(failure), next)).toEqual(err(failure));
    expect(next).not.toHaveBeenCalled();
  });

  it('andThenAsync chains async steps and stops at the first failure', async () => {
    const next = jest.fn((value: number) => Promise.resolve(ok(value + 1)));

    await expect(andThenAsync(ok(1), next)).resolves.toEqual(ok(2));
    await expect(andThenAsync(err(failure), next)).resolves.toEqual(
      err(failure),
    );
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('combine returns every value, or the first failure', () => {
    const second = { code: 'SECOND' };
    expect(combine([ok(1), ok(2)])).toEqual(ok([1, 2]));
    expect(combine([ok(1), err(failure), err(second)])).toEqual(err(failure));
  });
});
