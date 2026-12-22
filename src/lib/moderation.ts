export interface ModerationResult {
  allowed: boolean;
  sanitizedText: string;
  status: 'clean' | 'flagged';
  note: string;
  blockedReason?: string;
}

const HARASSMENT_PATTERNS: RegExp[] = [
  /\b(kill yourself|kys|go die|hurt yourself)\b/i,
  /\b(f+u+c+k\s+you|stupid idiot|worthless piece of)\b/i,
  /\b(send nudes|onlyfans\.com|sext me)\b/i,
  /\b(hate speech placeholder)\b/i,
];

const SEVERE_BLOCK_PATTERNS: RegExp[] = [
  /\b(kill yourself|kys|go die)\b/i,
  /\b(csam|cp links)\b/i,
];

const PII_PATTERNS: { pattern: RegExp; label: string }[] = [
  { pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, label: 'email address' },
  { pattern: /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/g, label: 'phone number' },
  { pattern: /\b(?:ssn|social security)\b/i, label: 'sensitive ID' },
];

const URL_SPAM_PATTERN = /(https?:\/\/[^\s]+)/gi;

export function moderateOutgoingMessage(
  rawText: string,
  options: { strictModeration: boolean; lastMessageText?: string; lastMessageAtMs?: number }
): ModerationResult {
  const trimmed = rawText.trim().slice(0, 1000);

  if (!trimmed) {
    return {
      allowed: false,
      sanitizedText: '',
      status: 'clean',
      note: '',
      blockedReason: 'Message cannot be empty.',
    };
  }

  // Spam rate limit: min 700ms between messages
  const now = Date.now();
  if (options.lastMessageAtMs && now - options.lastMessageAtMs < 700) {
    return {
      allowed: false,
      sanitizedText: '',
      status: 'clean',
      note: '',
      blockedReason: 'Please wait a moment before sending another message.',
    };
  }

  // Duplicate spam prevention
  if (
    options.lastMessageText &&
    options.lastMessageText.toLowerCase() === trimmed.toLowerCase() &&
    options.lastMessageAtMs &&
    now - options.lastMessageAtMs < 15000
  ) {
    return {
      allowed: false,
      sanitizedText: '',
      status: 'clean',
      note: '',
      blockedReason: 'Repeated message detected. Please avoid spamming.',
    };
  }

  // Hard block severe harassment / self-harm encouragement
  for (const pattern of SEVERE_BLOCK_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        allowed: false,
        sanitizedText: '',
        status: 'flagged',
        note: 'Blocked by anti-harassment safeguard.',
        blockedReason: 'This message violates STRNGR safety guidelines and was not sent.',
      };
    }
  }

  // Prevent flooding repeated characters (e.g., "aaaaaaaaaaaaaaaaaa")
  if (/(.)\1{18,}/.test(trimmed)) {
    return {
      allowed: false,
      sanitizedText: '',
      status: 'flagged',
      note: 'Spam filter triggered.',
      blockedReason: 'Repeated character spam is blocked.',
    };
  }

  let status: 'clean' | 'flagged' = 'clean';
  const notes: string[] = [];
  let sanitized = trimmed;

  // Redact accidental personal contact info (email / phone)
  for (const { pattern, label } of PII_PATTERNS) {
    if (pattern.test(sanitized)) {
      status = 'flagged';
      notes.push(`Redacted ${label}`);
      sanitized = sanitized.replace(pattern, `[hidden ${label}]`);
    }
  }

  // Check URLs
  const links = sanitized.match(URL_SPAM_PATTERN);
  if (links && links.length >= 2) {
    return {
      allowed: false,
      sanitizedText: '',
      status: 'flagged',
      note: 'Multiple external links blocked.',
      blockedReason: 'For community safety, sending multiple external links at once is disabled.',
    };
  }
  if (links && links.length === 1) {
    status = 'flagged';
    notes.push('Contains external link — exercise caution');
  }

  // Flag milder harassment
  for (const pattern of HARASSMENT_PATTERNS) {
    if (pattern.test(sanitized)) {
      if (options.strictModeration) {
        return {
          allowed: false,
          sanitizedText: '',
          status: 'flagged',
          note: 'Blocked by strict moderation.',
          blockedReason: 'Message held by strict moderation settings.',
        };
      }
      status = 'flagged';
      notes.push('Flagged for potentially disrespectful language');
    }
  }

  return {
    allowed: true,
    sanitizedText: sanitized,
    status,
    note: notes.join(' · ').slice(0, 120),
  };
}

export function shouldHideMessage(
  text: string,
  moderationStatus: 'clean' | 'flagged',
  strictModeration: boolean
): boolean {
  if (!strictModeration || moderationStatus === 'clean') return false;
  return HARASSMENT_PATTERNS.some((p) => p.test(text));
}
