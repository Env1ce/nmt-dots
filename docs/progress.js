import {score} from './course.js'

export function newer(item,old) {
  return !old || item.at>old.at || (item.at===old.at && item.score>old.score)
}

export function summary(lesson,record) {
  const local=record.result && {at:record.completedAt||0, score:score(lesson,record.result), total:lesson.questions.length}
  return record.synced && newer(record.synced,local) ? record.synced : local
}

// Keep answers and unfinished attempts local. Unknown lessons are retained by the server.
export function snapshot(state,lessons) {
  const results={}
  for(const lesson of lessons) {
    const item=summary(lesson,state.records[lesson.id]||{})
    if(item) results[lesson.id]=item
  }
  return {version:1,results,visits:Object.fromEntries(state.visits.map(day=>[day,true]))}
}

export function mergeProgress(state,data) {
  if(data?.version!==1 || !data.results || !data.visits) throw Error('Invalid progress')
  let changed=false
  for(const [id,item] of Object.entries(data.results)) {
    if(!/^\d{4}-\d\d-\d\d-(history|math|en|uk)$/.test(id) ||
       ![item?.at,item?.score,item?.total].every(Number.isSafeInteger) ||
       item.at<0 || item.total<3 || item.total>20 || item.score<0 || item.score>item.total) continue
    const r=state.records[id] ||= {}
    if(newer(item,r.synced)){
      r.synced={at:item.at,score:item.score,total:item.total}
      changed=true
    }
  }
  for(const day of Object.keys(data.visits)) {
    if(/^\d{4}-\d\d-\d\d$/.test(day) && !state.visits.includes(day)){
      state.visits.push(day)
      changed=true
    }
  }
  return changed
}
