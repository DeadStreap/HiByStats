import { describe, it, expect } from 'vitest';
import { originAllowed } from '../snapshot-api.js';

function req(headers) {
  return { headers };
}

describe('originAllowed', () => {
  it('allows non-browser requests without an Origin header', () => {
    expect(originAllowed(req({ host: 'localhost:5173' }))).toBe(true);
  });

  it('allows the page that the server itself served', () => {
    expect(originAllowed(req({ host: 'localhost:5173', origin: 'http://localhost:5173' }))).toBe(true);
  });

  it('rejects another site', () => {
    expect(originAllowed(req({ host: 'localhost:5173', origin: 'https://evil.example' }))).toBe(false);
  });

  it('rejects a null origin', () => {
    expect(originAllowed(req({ host: 'localhost:5173', origin: 'null' }))).toBe(false);
  });
});
