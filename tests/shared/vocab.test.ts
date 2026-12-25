import { describe, expect, it } from 'vitest';
import { vocabIdentity } from '../../shared/vocab';

describe('vocabIdentity', () => {
  it('normalizes lemma (or word when lemma is empty) and keeps the meaning distinct', () => {
    expect(vocabIdentity('CASA ', 'casas', '집')).toBe(vocabIdentity('casa', 'casa', '집'));
    expect(vocabIdentity('', ' Hola ', '안녕')).toBe(vocabIdentity('hola', 'hola', '안녕'));
    expect(vocabIdentity('casa', 'casa', '집')).not.toBe(vocabIdentity('casa', 'casa', '건물'));
  });
});
