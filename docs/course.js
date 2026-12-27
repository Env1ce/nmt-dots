export const subjects = {
  history: 'Історія України',
  math: 'Математика',
  uk: 'Українська мова',
  en: 'Англійська мова'
}

export function validate(feed) {
  const require = (ok, path) => { if (!ok) throw new Error('Некоректні дані — ' + path) }
  const string = (v, max=3000) => typeof v === 'string' && v.trim() && v.length <= max
  const list = (v, min, max) => Array.isArray(v) && v.length >= min && v.length <= max
  require(feed?.version === 1 && list(feed.days, 1, 1000), 'version / days')
  let last = ''
  for (const day of feed.days) {
    require(/^\d{4}-\d\d-\d\d$/.test(day?.date) && day.date > last &&
      new Date(day.date).toISOString().startsWith(day.date), 'date')
    last = day.date
    const pending = new Set(Object.keys(subjects))
    require(list(day.lessons,4,4), last)
    for (const l of day.lessons) {
      const key = last + '/' + l?.subject
      require(pending.delete(l?.subject), key)
      require(string(l.title,90) && Number.isInteger(l.minutes) && l.minutes >= 1 && l.minutes <= 120, key + ' title/minutes')
      require(l.youtube === undefined || (typeof l.youtube === 'string' && /^[\w-]{11}$/.test(l.youtube)), key + ' youtube')
      require(list(l.sections, 1, 12) && l.sections.every(s=>string(s?.heading,120) && string(s.text)), key + ' sections')
      for(const s of l.sections) {
        if(s.photo!==undefined){
          require(string(s.photo,600) && /^https:\/\/(?:upload\.wikimedia\.org\/wikipedia\/commons\/|raw\.githubusercontent\.com\/Env1ce\/nmt-dots\/content\/media\/)[\w%,.()/-]+\.(jpg|png|webp|jpeg)$/i.test(s.photo) &&
            !s.photo.includes('..') && string(s.alt,300) && string(s.credit,240),key+' photo')
        }
      }
      if(l.guess!==undefined){
        const g=l.guess
        require(string(g?.prompt,300) && list(g.options,2,4) && g.options.every(o=>string(o,140)) &&
          Number.isInteger(g.answer) && g.answer>=0 && g.answer<g.options.length && string(g.why,600),key+' guess')
      }
      require(list(l.questions, 3, 20), key + ' questions')
      l.questions.forEach((q,i)=>{
        const at = key + ' #' + (i+1)
        require(string(q?.prompt) && string(q.explanation), at)
        if (q.type === 'choice') {
          require(list(q.options,2,6) && q.options.every(o=>string(o,400)) &&
            new Set(q.options.map(o=>o.trim())).size === q.options.length &&
            Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length, at)
        } else require(q.type === 'number' && Number.isFinite(q.answer), at)
      })
    }
  }
  return feed
}

export function lessonsOf(feed, today) {
  const active = feed.days.filter(d=>d.date <= today)
  return (active.length ? active : feed.days.slice(0,1)).reverse().flatMap(day =>
    day.lessons.map(l=>({...l,date:day.date,id:day.date+'-'+l.subject})))
}

export function decimal(input) {
  const s = input.trim().replace('−','-').replace(',','.')
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(s) && Number.isFinite(Number(s)) ? Number(s) : null
}
export const score = (lesson, answers) => lesson.questions.filter((q,i)=>q.answer === answers[i]).length
