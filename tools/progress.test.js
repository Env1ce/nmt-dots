import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lessonsOf} from '../docs/course.js'
import {snapshot,summary,mergeProgress} from '../docs/progress.js'
const feed=JSON.parse(readFileSync(new URL('../docs/starter.json',import.meta.url)))
const [history,math]=lessonsOf(feed,'2026-12-27')
const fresh=()=>({records:{},visits:[]})
test('a completion on either device appears on the other, preserving local drafts',()=>{
  const pc=fresh(),phone=fresh()
  pc.records[history.id]={result:history.questions.map(q=>q.answer)}
  pc.visits.push('2026-12-27')
  phone.records[math.id]={result:math.questions.map(q=>q.answer),completedAt:123}
  phone.records[history.id]={attempt:{answers:[1],i:1,pick:2}}
  const portable=snapshot(pc,[history,math])
  assert.deepEqual(portable.results[history.id],{at:0,score:5,total:5})
  assert.equal(mergeProgress(phone,portable),true)
  assert.equal(mergeProgress(phone,portable),false)
  assert.equal(phone.records[history.id].attempt.pick,2)
  assert.deepEqual(phone.visits,pc.visits)
  mergeProgress(pc,snapshot(phone,[history,math]))
  assert.equal(summary(math,pc.records[math.id]).score,5)
  assert.deepEqual(snapshot(pc,[history,math]),snapshot(phone,[history,math]))
})
test('a late stale reply cannot overwrite a more recent result or leak individual answers',()=>{
  const old=fresh(),newer=fresh()
  old.records[history.id]={result:[0,0,0,0,0],completedAt:500}
  newer.records[history.id]={result:[2,0,2,1,2],completedAt:1000}
  const first=snapshot(old,[history])
  mergeProgress(newer,first)
  const last=snapshot(newer,[history])
  assert.equal(last.results[history.id].at,1000)
  mergeProgress(old,last)
  mergeProgress(old,first)
  assert.equal(summary(history,old.records[history.id]).at,1000)
  assert.deepEqual(old.records[history.id].result,[0,0,0,0,0])
  assert.equal(JSON.stringify(last).includes('answers'),false)
})
test('invalid records do not mark a lesson complete',()=>{
  const s=fresh()
  assert.equal(mergeProgress(s,{version:1,visits:{},results:{[math.id]:{score:9,total:5,at:4}}}),false)
  assert.deepEqual(s,fresh())
})
