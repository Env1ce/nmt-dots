import { subjects, validate, lessonsOf, decimal, score } from './course.js'
import { snapshot, summary, mergeProgress } from './progress.js'

const $ = sel => document.querySelector(sel)
const main = $('main')
const safe = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const icon = name => `<svg aria-hidden="true" class="icon" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><use href="assets/icons.svg#${name}"/></svg>`
const repo='https://github.com/Env1ce/nmt-dots'
const endpoint='https://raw.githubusercontent.com/Env1ce/nmt-dots/content/lessons.json'
const key='nmt-dots-v1:'
const read = (name, fallback) => {
  try { return JSON.parse(localStorage.getItem(key+name)) ?? fallback } catch { return fallback }
}
let timer
function notice(message) {
  clearTimeout(timer)
  $('#notice').textContent = message
  timer=setTimeout(()=>$('#notice').textContent='', 3400)
}
function store(name, data) {
  try { localStorage.setItem(key+name, JSON.stringify(data)) }
  catch { notice('Бракує місця для збереження. Дані доступні до закриття сторінки.') }
}

const dateKey = (d=new Date())=>d.toLocaleDateString('sv-SE',{timeZone:'Europe/Kyiv'})
const pretty = date => {
  const label = new Date(date+'T12:00Z').toLocaleDateString('uk-UA',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Kyiv'})
  return label[0].toUpperCase()+label.slice(1)
}
const plural = (n,words) => words[new Intl.PluralRules('uk').select(n)] || words.many
const daysLabel = n => n+' '+plural(n,{one:'день',few:'дні',many:'днів'})
const tasksLabel = n => n+' '+plural(n,{one:'завдання',few:'завдання',many:'завдань'})
const state = read('progress',{records:{},stars:[],visits:[]})
const save = ()=>store('progress',state)
let nativePort, reminder
const android=location.hostname==='appassets.androidplatform.net'
const desktop=location.hostname==='nmt.local' && !!window.chrome?.webview
let sending=false, resend=false, timeout, progressError=false
function syncLabel() {
  const last=read('lastProgress',0)
  if(sending) return 'Звіряємо результати…'
  if(progressError) return 'Немає зв’язку. Дані збережені на пристрої, спробуємо ще раз.'
  return last?'Синхронізовано '+new Date(last).toLocaleString('uk-UA'):'Очікуємо підключення'
}
function statusLabel(){
  if($('#syncLabel')) $('#syncLabel').textContent=syncLabel()
  if($('#syncNow')) $('#syncNow').disabled=sending
}
function exchange(){
  if(!all || (!desktop && !nativePort))return
  if(sending){resend=true;return}
  sending=true
  statusLabel()
  const msg='sync:'+JSON.stringify(snapshot(state,all))
  clearTimeout(timeout)
  timeout=setTimeout(()=>receive('offline'),65000)
  if(desktop) window.chrome.webview.postMessage(msg)
  else nativePort.postMessage(msg)
}
function receive(text){
  clearTimeout(timeout)
  sending=false
  try{
    const changed=mergeProgress(state,JSON.parse(text))
    progressError=false
    store('lastProgress',Date.now())
    if(changed){
      save()
      if(state.visits.includes(dateKey()) && reminder?.day!==dateKey()) nativePort?.postMessage('done')
      if(['home','stats'].includes(screen)) render()
      if(screen==='library'){header();$('#list').innerHTML=results()}
    }
  }catch{progressError=true}
  statusLabel()
  if(resend){resend=false;exchange()}
}
if(desktop) window.chrome.webview.addEventListener('message',e=>{
  if(typeof e.data==='string' && e.data.startsWith('progress:')) receive(e.data.slice(9))
})
if(android) addEventListener('message',event=>{
  if(event.data!=='nmt-native'||!event.ports.length||event.source) return
  nativePort=event.ports[0]
  nativePort.onmessage=msg=>{
    if(msg.data.startsWith('progress:')){receive(msg.data.slice(9));return}
    const [minutes,enabled,day]=msg.data.split(',')
    reminder={minutes:Number(minutes),allowed:enabled==='true',day}
    if(day!==dateKey() && state.visits.includes(dateKey())) nativePort.postMessage('done')
    if(screen==='settings') render()
  }
  exchange()
})
const record = l=>state.records[l.id] ||= {}
const outcome=l=>summary(l,record(l))
const done = l=>!!outcome(l)
const points=l=>outcome(l).score+'/'+outcome(l).total
const saved = l=>state.stars.includes(l.id)
const ongoing = l=>!!record(l).attempt
function streak() {
  let d = new Date(dateKey()+'T12:00Z')
  let n=0
  const back=()=>d.setUTCDate(d.getUTCDate()-1)
  if (!state.visits.includes(dateKey(d))) back()
  while (state.visits.includes(dateKey(d))) { n++; back() }
  return n
}

let feed, all, today, current, screen, fetching=false, offline=false, install, lastCheck=0
let filter='all', query='', onlySaved=false, draft=null
const pages = {home:['House','Сьогодні'], library:['LibraryBig','Бібліотека'], stats:['ChartNoAxesColumn','Прогрес']}
function header() {
  const active = current ? (read('from', 'home') || 'home') : screen
  $('header').innerHTML = `<div class="wrap top">
    <a class="brand" href="#home"><img width="40" height="38" src="assets/mark.svg" alt="">Мій НМТ</a>
    <nav aria-label="Розділи">${Object.entries(pages).map(([url,[glyph,name]])=>
      `<a href="#${url}" ${url===active?'aria-current="page"':''}>${icon(glyph)}${name}</a>`).join('')}</nav>
    <div class="tools"><a class="streak" href="#stats" title="Серія днів навчання">${icon('Flame')}${daysLabel(streak())}</a>
    <a class="gear ${screen==='settings'?'on':''}" href="#settings" aria-label="Налаштування">${icon('Settings')}</a></div>
  </div>`
}
function star(l) {
  return `<button class="star" data-star="${l.id}" aria-label="${saved(l)?'Прибрати із закладок':'Зберегти урок'}" aria-pressed="${saved(l)}">${icon('Bookmark')}</button>`
}
function cards(list) {
  return list.map(l=>`<article class="card ${l.subject}">
    <a href="#lesson/${l.id}">
      <div class="cover"><div></div></div>
      <div class="brief">
        <span class="subject">${subjects[l.subject]}</span>
        <h3>${safe(l.title)}</h3>
        <div class="meta">${icon('Clock3')}${l.minutes} хв <i></i> ${icon('ListChecks')}${tasksLabel(l.questions.length)}</div>
        ${done(l)?`<small>${icon('CircleCheck')}Пройдено · ${points(l)}</small>`:ongoing(l)?'<small>У процесі</small>':''}
      </div>
    </a>${star(l)}
  </article>`).join('')
}
const progress = (value,max)=>`<progress aria-label="Виконано" value="${value}" max="${max}"></progress>`
function home() {
  const count=today.filter(done).length
  const next=today.find(l=>ongoing(l)&&!done(l)) || today.find(l=>!done(l)) || today.find(ongoing)
  const url = !next ? 'stats' : (ongoing(next)?'quiz/':'lesson/')+next.id
  const minutes = today.reduce((n,l)=>n+l.minutes,0)
  return `<section class="hero">
    <div class="date">${icon('CalendarDays')}${pretty(dateKey())}</div>
    <h1>${count===4?'План виконано!':'План на сьогодні'}</h1>
    <div class="goal">
      <div><strong>${count} з 4 уроків</strong><span>${icon('Clock3')}${minutes} хв</span></div>
      ${progress(count,4)}
    </div>
    <a class="action" href="#${url}">${!next?'Мій прогрес':count||ongoing(next)?'Продовжити':'Почати навчання'}${icon('ArrowRight')}</a>
  </section>
  <div class="between title"><h2>Мої уроки</h2>
    <a class="link" href="#library">Усі уроки ${icon('ArrowRight')}</a></div>
  <section class="grid">${cards(today)}</section>`
}
function results() {
  const list=all.filter(l=>(filter==='all'||l.subject===filter) && (!onlySaved || saved(l)) &&
    (l.title+' '+subjects[l.subject]).toLowerCase().includes(query.toLowerCase().trim()))
  const dates = [...new Set(list.map(l=>l.date))]
  return dates.map(date=>`<h3 class="group">${pretty(date)} ${date.slice(0,4)}</h3>
    <div class="grid">${cards(list.filter(l=>l.date===date))}</div>`).join('') ||
    `<p class="panel">${onlySaved?'Збережені уроки з’являться тут. Скористайся закладкою на обкладинці уроку.':'За цим запитом уроків немає.'}</p>`
}
function library() {
  return `<h1>Бібліотека</h1>
    <div class="filters">
      <label class="find">${icon('Search')}<input type="search" placeholder="Знайти урок" aria-label="Пошук уроків" value="${safe(query)}"></label>
      <select aria-label="Предмет">${Object.entries({all:'Усі предмети',...subjects}).map(([id,name])=>`<option value="${id}" ${filter===id?'selected':''}>${name}</option>`).join('')}</select>
      <button class="outline" id="saved" aria-pressed="${onlySaved}">${icon('Bookmark')}Збережені</button>
    </div>
    <div id="list">${results()}</div>`
}
function stats() {
  const finished=all.filter(done)
  const total=finished.reduce((n,l)=>n+outcome(l).total,0)
  const right=finished.reduce((n,l)=>n+outcome(l).score,0)
  return `<h1>Мій прогрес</h1>
    <section class="panel numbers"><div><b>${finished.length}/${all.length}</b>Уроки</div><div><b>${total?Math.round(right*100/total)+'%':'—'}</b>Точність</div><div><b>${daysLabel(streak())}</b>Серія</div></section>
    <h2>За предметами</h2>
    <section class="panel">${Object.entries(subjects).map(([id,name])=>{
      const lessons=all.filter(l=>l.subject===id)
      const n=lessons.filter(done).length
      return `<div class="row"><div class="between"><strong>${name}</strong>${n} з ${lessons.length}</div>${progress(n,lessons.length)}</div>`
    }).join('')}</section>
    <p class="sub">Точність враховує останню завершену спробу кожного уроку. Заверши хоча б один тест за день, щоб продовжити серію.</p>
    ${finished.length?`<h2>Результати тестів</h2><section class="panel">${finished.map(l=>`<a class="between resultlink" href="#result/${l.id}">${safe(l.title)}<span>${points(l)} ${icon('ChevronRight')}</span></a>`).join('')}</section>`:'<a class="action" href="#home">До уроків</a>'}`
}
function reminderSettings(){
  if(!reminder) return ''
  return `<section class="panel">
    <h2>Нагадування</h2>
    <p>Щодня з 09:00 до 22:00 за Києвом. Після першого завершеного тесту на телефоні або синхронізації результату з ПК — тиша до завтра.</p>
    <label>Повторювати <select id="interval">${[15,30,60,0].map(n=>`<option value="${n}" ${n===reminder.minutes?'selected':''}>${n?'кожні '+n+' хв':'Вимкнено'}</option>`).join('')}</select></label>
    <p>${!reminder.allowed?'Сповіщення заборонені в Android.':!reminder.minutes?'Нагадування вимкнено.':reminder.day===dateKey()?'Сьогодні вже виконано. Наступне нагадування завтра.':'Нагадування активні. Android може затримувати сповіщення.'}</p>
    <button class="outline" data-native="${reminder.allowed?'test':'settings'}">${reminder.allowed?'Тестове сповіщення':'Дозволити в Android'}</button>
  </section>`
}
function settings() {
  const last=read('synced',0)
  return `<h1>Налаштування</h1>${reminderSettings()}
  ${android||desktop?`<section class="panel"><h2>Прогрес на пристроях</h2>
    <p>Синхронізуємо бали й дні занять через приватний репозиторій GitHub. Відповіді й незавершені тести залишаються на цьому пристрої.</p>
    <p class="sub" id="syncLabel" role="status">${syncLabel()}</p>
    <button class="outline" id="syncNow" ${sending?'disabled':''}>${icon('RefreshCw')}Синхронізувати</button>
    </section>`:''}
  <section class="panel">
    <h2>Матеріали з GitHub</h2>
    <p>Останній набір уроків · ${today[0].date.split('-').reverse().join('.')}</p>
    <p class="sub">${offline?'Не вдалося оновити матеріали. Доступні збережені уроки.':last?'Оновлено '+new Date(last).toLocaleString('uk-UA'):'Доступний стартовий набір.'}</p>
    <button id="refresh" class="action" ${fetching?'disabled':''}>${icon('RefreshCw')}${fetching?'Перевіряємо…':'Оновити уроки'}</button>
    <p><a class="link" href="${repo}/tree/content" target="_blank" rel="noopener">Джерело уроків ${icon('ExternalLink')}</a></p>
  </section>
  ${android||desktop?'':`<section class="panel"><h2>Установити на телефон</h2>
    ${install?'<button class="action" id="install">Установити</button>':''}
    <p><b>iPhone</b> · У Safari відкрий меню «Поширити» й вибери «На початковий екран».</p>
    <p><b>Android</b> · У меню Chrome вибери «Додати на головний екран» або «Установити застосунок».</p>
    <p class="sub">Прогрес і закладки зберігаються в цьому браузері на пристрої. Після першого завантаження можна читати й виконувати тести офлайн. Для відео й нових уроків потрібен інтернет.</p>
  </section>`}`
}
function back(l) {
  const from=read('from', 'home')
  return `<div class="between back"><a href="#${from||'home'}">${icon('ArrowLeft')}${pages[from]?.[1]||'Сьогодні'}</a>${star(l)}</div>`
}
function lesson(l) {
  return `${back(l)}
    <article class="panel reading ${l.subject}"><div class="subject">${subjects[l.subject]} · ${l.minutes} хв</div>
    <h1>${safe(l.title)}</h1>
    ${l.guess?`<section class="guess"><div class="subject">Перша здогадка · без оцінки</div>
      <h2>${safe(l.guess.prompt)}</h2>
      ${l.guess.options.map((o,i)=>`<button class="option" data-guess="${i}"><span>${'АБВГ'[i]}</span>${safe(o)}</button>`).join('')}
      <div role="status"></div></section>`:''}
    ${l.youtube?`<details><summary>${icon('CirclePlay')}Переглянути відеоурок ${icon('ChevronDown')}</summary>
      <div id="video"></div><a class="link" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=${l.youtube}">Відкрити на YouTube ${icon('ExternalLink')}</a></details>`:''}
    ${l.sections.map(s=>`<h2>${safe(s.heading)}</h2>
      ${s.photo?`<figure><img loading="lazy" alt="${safe(s.alt)}" src="${safe(s.photo)}"><figcaption>${safe(s.credit)}</figcaption></figure>`:''}
      <p>${safe(s.text)}</p>`).join('')}
    <div class="bottom"><a class="action" href="#quiz/${l.id}">${ongoing(l)?'Продовжити тест':done(l)?'Повторити тест':'Перейти до тесту'} ${icon('ArrowRight')}</a>
    ${done(l)?`<a class="link" href="#result/${l.id}">Результат</a>`:tasksLabel(l.questions.length)}</div></article>`
}
const answerText=(q,a)=>safe(q.type==='number'?String(a).replace('.',','):q.options[a])
function quiz(l) {
  const r=record(l)
  const a=r.attempt ||= {i:0,answers:[]}
  const q=l.questions[a.i], v=a.answers[a.i], checked=v!==undefined
  if(!checked) draft=q.type==='number'?decimal(a.raw??''):a.pick??null
  state.activeQuiz=l.id
  save()
  const correct=v===q.answer
  return `<a class="back" href="#lesson/${l.id}">${icon('ArrowLeft')}До конспекту</a>
  <article class="panel quiz ${l.subject}">
    <div class="between"><b class="subject">${subjects[l.subject]}</b>${a.i+1} з ${l.questions.length}</div>
    ${progress(a.answers.length,l.questions.length)}
    <h2>${safe(q.prompt)}</h2>
    <form>
    ${q.type==='choice'?q.options.map((o,i)=>`<button type="button" data-pick="${i}" aria-pressed="${i===(checked?v:draft)}"
      class="option ${checked?(i===q.answer?'right':i===v?'wrong':''):''}" ${checked?'disabled':''}>
      <span>${'АБВГДЕ'[i]}</span>${safe(o)}${checked && (i===q.answer||i===v)?icon(i===q.answer?'Check':'X'):''}</button>`).join(''):
      `<label>Числова відповідь<input id="number" type="text" placeholder="Введи число" autocomplete="off" maxlength="32" value="${checked?answerText(q,v):safe(a.raw??'')}" ${checked?'disabled':''}></label>`}
    ${checked?`<section class="feedback ${correct?'right':'wrong'}" role="status">
      <b>${correct?'Правильно!':'Правильна відповідь — '+answerText(q,q.answer)}</b>
      <p>${safe(q.explanation)}</p></section>`:''}
    <button class="action" type="submit" ${!checked&&draft===null?'disabled':''}>${!checked?'Перевірити':a.i+1===l.questions.length?'До результатів':'Далі'}${icon('ArrowRight')}</button>
    </form>
  </article>`
}
function result(l) {
  const answers=record(l).result
  const item=outcome(l)
  const n=item.score
  const next=today.find(x=>!done(x))
  return `${back(l)}<section class="panel summary">
    <div class="trophy">${icon('Trophy')}</div><h1>${n} з ${item.total} правильно</h1>
    <p>${safe(l.title)}</p>
    <div class="actions"><a href="#${next?'lesson/'+next.id:'stats'}" class="action">${next?'Наступний урок':'Мій прогрес'} ${icon('ArrowRight')}</a>
    <a class="outline" href="#quiz/${l.id}">${icon('RotateCcw')}Повторити</a></div>
    </section>
    ${item===record(l).synced?'<p>Результат з іншого пристрою. Детальний розбір збережено там, де ти пройшов тест.</p>':''}
    ${answers?`<h2>Розбір відповідей${item===record(l).synced?' на цьому пристрої':''}</h2>
    ${l.questions.map((q,i)=>`<section class="panel review"><b>${i+1}. ${safe(q.prompt)}</b><p class="${q.answer===answers[i]?'good':'bad'}">Твоя відповідь — ${answerText(q,answers[i])}</p>
    ${q.answer===answers[i]?'':`<p class="good">Правильна відповідь — ${answerText(q,q.answer)}</p>`}
    <p>${safe(q.explanation)}</p></section>`).join('')}`:''}`
}

function render(top=false) {
  all=lessonsOf(feed,dateKey())
  today=all.slice(0,4)
  const [page,id]=location.hash.slice(1).split('/')
  if(!page || page==='resume'){
    const active=all.find(l=>l.id===state.activeQuiz && ongoing(l))
    history.replaceState(null,'',active?'#quiz/'+active.id:'#home')
    render(top)
    return
  }
  if(page==='practice'){
    const next=all.find(ongoing)||today.find(l=>!done(l))||today[0]
    history.replaceState(null,'','#'+(ongoing(next)?'quiz/':'lesson/')+next.id)
    render(true)
    return
  }
  current=['lesson','quiz','result'].includes(page) && all.find(l=>l.id===id)
  screen=current || Object.hasOwn(pages,page) || page==='settings' ? page : 'home'
  if (screen==='result' && !done(current)) screen='lesson'
  if(screen!=='quiz' && state.activeQuiz){delete state.activeQuiz;save()}
  if (Object.hasOwn(pages,screen)) store('from',screen)
  header()
  draft=null
  main.className=['home','library'].includes(screen)?'wrap':'narrow'
  main.innerHTML={home,library,stats,settings,lesson,quiz,result}[screen](current)
  if (screen==='lesson' && $('details')) {
    $('details').ontoggle=e=>{
      if(e.target.isConnected) $('#video').innerHTML=e.target.open ? `<iframe title="Відеоурок" src="https://www.youtube-nocookie.com/embed/${current.youtube}?playsinline=1" allow="fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe>` : ''
    }
  }
  if (top) {
    scrollTo(0,0)
    main.animate([{opacity:0.6,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:190})
  }
}
main.addEventListener('change',e=>{
  if(e.target.id==='interval') nativePort?.postMessage(e.target.value)
})
main.addEventListener('input',e=>{
  if(e.target.id==='interval') return
  if(e.target.type==='search'){query=e.target.value; $('#list').innerHTML=results()}
  if(e.target.tagName==='SELECT'){filter=e.target.value; $('#list').innerHTML=results()}
  if(e.target.id==='number'){
    record(current).attempt.raw=e.target.value
    save()
    draft=decimal(e.target.value)
    $('form .action').disabled=draft===null
    e.target.setCustomValidity(draft===null?'Введи ціле число або десятковий дріб':'')
  }
})
main.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b) return
  if(b.id==='syncNow') exchange()
  if(b.dataset.native) nativePort?.postMessage(b.dataset.native)
  if(b.dataset.guess!==undefined){
    const g=current.guess
    const ok=Number(b.dataset.guess)===g.answer
    for(const el of main.querySelectorAll('[data-guess]')){
      el.disabled=true
      if(Number(el.dataset.guess)===g.answer) el.classList.add('right')
      else if(el===b) el.classList.add('wrong')
    }
    $('.guess [role="status"]').textContent=(ok?'Влучно! ':'Ось у чому річ. ')+g.why
  }
  if(b.id==='refresh') sync(true)
  if(b.id==='install') install?.prompt()
  if(b.id==='saved'){onlySaved=!onlySaved; render()}
  if(b.dataset.star){
    const id=b.dataset.star, exists=state.stars.includes(id)
    state.stars=exists?state.stars.filter(x=>x!==id):[...state.stars,id]
    save()
    b.setAttribute('aria-pressed',String(!exists))
    b.setAttribute('aria-label',exists?'Зберегти урок':'Прибрати із закладок')
    if(screen==='library' && onlySaved) $('#list').innerHTML=results()
    notice(exists?'Закладку видалено':'Урок збережено в бібліотеці')
  }
  if(b.dataset.pick!==undefined){
    draft=Number(b.dataset.pick)
    record(current).attempt.pick=draft
    save()
    document.querySelectorAll('.option').forEach(o=>o.setAttribute('aria-pressed',String(o===b)))
    $('form .action').disabled=false
  }
})
main.addEventListener('submit',e=>{
  e.preventDefault()
  const r=record(current), a=r.attempt
  if(!a) return
  if(a.answers.length===a.i){
    if(draft===null) return
    a.answers.push(draft)
    delete a.pick
    delete a.raw
    save()
    render()
    $('.feedback').scrollIntoView({block:'nearest'})
    $('form .action').focus()
  } else if(a.i+1===current.questions.length) {
    r.result=a.answers
    r.completedAt=Date.now()
    delete state.activeQuiz
    delete r.attempt
    if(!state.visits.includes(dateKey())) state.visits.push(dateKey())
    save()
    nativePort?.postMessage('done')
    exchange()
    location.replace('#result/'+current.id)
  } else {
    a.i++
    save()
    render(true)
  }
})

async function sync(manual=false) {
  if(fetching) return
  fetching=true
  lastCheck=Date.now()
  if(screen==='settings') render()
  try {
    const response=await fetch(endpoint+'?v='+Math.floor(lastCheck/60000),{cache:'no-store',signal:AbortSignal.timeout(12000)})
    if(!response.ok) throw Error('HTTP '+response.status)
    const update=validate(await response.json())
    if(feed && update.days.at(-1).date<feed.days.at(-1).date) throw Error('Old copy')
    const changed=!feed || JSON.stringify(update)!==JSON.stringify(feed)
    if(changed){
      feed=update
      store('lessons',feed)
      if (!current) render()
    }
    offline=false
    store('synced',Date.now())
    if(manual || changed) notice(changed?'Уроки оновлено':'Усі уроки актуальні')
  } catch {
    offline=true
    if(manual) notice('Не вдалося оновити. Збережені уроки доступні.')
  } finally {
    fetching=false
    if(screen==='settings') render()
  }
}

addEventListener('beforeinstallprompt',e=>{
  e.preventDefault()
  install=e
  if(screen==='settings') render()
})
addEventListener('appinstalled',()=>{install=null; if(screen==='settings') render()})
try {feed=validate(read('lessons',null))} catch {}
if(!feed) {
  try {feed=validate(await (await fetch('./starter.json')).json())} catch {}
}
if('serviceWorker' in navigator && !android && location.hostname!=='nmt.local') navigator.serviceWorker.register('./sw.js').catch(()=>notice('Офлайн-режим недоступний'))
if(feed) {render();exchange()}
if(feed) sync()
else await sync()
if(!feed) main.innerHTML='<p>Не вдалося завантажити уроки. Перевір інтернет і перезавантаж сторінку.</p>'
addEventListener('hashchange',()=>{if(feed) render(true)})
addEventListener('online',()=>{sync();exchange()})
if(android||desktop) setInterval(()=>{if(!document.hidden&&!sending)exchange()},90000)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden || !feed) return
  exchange()
  if(!current) render()
  if(Date.now()-lastCheck>300000) sync()
})
