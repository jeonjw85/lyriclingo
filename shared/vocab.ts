/** 단어장 중복 판정용 동일성 키: (lemma 또는 word)의 소문자·공백 정리 + 뜻. */
export function vocabIdentity(lemma: string, word: string, meaningKo: string): string {
  return `${(lemma || word).trim().toLowerCase()}\u0000${meaningKo}`;
}
