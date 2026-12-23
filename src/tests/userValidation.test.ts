import { validateLogin, validateRegister } from '../types/userValidation';

const valid = { email: 'dana@example.com', username: 'dana', password: 's3cret-pass' };

describe('validateRegister', () => {
  it('trims the email and username, lowercases the email, and leaves the password as typed', () => {
    const result = validateRegister({
      email: ' Dana@Example.com ',
      username: ' Dana ',
      password: '  s3cret pass  ',
    });
    expect(result).toEqual({
      ok: true,
      value: { email: 'dana@example.com', username: 'Dana', password: '  s3cret pass  ' },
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
    ['password of 8 characters', { password: '12345678' }],
    ['password of exactly 72 bytes', { password: 'a'.repeat(72) }],
    ['multi-byte password of exactly 72 bytes', { password: 'א'.repeat(36) }],
    ['email with a subdomain', { email: 'dana@mail.example.co.il' }],
  ])('accepts a %s', (_name, change) => {
    expect(validateRegister({ ...valid, ...change }).ok).toBe(true);
  });

  it.each([
    ['username of 2 characters', { username: 'ab' }, 'username'],
    ['username of 31 characters', { username: 'a'.repeat(31) }, 'username'],
    ['username with a dot', { username: 'da.na' }, 'username'],
    ['password of 7 characters', { password: '1234567' }, 'password'],
    ['password of 73 bytes', { password: 'a'.repeat(73) }, 'password'],
    ['multi-byte password of 74 bytes', { password: 'א'.repeat(37) }, 'password'],
    ['email without a domain dot', { email: 'dana@example' }, 'email'],
    ['email with two @', { email: 'da@na@example.com' }, 'email'],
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
