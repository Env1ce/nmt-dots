import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {validate, lessonsOf, decimal, score} from '../docs/course.js'
const feed = JSON.parse(readFileSync(new URL('../docs/starter.json', import.meta.url)))
test('starter pack has four lessons and 20 solvable exercises',()=>{
  const lessons = lessonsOf(validate(feed),'2026-12-27')
  assert.equal(lessons.length,4)
  for(const l of lessons) assert.equal(score(l,l.questions.map(q=>q.answer)),5)
})
test('reject malformed updates',()=>{
  for (const change of [
    l=>l.subject='math',l=>l.youtube='https://bad.video/',
    l=>l.questions[1].answer=42,l=>l.questions[0].options=[],
    l=>l.questions[0].type='html',l=>l.sections=[],
    l=>l.minutes=-1,l=>l.title=' ',l=>l.questions[1].explanation=null,
    l=>l.guess.answer=100,l=>l.sections[0].photo='https://untrusted.example/file.jpg',
    l=>l.sections[0].alt='',l=>l.sections[0].credit=''
  ]){
    const bad=structuredClone(feed)
    change(bad.days[0].lessons[0])
    assert.throws(()=>validate(bad))
  }
})
test('date controls visibility, newest day first, stable identifiers',()=>{
  const update=structuredClone(feed)
  update.days.push(structuredClone(update.days[0]))
  assert.throws(()=>validate(update))
  update.days[1].date='2026-12-28'
  validate(update)
  const old=lessonsOf(update,'2026-12-27')
  const all=lessonsOf(update,'2026-12-28')
  assert.equal(all.length,8)
  assert.deepEqual(all.slice(4),old)
  assert.equal(new Set(all.map(l=>l.id)).size,8)
})
test('numeric answers accept local decimal notation and negatives',()=>{
  for (const raw of ['0,5','0.5',' .5 ']) assert.equal(decimal(raw),0.5)
  assert.equal(decimal('−4'),-4)
  for (const raw of ['',' ','1/2','0.5.0','0x10','1e10']) assert.equal(decimal(raw),null)
})
