/** Everyday words that clearly belong to a skill. Only what was said counts, so each one is a word for the activity itself. */
export const skillWords: [RegExp, string][] = [
  [/\baccessibility\b/, "Accessibility"],
  [/\bresponsive (?:design|layout)|\bmobile (?:layout|version|design|view)\b/, "Responsive design"],
  [/\b(?:re)?design(?:ed|ing|s)?\b[^.]{0,40}\b(?:web ?site|home ?page|landing page|web page)\b|\bweb design\b/, "Web design"],
  [/\bbuil(?:t|ding|d)\b[^.]{0,40}\b(?:web ?site|web app)\b|\bweb development\b/, "Web development"],
  [/\bgraphic design\b|\bdesign(?:ed|ing)\b[^.]{0,30}\b(?:logo|poster|flyer|brochure)\b/, "Graphic design"],
  [/\b(?:user interface|ui|ux) design\b/, "Interface design"],
  [/\buser (?:research|interviews?|testing)\b/, "User research"],
  [/\bpublic speaking\b|\bgave a (?:talk|speech|presentation)\b|\bpresented (?:to|at|our|my|the)\b/, "Public speaking"],
  [/\bproject management\b|\bmanag(?:ed|ing) the project\b/, "Project management"],
  [/\bnegotiat(?:ed|ing|ion)\b/, "Negotiation"],
  [/\bmentor(?:ed|ing)\b/, "Mentoring"],
  [/\bdata analysis\b|\banaly[sz](?:ed|ing) (?:the |our |some )?(?:\w+ )?data\b/, "Data analysis"],
  [/\bcopywriting\b/, "Copywriting"],
  [/\bphotography\b/, "Photography"],
  [/\bvideo editing\b|\bedit(?:ed|ing) (?:a |the |my |our )?(?:\w+ )?videos?\b/, "Video editing"],
  [/\bpottery\b/, "Pottery"], [/\bwoodwork(?:ing)?\b/, "Woodworking"], [/\bcarpentry\b/, "Carpentry"],
  [/\bknitt(?:ed|ing)\b/, "Knitting"], [/\bcrochet(?:ed|ing)?\b/, "Crochet"], [/\bsewing\b|\bsewed\b/, "Sewing"],
  [/\bgardening\b/, "Gardening"], [/\bbaking\b|\bbaked\b/, "Baking"],
  [/\bfirst aid\b/, "First aid"], [/\bbookkeeping\b/, "Bookkeeping"], [/\bbudgeting\b/, "Budgeting"],
];
const strongWork = /\b(?:at work|for work|work project|my (?:boss|manager|colleagues?|coworkers?|co-workers?|team|job|employer)|our (?:clients?|customers?|company|team|office)|the (?:clients?|company|office|board|stakeholders?)|clients?|colleagues?|stakeholders?|customers?|company website|quarterly report|promotion|promoted|salary|work ?shop for staff|shareholders?|payroll|invoices?)\b/g;
const strongPersonal = /\b(?:my (?:mum|mom|mother|dad|father|sister|brother|son|daughter|kids?|children|wife|husband|partner|girlfriend|boyfriend|family|grand\w+|aunt|uncle|cousins?|niece|nephew|friends?|dog|cat|garden|kitchen|bedroom|birthday|health|church|marriage)|at home|the kids|holidays?|vacation|birthday|wedding|hik(?:e|ed|ing)|gym|marathon|park ?run|church|garden(?:ing)?|personal(?:ly)?|hobby)\b/g;
/** Where it belongs, when only one side is mentioned. "Both" when each is. */
export function areaOf(text: string): "Work" | "Personal" | "both" | "" {
  const said = text.toLowerCase();
  const [work, personal] = [said.match(strongWork)?.length ?? 0, said.match(strongPersonal)?.length ?? 0];
  return work && personal ? "both" : work ? "Work" : personal ? "Personal" : "";
}
