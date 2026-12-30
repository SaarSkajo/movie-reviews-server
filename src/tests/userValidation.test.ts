import { validateLogin, validateRefreshToken, validateRegister } from '../types/userValidation';
import { emailOfLength } from './helpers/authHelper';

const valid = { email: 'dana@example.com', username: 'dana', password: 'S3cret-pass' };

describe('validateRegister', () => {
  it('trims the email and username, lowercases the email, and leaves the password as typed', () => {
    const result = validateRegister({
      email: ' Dana@Example.com ',
      username: ' Dana ',
      password: '  S3cret pass!  ',
    });
    expect(result).toEqual({
      ok: true,
      value: { email: 'dana@example.com', username: 'Dana', password: '  S3cret pass!  ' },
    });
  });

  it('drops unknown fields and role', () => {
    expect(validateRegister({ ...valid, role: 'admin', extra: 1 })).toEqual({
      ok: true,
      value: valid,
    });
  });

  it.each([
    ['username of 3 characters', { username: 'abc' }],
    ['username of 30 characters', { username: 'a'.repeat(30) }],
    ['username with every allowed symbol', { username: 'Da_na-1' }],
    ['password of 8 characters', { password: 'Abc-1234' }],
    ['password of exactly 72 bytes', { password: `S3cret-${'a'.repeat(65)}` }],
    ['multi-byte password of exactly 72 bytes', { password: `Abc-12${'א'.repeat(33)}` }],
    ['email of 254 characters', { email: emailOfLength(254) }],
    ['email with a subdomain', { email: 'dana@mail.example.co.il' }],
  ])('accepts a %s', (_name, change) => {
    expect(validateRegister({ ...valid, ...change }).ok).toBe(true);
  });

  it.each([
    ['username of 2 characters', { username: 'ab' }, 'username'],
    ['username of 31 characters', { username: 'a'.repeat(31) }, 'username'],
    ['username with a dot', { username: 'da.na' }, 'username'],
    ['email without a domain dot', { email: 'dana@example' }, 'email'],
    ['email with two @', { email: 'da@na@example.com' }, 'email'],
    ['email of 255 characters', { email: emailOfLength(255) }, 'email'],
    ['blank email', { email: '   ' }, 'email'],
    ['reserved domain in any letter case', { email: 'x@Deleted.INVALID' }, 'email'],
    ['numeric password', { password: 12345678 }, 'password'],
    ['array username', { username: ['dana'] }, 'username'],
  ])('rejects a %s', (_name, change, field) => {
    expect(validateRegister({ ...valid, ...change })).toEqual({
      ok: false,
      details: { [field]: expect.any(String) as string },
    });
  });

  it.each([
    ['7 characters', 'Abc-123'],
    ['no capital letter', 's3cret-pass'],
    ['no digit', 'Secret-pass'],
    ['no symbol', 'S3cretpass'],
    ['a space as its only symbol', 'S3cret pass'],
    ['a non-English letter as its only symbol', 'S3cretpassé'],
  ])('rejects a password with %s, stating the whole rule', (_name, password) => {
    expect(validateRegister({ ...valid, password })).toEqual({
      ok: false,
      details: {
        password: 'Must be at least 8 characters, with a capital letter, a number and a symbol',
      },
    });
  });

  it.each([
    ['73 bytes', `S3cret-${'a'.repeat(66)}`],
    ['74 bytes of multi-byte letters', `Abc-12${'א'.repeat(34)}`],
    ['73 bytes that also break the other rules', 'a'.repeat(73)],
  ])('rejects a password of %s with its own message', (_name, password) => {
    expect(validateRegister({ ...valid, password })).toEqual({
      ok: false,
      details: { password: 'Must be at most 72 bytes' },
    });
  });

  it.each([[undefined], [null], ['text'], [[]], [{}]])(
    'reports every field for body %j',
    (body) => {
      const result = validateRegister(body);
      expect(result.ok ? [] : Object.keys(result.details).sort()).toEqual([
        'email',
        'password',
        'username',
      ]);
    },
  );
});

describe('validateLogin', () => {
  it('normalises the email and leaves the password as typed', () => {
    expect(validateLogin({ email: ' Dana@Example.com ', password: ' x ' })).toEqual({
      ok: true,
      value: { email: 'dana@example.com', password: ' x ' },
    });
  });

  it('does not apply the registration rules', () => {
    expect(validateLogin({ email: 'nobody', password: 'x' }).ok).toBe(true);
  });

  it.each([
    ['missing email', { password: 'x' }, 'email'],
    ['blank email', { email: ' ', password: 'x' }, 'email'],
    ['object email', { email: { $ne: null }, password: 'x' }, 'email'],
    ['empty password', { email: 'dana@example.com', password: '' }, 'password'],
    ['object password', { email: 'dana@example.com', password: { $ne: null } }, 'password'],
  ])('rejects a %s', (_name, body, field) => {
    expect(validateLogin(body)).toEqual({
      ok: false,
      details: { [field]: expect.any(String) as string },
    });
  });
});

describe('validateRefreshToken', () => {
  it('returns the token exactly as sent', () => {
    expect(validateRefreshToken({ refreshToken: 'a.b.c' })).toEqual({ ok: true, value: 'a.b.c' });
  });

  it.each([[undefined], [null], [{}], [{ refreshToken: '' }], [{ refreshToken: { $ne: null } }]])(
    'rejects body %j',
    (body) => {
      expect(validateRefreshToken(body)).toEqual({
        ok: false,
        details: { refreshToken: 'Required' },
      });
    },
  );
});
