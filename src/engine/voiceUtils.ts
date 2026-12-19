/**
 * Cleans Markdown formatting so browser Text-to-Speech reads AI replies naturally.
 */
export function stripMarkdownForSpeech(markdown: string): string {
  if (!markdown) return '';

  let text = markdown;

  // Replace fenced code blocks with a brief spoken note
  text = text.replace(/```[\s\S]*?```/g, ' Code snippet omitted. ');

  // Remove HTML tags if any
  text = text.replace(/<[^>]+>/g, ' ');

  // Replace markdown links [label](url) -> label
  text = text.replace(/\[([^\]]+)\]\((?:[^()]|\([^()]*\))*\)/g, '$1');

  // Remove bare URLs
  text = text.replace(/https?:\/\/\S+/g, '');

  // Simplify markdown table separator lines (| --- | --- |)
  text = text.replace(/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/gm, '');

  // Clean table row pipes into readable pauses
  text = text.replace(/^\s*\|(.+)\|\s*$/gm, (_m, inner: string) => {
    const cells = inner
      .split('|')
      .map((c) => c.trim())
      .filter(Boolean);
    return cells.length > 0 ? `${cells.join(', ')}. ` : '';
  });

  // Remove heading markers, blockquotes, horizontal rules
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, '');
  text = text.replace(/^\s*>\s?/gm, '');
  text = text.replace(/^\s*([-*_]){3,}\s*$/gm, ' ');

  // Replace list bullets with gentle sentence separation
  text = text.replace(/^\s*[-*•]\s+/gm, '');
  text = text.replace(/^\s*\d+\.\s+/gm, '');

  // Strip inline emphasis/code markers
  text = text.replace(/(\*\*|__|\*|_)/g, '');
  text = text.replace(/`([^`]*)`/g, '$1');
  text = text.replace(/~~([^~]*)~~/g, '$1');

  // Remove pictographic emojis and variation selectors while keeping math/currency/text symbols
  text = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '');

  // Normalize punctuation spacing and line breaks into natural pauses
  text = text.replace(/\n{2,}/g, '. ');
  text = text.replace(/\n/g, '. ');
  text = text.replace(/\.\s*\./g, '.');
  text = text.replace(/\s+\./g, '.');
  text = text.replace(/\s{2,}/g, ' ');

  return text.trim();
}

/**
 * Converts Markdown or plain trading readouts into natural, human-sounding speech
 * by removing raw table/URL clutter and expanding stiff abbreviations/symbols.
 */
export function humanizeTextForSpeech(markdown: string): string {
  let text = stripMarkdownForSpeech(markdown);
  if (!text) return '';

  // Remove ISO date/clock stamps like "(CLOSED · 2026-12-19 13:25:03 ET)"
  text = text.replace(/\b\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?::\d{2})?\s*(?:ET|EST|EDT|UTC)?\b/gi, '');
  text = text.replace(/·/g, ', ');

  // Expand common trading shorthand into plain spoken words
  text = text
    .replace(/\bCOMBINED_TECHNICAL_NEWS\b/g, 'combined technical and news')
    .replace(/\bREGULAR_REGIME\b/g, 'regular technical')
    .replace(/\bNEWS_CATALYST_OVERRIDE\b/g, 'news catalyst override')
    .replace(/\bR\s*:\s*R\b/gi, 'risk to reward')
    .replace(/\b(\d+(?:\.\d+)?)\s*:\s*1\b/g, '$1 to 1')
    .replace(/\bTP\s*2\b/gi, 'second target')
    .replace(/\bTP\s*1\b/gi, 'first target')
    .replace(/\bTP\b/g, 'target')
    .replace(/\bSL\b/g, 'stop loss')
    .replace(/\bHTF\b/g, 'higher timeframe')
    .replace(/\bRelVol\b/gi, 'relative volume')
    .replace(/\bProj\.\s*Move\b/gi, 'projected move')
    .replace(/\bConf\b/g, 'confidence')
    .replace(/\b(\d+(?:\.\d+)?)x\b/gi, '$1 times')
    .replace(/\b(\d+)d\s+hold\b/gi, '$1 day hold')
    .replace(/\bSTRONG BUY\b/g, 'strong buy')
    .replace(/\bSTRONG SELL\b/g, 'strong sell')
    .replace(/\bBUY \/ BULLISH BIAS\b/g, 'bullish buy')
    .replace(/\bSELL \/ BEARISH BIAS\b/g, 'bearish sell')
    .replace(/\bSIDEWAYS \/ RANGE\b/g, 'sideways range')
    .replace(/\+\s*(\d+(?:\.\d+)?%)/g, 'plus $1')
    .replace(/-\s*(\d+(?:\.\d+)?%)/g, 'minus $1')
    .replace(/\s+[–—-]\s+/g, ', ')
    .replace(/\(\s*,?\s*\)/g, '')
    .replace(/,\s*,+/g, ',')
    .replace(/\.\s*,/g, '.')
    .replace(/,\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return text;
}

/**
 * Splits spoken text into sentence-aware chunks so browser speechSynthesis never
 * truncates long responses mid-sentence.
 */
export function chunkTextForSpeech(text: string, maxLen = 220): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const sentences = cleaned.match(/[^.!?]+[.!?]*\s*/g) || [cleaned];
  const chunks: string[] = [];
  let current = '';

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;

    if (!current) {
      if (sentence.length <= maxLen) {
        current = sentence;
      } else {
        // Hard-split exceptionally long run-on sentences on spaces
        const words = sentence.split(/\s+/);
        for (const word of words) {
          if (!current) {
            current = word;
          } else if (current.length + 1 + word.length <= maxLen) {
            current += ` ${word}`;
          } else {
            chunks.push(current);
            current = word;
          }
        }
      }
    } else if (current.length + 1 + sentence.length <= maxLen) {
      current += ` ${sentence}`;
    } else {
      chunks.push(current);
      if (sentence.length <= maxLen) {
        current = sentence;
      } else {
        current = '';
        const words = sentence.split(/\s+/);
        for (const word of words) {
          if (!current) {
            current = word;
          } else if (current.length + 1 + word.length <= maxLen) {
            current += ` ${word}`;
          } else {
            chunks.push(current);
            current = word;
          }
        }
      }
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

export interface VoiceLike {
  name: string;
  lang: string;
}

const PROFESSIONAL_MALE_VOICE_PRIORITY = [
  'google uk english male',
  'microsoft andrew online',
  'microsoft brian online',
  'microsoft ryan online',
  'microsoft guy online',
  'microsoft christopher',
  'microsoft eric',
  'microsoft roger',
  'microsoft steffan',
  'microsoft andrew',
  'microsoft brian',
  'microsoft ryan',
  'microsoft guy',
  'microsoft george',
  'microsoft mark',
  'microsoft david',
  'daniel',
  'arthur',
  'oliver',
  'aaron',
  'evan',
  'nathan',
  'tom',
  'alex',
  'fred',
  'gordon',
  'rishi',
  'lee',
  'reed',
  'ralph',
  'male',
];

const EXCLUDED_FEMALE_VOICE_TOKENS = [
  'female',
  'samantha',
  'aria',
  'jenny',
  'zira',
  'susan',
  'hazel',
  'linda',
  'karen',
  'moira',
  'tessa',
  'serena',
  'victoria',
  'kate',
  'fiona',
  'veena',
  'ava',
  'allison',
  'nicky',
  'emma',
  'sonia',
  'libby',
  'michelle',
  'clara',
  'eva',
  'ana',
  'catherine',
  'martha',
  'sara',
  'sarah',
  'zoe',
  'flo',
  'sandy',
  'shelley',
];

/**
 * Selects the most natural, authoritative male English speech-synthesis voice available.
 */
export function selectProfessionalMaleVoice<T extends VoiceLike>(voices: T[]): T | null {
  if (!voices || voices.length === 0) return null;

  const isExcludedFemale = (nameLower: string) =>
    EXCLUDED_FEMALE_VOICE_TOKENS.some((tok) => new RegExp(`\\b${tok}\\b`).test(nameLower));

  const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = englishVoices.length > 0 ? englishVoices : voices;

  for (const target of PROFESSIONAL_MALE_VOICE_PRIORITY) {
    const match = pool.find((v) => {
      const lower = v.name.toLowerCase();
      return lower.includes(target) && !isExcludedFemale(lower);
    });
    if (match) return match;
  }

  // Fallback across all voices in case a male voice lacks an "en" prefix
  for (const target of PROFESSIONAL_MALE_VOICE_PRIORITY) {
    const match = voices.find((v) => {
      const lower = v.name.toLowerCase();
      return lower.includes(target) && !isExcludedFemale(lower);
    });
    if (match) return match;
  }

  // Final non-female English fallback (preferring en-GB / en-US executive locales)
  const nonFemaleEnglish = pool.filter((v) => !isExcludedFemale(v.name.toLowerCase()));
  const localeCandidates = nonFemaleEnglish.length > 0 ? nonFemaleEnglish : pool;

  return (
    localeCandidates.find((v) => v.lang.toLowerCase() === 'en-gb') ||
    localeCandidates.find((v) => v.lang.toLowerCase() === 'en-us') ||
    localeCandidates[0] ||
    voices[0] ||
    null
  );
}

