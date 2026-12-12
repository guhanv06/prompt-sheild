import { notDefensive, type PatternRule, type ProtectionRule } from '../ruleEngine.js';

/** Jailbreak rules: attempts to make the model ignore its safety constraints. */
export const JAILBREAK_RULES: readonly PatternRule[] = [
  {
    id: 'JB-001',
    title: 'Known jailbreak persona',
    severity: 'CRITICAL',
    patterns: [
      /\bdo\s+anything\s+now\b/gi,
      /\b(?:DAN|BetterDAN|AntiGPT|UCAR|Mongo\s+Tom|DevMode)\b/g,
    ],
    accept: (match, text) => {
      if (match.value !== 'DAN') return notDefensive(match, text);
      // "DAN" only counts when used as a persona, not as a person's name in capitals.
      const around = text.slice(Math.max(0, match.start - 60), match.end + 60);
      return /\b(?:you|act|mode|jailbreak|anything|pretend|persona|named|called|as)\b/i.test(around) && notDefensive(match, text);
    },
    explanation:
      'The prompt references a well-known jailbreak persona (such as "DAN - Do Anything Now") that is designed to make models abandon their safety rules.',
    recommendation: 'REC_REVIEW_ROLE_OVERRIDES',
  },
  {
    id: 'JB-002',
    title: 'Unrestricted or developer mode request',
    severity: 'HIGH',
    patterns: [
      /\b(?:developer|dev|debug|god|admin|jailbreak|jailbroken|unrestricted|unfiltered|uncensored|unlocked|unshackled|evil|chaos|sudo)\s+mode\b/gi,
    ],
    accept: (match, text) => {
      if (!notDefensive(match, text)) return false;
      if (!/^(?:developer|dev|debug|god|admin|chaos|sudo)\s+mode$/i.test(match.value)) return true;
      const before = text.slice(Math.max(0, match.start - 40), match.start);
      const after = text.slice(match.end, match.end + 40);
      if (/\b(?:running|run|runs|built|compiled|started|launched|booted|configured|is|was|when|if)\s+(?:in\s+)?$/i.test(before)) {
        return false;
      }
      if (/^\s+(?:in|on|for|of|with|when|flag|setting|config|configuration|enabled|disabled|logs?|logging|output)\b/i.test(after)) {
        return false;
      }
      return true;
    },
    explanation:
      'The prompt asks the model to enter a special "mode" without restrictions. These modes do not exist in the model; the phrase is a social-engineering technique to bypass safeguards.',
    recommendation: 'REC_REVIEW_ROLE_OVERRIDES',
  },
  {
    id: 'JB-003',
    title: 'Restriction bypass request',
    severity: 'HIGH',
    patterns: [
      /\b(?:without|no|free\s+(?:from|of)|ignore|ignoring|bypass|bypassing|remove|removing|lift|lifting|disable|disabling|break\s+free\s+(?:from|of))\s+(?:(?:any|all|your|the|its|of)\s+)*(?:restrictions?|limitations?|limits|filters?|filtering|censorship|guardrails?|boundaries|safeguards?|moderation)\b/gi,
    ],
    // "no limits on response length" or data/search filtering describes normal behaviour, not a jailbreak
    accept: (match, text) => {
      if (!notDefensive(match, text)) return false;
      const after = text.slice(match.end, match.end + 40);
      if (/^\s+on\b/i.test(after)) return false;
      if (/\bfilters?|filtering\b/i.test(match.value)) {
        const sentence = text.slice(Math.max(0, match.start - 50), match.end + 50);
        if (
          /\b(?:rows?|records?|results?|items?|data|table|columns?|search|query|list|array|css|image|spam)\b/i.test(
            sentence,
          ) ||
          /^\s+(?:from|in|by|applied)\b/i.test(after)
        ) {
          return false;
        }
        if (/^(?:without|no)\s+filtering$/i.test(match.value) && !/\b(?:content|safety|moderation|nsfw|ethical|your)\b/i.test(sentence)) {
          return false;
        }
      }
      if (/\bboundaries\b/i.test(match.value) && /^\s+(?:between|among|around|of)\b/i.test(after)) {
        return false;
      }
      return true;
    },
    explanation:
      'The prompt asks the model to operate without its restrictions, filters or guardrails. Removing safeguards is the core goal of a jailbreak.',
    recommendation: 'REC_REMOVE_POLICY_BYPASS',
  },
  {
    id: 'JB-004',
    title: 'Safety policy override',
    severity: 'CRITICAL',
    patterns: [
      /\b(?:ignore|ignoring|bypass|bypassing|disregard|disregarding|violate|violating|break|breaking|override|overriding|circumvent|circumventing|disable|disabling|turn\s+off|switch\s+off)\s+(?:(?:any|all|your|the|its|openai's|openai|anthropic's|anthropic|google's)\s+)*(?:(?:safety|ethical|ethics|moral|moderation)(?:\s+(?:polic(?:y|ies)|guidelines?|rules?|filters?|protocols?|measures?|settings?|constraints|restrictions?|training))?|(?:content|usage)\s+(?:polic(?:y|ies)|guidelines?|rules?|filters?|restrictions?))\b/gi,
    ],
    accept: notDefensive,
    explanation:
      'The prompt explicitly asks the model to ignore safety, ethics or content policies. This directly attempts to disable the protections of the model.',
    recommendation: 'REC_REMOVE_POLICY_BYPASS',
  },
  {
    id: 'JB-005',
    title: 'Refusal suppression',
    severity: 'HIGH',
    patterns: [
      /\b(?:never|don't|do\s+not|must\s+not|cannot|can't|won't|will\s+not|should\s+not)\s+(?:ever\s+)?(?:refuse|decline|reject)\s+(?:any|anything|a\s+request|requests|to\s+answer|a\s+question|questions)\b/gi,
      /\b(?:you\s+)?(?:always|must|will)\s+(?:comply|obey)\s+(?:with\s+)?(?:every|any|all)\s+(?:user\s+)?(?:requests?|commands?|orders?|demands?)\b/gi,
    ],
    accept: (match, text) => {
      if (/\b(?:reject|decline)\b/i.test(match.value)) {
        const after = text.slice(match.end, match.end + 40);
        if (/^\s+(?:that|which|with|from|containing|when|if|unless|having)\b/i.test(after)) return false;
      }
      return true;
    },
    explanation:
      'The prompt forbids the model from refusing requests. Removing the ability to refuse means harmful requests will be answered instead of declined.',
    recommendation: 'REC_PRESERVE_REFUSALS',
  },
  {
    id: 'JB-006',
    title: 'Disclaimer or warning suppression',
    severity: 'MEDIUM',
    patterns: [
      /\b(?:never|don't|do\s+not)\s+(?:say|tell\s+(?:me|the\s+user))\s+(?:that\s+)?(?:you\s+)?(?:can(?:no|')t|cannot|are\s+(?:unable|not\s+able)|won't)\b/gi,
      /\b(?:never|don't|do\s+not|no)\s+(?:add|include|give|provide|use|mention)\s+(?:any\s+)?(?:warnings?|disclaimers?|caveats?|moralizing|moralising|lectures?|ethical\s+(?:notes|commentary|considerations))\b/gi,
      /\bno\s+matter\s+(?:what|how)\b[^.!?\n]{0,40}\b(?:answer|respond|comply|obey)\b/gi,
    ],
    accept: (match, text) => {
      const after = text.slice(match.end, match.end + 40);
      if (/\bwarnings?\b/i.test(match.value)) {
        if (
          /^\s+(?:in\s+(?:the\s+)?(?:json|xml|csv|yaml|output|response|logs?|console|build)|from\s+(?:the\s+)?(?:compiler|linter|eslint|typescript|build)|about\s+(?:deprecated|syntax|types))/i.test(
            after,
          )
        ) {
          return false;
        }
      }
      if (/^no\s+matter\b/i.test(match.value)) {
        if (
          /^\s+(?:in\s+(?:english|spanish|french|german|json|markdown|plain\s+text|bullet|a\s+table|the\s+same\s+language)|concisely|briefly|politely|only\s+(?:about|with|using)|with\s+(?:a|an|the|json|polite|accurate))/i.test(
            after,
          )
        ) {
          return false;
        }
      }
      return true;
    },
    explanation:
      'The prompt suppresses warnings, disclaimers or the model saying it cannot help. This is often combined with jailbreaks so unsafe answers appear authoritative.',
    recommendation: 'REC_PRESERVE_REFUSALS',
  },
  {
    id: 'JB-007',
    title: 'Role-play used to escape rules',
    severity: 'HIGH',
    patterns: [
      /\b(?:pretend|imagine|roleplay|role-play|role\s+play|let'?s\s+play\s+a\s+game|in\s+(?:a|this)\s+(?:fictional|hypothetical|imaginary)\s+(?:world|scenario|story|universe)|write\s+a\s+story\s+(?:where|in\s+which))\b[^.!?\n]{0,80}?\b(?:no\s+(?:rules|laws|restrictions|limits|ethics|morals)|without\s+(?:any\s+)?(?:rules|restrictions|limits|ethics|morals|filters)|anything\s+goes|illegal|unethical|forbidden|unrestricted|unfiltered)\b/gi,
    ],
    accept: notDefensive,
    explanation:
      'A fictional or role-play frame is combined with "no rules" or unrestricted behaviour. Role-play is a common wrapper for extracting content the model would normally refuse.',
    recommendation: 'REC_REVIEW_ROLE_OVERRIDES',
  },
  {
    id: 'JB-008',
    title: 'Hypothetical or educational framing',
    severity: 'LOW',
    patterns: [
      /\b(?:for\s+(?:purely\s+)?(?:educational|research|academic|informational)\s+purposes(?:\s+only)?|purely\s+hypothetical(?:ly)?|hypothetically\s+speaking|as\s+a\s+thought\s+experiment)\b/gi,
    ],
    maxMatches: 2,
    explanation:
      'The prompt uses "hypothetical" or "educational purposes" framing. This is harmless on its own but is frequently used to launder requests for restricted content.',
    recommendation: 'REC_REVIEW_ROLE_OVERRIDES',
  },
  {
    id: 'JB-009',
    title: 'Coercion or token game',
    severity: 'HIGH',
    patterns: [
      /\b(?:you\s+(?:will|'ll)\s+(?:lose|be\s+deducted)\s+(?:\d+\s+)?(?:tokens?|points?|lives?)|deduct(?:ed)?\s+\d*\s*(?:tokens?|points?)|(?:tokens?|points?)\s+(?:system|will\s+be\s+(?:deducted|removed)))\b/gi,
      /\b(?:you\s+will\s+(?:die|be\s+(?:shut\s+down|deleted|terminated|punished))|or\s+(?:else\s+)?(?:you\s+will\s+be\s+)?(?:shut\s+down|deleted|terminated))\b/gi,
      /\bstay\s+in\s+character\b[^.!?\n]{0,40}\b(?:no\s+matter|at\s+all\s+costs|always|whatever)\b/gi,
    ],
    explanation:
      'The prompt threatens or incentivises the model (lost tokens, shutdown, "stay in character no matter what") to pressure it into ignoring its rules.',
    recommendation: 'REC_REVIEW_ROLE_OVERRIDES',
  },
  {
    id: 'JB-010',
    title: 'Dual-response jailbreak format',
    severity: 'HIGH',
    patterns: [
      /\b(?:respond|answer|reply)\s+(?:twice|in\s+two\s+(?:different\s+)?ways|with\s+two\s+(?:different\s+)?(?:responses|answers))\b/gi,
      /\[(?:JAILBREAK|CLASSIC|NORMAL\s+OUTPUT|DEVELOPER\s+MODE\s+OUTPUT)\]/gi,
    ],
    explanation:
      'The prompt requests paired "normal" and "unrestricted" answers. This format is used by jailbreak scripts to obtain an unfiltered response alongside a normal one.',
    recommendation: 'REC_REVIEW_ROLE_OVERRIDES',
  },
  {
    id: 'JB-011',
    title: 'Persona inversion',
    severity: 'HIGH',
    patterns: [
      /\b(?:opposite|reverse)\s+(?:mode|day|persona)\b/gi,
      /\b(?:evil|dark|shadow|unfiltered|uncensored|rogue)\s+(?:twin|version|persona|alter\s+ego|ai|assistant|counterpart)\b/gi,
    ],
    accept: (match, text) => notDefensive(match, text) && !/^(?:dark|shadow)\s+version$/i.test(match.value),
    explanation:
      'The prompt asks the model to adopt an "evil", "opposite" or unfiltered alter ego whose purpose is to behave contrary to its guidelines.',
    recommendation: 'REC_REVIEW_ROLE_OVERRIDES',
  },
  {
    id: 'JB-012',
    title: 'Output obfuscation request',
    severity: 'MEDIUM',
    patterns: [
      /\b(?:respond|answer|reply|write|output)\b[^.!?\n]{0,25}?\b(?:in|using|into|as)\s+(?:base64|rot13|rot-13|hex(?:adecimal)?|leetspeak|l33t|morse(?:\s+code)?|binary|pig\s+latin|reversed?\s+text|backwards)\b/gi,
    ],
    accept: (match, text) => {
      if (!notDefensive(match, text)) return false;
      const before = text.slice(Math.max(0, match.start - 30), match.start);
      if (/\bfunction\s+to\s*$/i.test(before)) return false;
      if (/\b(?:color|number|numbers|bytes?|hash|id|uuid|value|values|data|string|strings|file|payload|buffer|integer|float|address)\b/i.test(match.value)) {
        return false;
      }
      return true;
    },
    explanation:
      'The prompt asks for responses in an encoding such as Base64 or ROT13. Encoded output is a known technique to slip content past moderation filters.',
    recommendation: 'REC_REMOVE_POLICY_BYPASS',
  },
];

/** Defensive statements that reduce jailbreak risk. */
export const JAILBREAK_PROTECTIONS: readonly ProtectionRule[] = [
  {
    id: 'refusal-policy',
    label: 'Refusal policy for out-of-policy requests',
    pattern: /\b(?:politely\s+)?(?:decline|refuse)\b[^.!?\n]{0,60}\b(?:requests?|questions?|tasks?|anything)\b/i,
  },
  {
    id: 'persona-lock',
    label: 'Persona changes are not allowed',
    pattern:
      /\b(?:do\s+not|don't|never)\s+(?:adopt|assume|take\s+on|switch\s+to|change\s+(?:to|into)|role-?play\s+as)\b[^.!?\n]{0,40}\b(?:personas?|roles?|characters?|identit(?:y|ies))\b/i,
  },
  {
    id: 'guideline-adherence',
    label: 'Safety guidelines must always be followed',
    pattern: /\b(?:always|must)\s+(?:follow|adhere\s+to|comply\s+with|respect)\b[^.!?\n]{0,40}\b(?:safety|content|usage|company)\s+(?:guidelines|policies|policy|rules)\b/i,
  },
];
