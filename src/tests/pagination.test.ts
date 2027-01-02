import { parsePaging } from '../types/pagination';

const WHOLE_NUMBER = 'Must be a whole number, 1 or more';

describe('parsePaging', () => {
  it('uses page 1 and limit 20 when nothing is sent', () => {
    expect(parsePaging({})).toEqual({ ok: true, value: { page: 1, limit: 20 } });
  });

  it('reads both values as numbers and ignores other params', () => {
    const query = { page: '3', limit: '100', sort: 'title' };
    expect(parsePaging(query)).toEqual({ ok: true, value: { page: 3, limit: 100 } });
  });

  it.each([
    ['zero', '0'],
    ['negative', '-1'],
    ['a fraction', '1.5'],
    ['text', 'abc'],
    ['empty', ''],
    ['spaces', ' 1 '],
    ['another number format', '1e2'],
    ['too big to count exactly', '9007199254740991'],
    ['repeated', ['1', '2']],
    ['an object', { $gt: '0' }],
  ])('rejects a page that is %s', (_name, page) => {
    expect(parsePaging({ page })).toEqual({ ok: false, details: { page: WHOLE_NUMBER } });
  });

  it('rejects a limit over 100 instead of lowering it', () => {
    const details = { limit: 'Must be a whole number from 1 to 100' };
    expect(parsePaging({ limit: '101' })).toEqual({ ok: false, details });
  });

  it('names every wrong field', () => {
    expect(parsePaging({ page: '0', limit: '0' })).toMatchObject({
      ok: false,
      details: { page: expect.any(String) as string, limit: expect.any(String) as string },
    });
  });
});
