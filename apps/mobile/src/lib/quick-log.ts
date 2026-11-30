// Turns a typed or dictated sentence into stock changes, in English or Bulgarian:
//
//   "received 24 milk, damaged 3 apples"   → receive 24 milk; throw away 3 apples
//   "+10 bread, -2 eggs"                   → corrections after a count
//   "продадох 5 хляба и 2,5 кг банани"     → two sales
//
// Made for the keyboard's own microphone, so it needs no speech recognition of its own.

export type LogAction = 'receive' | 'sell' | 'damaged' | 'expired' | 'waste' | 'adjust'

export type LogLine = {
  raw: string
  // null: the sentence doesn't say what happened.
  action: LogAction | null
  // Positive, except for "adjust", where the sign is the direction.
  quantity: number
  // "500 g": a part of a kilogram or litre, not five hundred of them.
  grams: boolean
  // What is left without the verb, the number and the unit: the product to look for.
  query: string
}

// Longer phrases come first, so "out of date" wins over "out".
const VERBS: [LogAction, string[]][] = [
  ['expired', ['out of date', 'past date', 'expired', 'с изтекъл срок', 'изтекъл срок', 'изтекли', 'изтекъл', 'изтекла', 'изтекло']],
  ['damaged', ['damaged', 'broken', 'broke', 'spoiled', 'spoilt', 'rotten', 'crushed', 'повредени', 'повреден', 'повредена', 'повредено', 'счупени', 'счупен', 'счупена', 'счупено', 'счупих', 'развалени', 'развален', 'развалена', 'развалено', 'смачкани', 'смачкан', 'смачкана', 'смачкано']],
  ['waste', ['threw away', 'thrown away', 'threw out', 'binned', 'wasted', 'waste', 'изхвърлих', 'изхвърлени', 'изхвърлен', 'изхвърлена', 'изхвърлено', 'бракувах', 'бракувани', 'брак']],
  ['sell', ['sold', 'sell', 'sale', 'продадох', 'продадени', 'продаден', 'продадена', 'продадено', 'продажба']],
  ['receive', ['received', 'receive', 'delivered', 'delivery', 'arrived', 'got in', 'got', 'restocked', 'получих', 'получени', 'получен', 'получена', 'получено', 'доставени', 'доставено', 'доставка', 'дойдоха', 'дойде', 'заредих']],
]

const NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15,
  twenty: 20, thirty: 30, fifty: 50, hundred: 100, half: 0.5,
  едно: 1, един: 1, една: 1, две: 2, два: 2, три: 3, четири: 4, пет: 5, шест: 6, седем: 7, осем: 8, девет: 9, десет: 10,
  единадесет: 11, дванадесет: 12, петнадесет: 15, двадесет: 20, двайсет: 20, тридесет: 30, трийсет: 30, петдесет: 50, сто: 100, половин: 0.5,
}
const DOZEN = ['dozen', 'дузина', 'дузини']
const ONE = ['a', 'an']

const UNITS = /^(pcs?|pieces?|units?|packs?|kgs?|kilos?|kilograms?|grams?|gr?|l|lt|lit(?:er|re)s?|ml|бр|броя?|бройки|кг|кило|килограма?|г|гр|грама?|л|литър|литра|мл|пакета?)$/
const GRAMS = /^\s*(?:g|gr|grams?|ml|г|гр|грама?|мл)(?=\s|$)/
const FILLER = /^(of|the|some|more|less|and|x|от|на|по|още|[+-])$/

const normalize = (text: string) => text
  .toLowerCase()
  // Accents on Latin letters only: й must stay й.
  .normalize('NFD').replace(/([a-z])[̀-ͯ]+/g, '$1').normalize('NFC')
  .replace(/[−–—]/g, '-')
  .replace(/[“”„"'’!?]/g, ' ')
  .replace(/\.(?!\d)/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

function clauses(text: string): string[] {
  return text
    // "2,5" is a number and "10 бр." a unit: neither ends anything.
    .replace(/(\d),(?=\d)/g, '$1.')
    .replace(/([\s\d])(бр|кг|гр|г|л|мл|pcs|kg|g|l|ml)\.(?=\s|$)/gi, '$1$2 ')
    .split(/[,;\n]+|\.(?:\s+|$)|\s+(?:and|then|plus|и|после)\s+/i)
    .map((part) => part.trim())
    .filter(Boolean)
}

function parseClause(raw: string, inherited: LogAction | null): LogLine {
  let text = ` ${normalize(raw)} `
  let action: LogAction | null = null
  for (const [kind, words] of VERBS) {
    const found = words.find((word) => text.includes(` ${word} `))
    if (!found) continue
    action = kind
    text = text.replace(` ${found} `, ' ')
    break
  }

  // The first number, which may have a sign ("+10", "-2"), or a number in words.
  let quantity: number | null = null
  let sign = 0
  let grams = false
  const digits = /(^|\s)([+-]?)\s?(\d+(?:\.\d+)?)(?=\s|[a-zа-я])/.exec(text)
  if (digits) {
    quantity = Number(digits[3])
    sign = digits[2] === '-' ? -1 : digits[2] === '+' ? 1 : 0
    const rest = text.slice(digits.index + digits[0].length)
    grams = GRAMS.test(rest)
    text = `${text.slice(0, digits.index)} ${rest}`
  } else {
    const words = text.trim().split(' ')
    const dozen = words.findIndex((word) => DOZEN.includes(word))
    const index = words.findIndex((word) => word in NUMBERS)
    const one = words.findIndex((word) => ONE.includes(word))
    if (dozen !== -1) {
      quantity = 12 * (NUMBERS[words[dozen - 1]] ?? 1)
      words.splice(dozen - 1 in words && (words[dozen - 1] in NUMBERS || ONE.includes(words[dozen - 1])) ? dozen - 1 : dozen,
        words[dozen - 1] in NUMBERS || ONE.includes(words[dozen - 1]) ? 2 : 1)
    } else if (index !== -1) {
      quantity = NUMBERS[words[index]]
      words.splice(index, 1)
    } else if (one !== -1) {
      quantity = 1
      words.splice(one, 1)
    }
    text = words.filter((word) => !ONE.includes(word)).join(' ')
  }

  const query = text.trim().split(' ').filter((word) => word && !UNITS.test(word) && !FILLER.test(word)).join(' ')
  if (!action && sign !== 0) action = 'adjust'
  // "sold 5 bread and 2 kg bananas": the second part is also a sale.
  if (!action && quantity !== null) action = inherited
  if (query === '') action = null
  const amount = (quantity ?? 1) * (grams ? 0.001 : 1)
  return { raw, action, quantity: action === 'adjust' ? (sign || 1) * amount : amount, grams, query }
}

export function parseLog(text: string): LogLine[] {
  let last: LogAction | null = null
  return clauses(text).map((clause) => {
    const line = parseClause(clause, last === 'adjust' ? null : last)
    if (line.action) last = line.action
    return line
  })
}

// Without the usual endings, so "apples" finds "Apple" and "банани" finds "банан".
const stem = (word: string) => (word.length > 4 ? word.replace(/(es|s|ите|ата|ът|та|те|и|а|я)$/u, '') : word)

// How well the words describe a name: 0 is not at all.
function score(query: string, name: string): number {
  const wanted = normalize(query)
  const full = normalize(name)
  const parts = full.split(' ').map(stem)
  let total = full.includes(wanted) ? 4 : 0
  for (const word of wanted.split(' ').map(stem)) {
    if (word.length < 2) continue
    let best = 0
    for (const part of parts) {
      if (part === word) best = Math.max(best, 3)
      else if (word.length >= 3 && part.length >= 3 && (part.startsWith(word) || word.startsWith(part))) best = Math.max(best, 2)
      else if (word.length >= 4 && part.includes(word)) best = Math.max(best, 1)
    }
    total += best
  }
  return total
}

// The products that fit, the best first.
export function matches<Item extends { name: string; brand: string | null }>(query: string, products: Item[]): Item[] {
  return products
    .map((product) => ({ product, points: Math.max(score(query, product.name), score(query, `${product.brand ?? ''} ${product.name}`) - 1) }))
    .filter(({ points }) => points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 4)
    .map(({ product }) => product)
}
