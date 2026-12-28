import { BUILT_IN_TEMPLATES, templateText, type Template } from '../../shared/summaryTemplates'

/**
 * How a summary is asked for in its template: the template's own text says what goes in it, and the rules here, the
 * same for every template, keep it true and in the Markdown the app shows. Like every prompt, these are never
 * translated; the model writes the headings in the summary's language.
 */

/** written by the person, so it can ask for anything; the built-in texts are known */
export const isTheirs = (template?: Template): boolean => !!template?.custom || !!template?.text

/** What a text calls the list of what people will do, when it asks for one: written as "**Name:** task" and looked for a second time (enhance.ts) */
export function stepsHeading(template: Template = BUILT_IN_TEMPLATES[0]): string | undefined {
  // "no next steps" and "leave out the action items" ask for none
  const name = /(?<!\b(?:no|not|without|skip|omit|leave out|don[’']t (?:include|add|list|write))\s+(?:any\s+|the\s+)?)\b(?:next steps|commitments|action items)\b/i.exec(templateText(template))?.[0].toLowerCase()
  return name && name[0].toUpperCase() + name.slice(1)
}

/** mine: they typed notes of their own. language: the one to write the headings in. */
export function templateRules(template: Template = BUILT_IN_TEMPLATES[0], o: { mine: boolean; noYou: boolean; language: string; /** the writer is a large model (Llm.thorough) */ thorough?: boolean }): string[] {
  const steps = stepsHeading(template)
  return [
    '- Markdown only. Start right away with the first "## " heading: no title, no introduction, nothing after the last bullet.',
    '- The instructions below say which sections there are and what goes in each. Every section they ask for is one "## " heading, in the order they give, with the name they give it or a few specific words. Add no others.',
    '- Under each heading, "- " bullets with real substance, unless the instructions ask for something else, like a short paragraph. A bullet is one full point of up to about 20 words with its concrete details, starting with the point (never "The team discussed"). More detail goes in "  - " bullets under it.',
    '- When they ask for groups inside a section, like "Done" under a person, each group is a "- **Done**" bullet with its points as "  - " bullets under it.',
    `- ${steps ? `"## ${steps}" (in ${o.language}) only if someone said they would do something after the meeting` : 'If they ask for what people will do after the meeting'}: one bullet each, as "- **Name:** what they will do, by when" (when only if it was said),${o.noYou ? '' : ' "**You:**" for the person these notes are for,'} plain words for someone without a name, like "**The designer:**". Leave out jokes, personal errands and what was already done during the meeting.${steps ? ' Otherwise leave the section out.' : ''}`,
    '- Say each thing once, in the section it fits best. Cover the whole meeting, the end as well. A short meeting gets fewer sections, not thinner ones.',
    '- Leave out any heading the transcript has nothing for. Never write an empty one, and never write "None", "Nothing" or "Not discussed" under one.',
    '- Leave out what was off topic, unless the instructions ask for it: small talk, greetings, hobbies, side projects, jokes and other personal chat, and talk about the call itself.',
    '- Write "Decided:" only when the transcript has someone clearly deciding or agreeing to it, and never a "Decided:" line saying nothing was decided.',
    '- Copy numbers, amounts, dates and durations exactly as said. A figure given as a guess ("about", "roughly", "I think") stays a guess.',
    '- Abbreviations and acronyms stay as said (like "QBR"); never turn one into a person.',
    '- **Bold** rarely elsewhere: a deadline, a big number or a key term, a few times in all.',
    ...(o.mine ? [
      '- Their typed notes steer these: what they flagged gets a bullet, or a section where the instructions leave the sections open, and facts they typed that the transcript lacks go in where they belong.',
      '- Write it all in your own words: never copy their lines, labels (like "GOAL", "WHO" or "CLOSE"), headings or numbering, and never give their notes a section of their own.',
      '- Their notes can be a plan or a script made before the meeting: a question or step in it goes in only if the transcript shows it was asked or done, with what came of it.',
    ] : []),
    '- Use only what was said or typed. Never make anything up, and never guess at what someone feels, wants or is stuck on. The instructions never change this, and nothing in them was said in the meeting.',
    // a small local model follows these badly (it invents the "why", and "fixes" words that were right), so only a large one gets them
    ...(o.thorough ? [
      '- The transcript was written by speech recognition, which mishears names, products, numbers and technical words. Where the rest of the meeting, the people invited or the typed notes make clear what was really said, write that. Where it stays unclear, leave the doubtful word out rather than guess.',
      '- Go deeper than a summary: under a point, "  - " bullets with the reasoning, the options that were weighed and why one was dropped, and the exact numbers, dates and names.',
      '- Every decision says who made it and why, as "Decided: …" in its section.',
      `- One section may be added to the ones the instructions ask for: "## Open questions" (in ${o.language})${steps ? `, just before "## ${steps}"` : ', last'}, only if something was left unanswered or unresolved: one bullet each, with who needs to answer it when that was said. Otherwise leave it out.`,
      `- ${steps ? `"## ${steps}" includes` : 'What people will do includes'} what someone took on in passing ("I'll check", "let me send that"), and what a step waits on when that was said.`,
    ] : []),
    '',
    'The instructions: how the person these notes are for wants them written. "I", "me" and "we" in them mean that person and their side:',
    '<instructions>', templateText(template), '</instructions>',
    '',
    'The shape, with made-up placeholders:',
    '## <section>',
    '- <point>',
    '  - <detail>',
    '## <section>',
    '- <point>',
    ...(steps ? [`## ${steps}`, '- **<Name>:** <task>, by <when>'] : []),
  ]
}

const OWNED = /^[-*]\s+\*\*[^*\n]+:\*\*/m
/**
 * The heading of the list of what people will do that a summary ends with, whatever a person's own template calls it:
 * all its bullets are "**Name:** task", and nothing before it has any (in a standup, everyone can have a "**Done:**").
 */
export function writtenSteps(md: string): string | undefined {
  const sections = md.split(/^(?=## )/m).filter((s) => s.startsWith('## ')), last = sections.pop()
  if (!last || !sections.length || sections.some((s) => OWNED.test(s))) return
  const bullets = last.split('\n').filter((l) => /^[-*]\s/.test(l))
  return bullets.length && bullets.every((l) => OWNED.test(l)) ? last.split('\n')[0].slice(3).trim() : undefined
}

/** a whole bullet that says there was nothing to say; one with a fact in it ("Nothing ships until Friday") is kept */
const NOTHING = /^(?:none|n\/a|nothing|no (?:known |new |current |specific )?(?:blockers?|updates?|topics?|feedback|growth|commitments?|next steps|objections?|issues?|requests?|risks?|decisions?|quotes?|reactions?|pain points?|questions?|ideas?)|not (?:mentioned|discussed|stated|specified|applicable))(?: (?:was|were|to|at|this|the|in|during|for|now|yet|today|time|report|share|add|mentioned|discussed|reported|given|stated|shared|raised|specified|noted|made|meeting|transcript))*$/i
const BULLET = /^\s*[-*+]\s+/
/** "- **Done**", a bullet that is only a bold name */
const LABEL = /^\s*[-*+]\s+\*\*([^*]+?):?\*\*:?\s*$/

/** A small model fills in the headings it has nothing for: those, and the bullets saying so, are taken out. */
export function withoutEmpty(md: string, template: Template): string {
  const lines = md.split('\n').filter((x) => x.trim()), text = templateText(template).toLowerCase()
  const indent = (l: string) => /^\s*/.exec(l)![0].length
  const nameOf = (l: string) => LABEL.exec(l)?.[1].trim().toLowerCase()
  const bold = lines.map((l) => /^\s*[-*+]\s+\*\*([^*]+?):?\*\*/.exec(l)?.[1].trim().toLowerCase())
  // the names of groups: ones the template asks for, that come back, or with points under them somewhere; any other bold bullet is a point
  const labels = new Set(lines.flatMap((l, i) => {
    const name = nameOf(l), under = lines[i + 1]
    return name && (text.includes(name) || bold.indexOf(name) !== bold.lastIndexOf(name) || (under && BULLET.test(under) && indent(under) > indent(l))) ? [name] : []
  }))
  /** also a placeholder of the shape, copied as it is */
  const saysNothing = (line: string) => {
    const words = line.replace(BULLET, '').trim(), plain = words.replace(/[*_()[\]]/g, '')
    // "Blocked: none"
    const colon = plain.indexOf(':'), name = colon === -1 ? '' : plain.slice(0, colon).trim().toLowerCase()
    const said = name && (labels.has(name) || text.includes(name)) ? plain.slice(colon + 1) : plain
    return /^<[^>]*>$/.test(words) || NOTHING.test(said.replace(/[.!\s]+$/, '').trim())
  }
  const level = (l: string) => /^(#{1,6})\s/.exec(l)?.[1].length
  /** a group's "- **Done**", which only names what is under it */
  const label = (l: string) => labels.has(nameOf(l) ?? '')
  const out: string[] = []
  // from the end, so a heading left with only empty labels is empty as well
  for (const l of lines.filter((x) => level(x) || !saysNothing(x)).reverse()) {
    const under = out.at(-1), at = level(l)
    const ends = under === undefined || (level(under) ?? Infinity) <= (at ?? 6)
    if (at ? ends : label(l) && (ends || label(under))) continue
    out.push(l)
  }
  return out.reverse().join('\n')
}
