export type SuggestedKind = 'Interest' | 'Intention' | 'Commitment' | 'Activity' | 'Achievement' | 'Reflection' | 'Learning'

// Checked in order: the first match wins.
const kindRules: [SuggestedKind, RegExp][] = [
  ['Achievement', /\b(won|achieved|accomplished|graduated|promoted|promotion|award|milestone|personal best|passed (my|the)|launched|shipped|finished my|completed my|proud)\b/i],
  ['Commitment', /\b(promised|committed|commit to|agreed to|signed up|deadline|due (on|by)|have to|need to|must)\b/i],
  ['Intention', /\b(want to|going to|plan to|planning to|hope to|intend|my goal|aim to|would like to|i'd like to|i’d like to|start doing)\b/i],
  ['Learning', /\b(learn(ed|t|ing)?|stud(y|ied|ying)|course|lesson|tutorial|workshop|practi[cs](e|ed|ing)|read about)\b/i],
  ['Interest', /\b(curious|interested in|fascinated|wonder(ing)? (about|if|how)|look into|explore)\b/i],
  ['Reflection', /\b(realis?z?ed|noticed|feel(ing)?|felt|grateful|thankful|looking back|thinking about|reminded me)\b/i],
  ['Activity', /\b(went|visited|met|walked|ran|cooked|made|played|watched|attended|spent|travell?ed)\b/i],
]
const workWords = /\b(work|team|client|meeting|project|manager|colleagues?|office|stakeholders?|sprint|release|presentation|interview|career|job)\b/i

/** Suggests entry details from simple word patterns. Runs in the browser; nothing is sent anywhere. */
export function suggestDetails(note: string): { title: string; kind?: SuggestedKind; area?: 'Work' } {
  const text = note.trim().replace(/\s+/g, ' ')
  const sentence = (text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text).replace(/[.!?]+$/, '') || text
  const short = sentence.length <= 60 ? sentence : `${sentence.slice(0, 60).replace(/\s+\S*$/, '')}…`
  return {
    title: short.charAt(0).toUpperCase() + short.slice(1),
    kind: kindRules.find(([, pattern]) => pattern.test(text))?.[0],
    area: workWords.test(text) ? 'Work' : undefined,
  }
}
