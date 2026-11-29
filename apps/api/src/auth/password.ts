import argon2 from 'argon2';

// Argon2id with the OWASP minimum (19 MiB, 2 iterations, parallelism 1).
export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
}

// true only for the right password. A malformed hash counts as "wrong", never as an error.
export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}
