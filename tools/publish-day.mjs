import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { validate } from '../docs/course.js'

const url = 'https://github.com/Env1ce/nmt-dots.git'
const [file, flag, ...rest] = process.argv.slice(2)
if (!file || (flag && flag !== '--push') || rest.length) {
  throw Error('node tools/publish-day.mjs day.json [--push]')
}
const parse = path => JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''))
const day = parse(file)
validate({version:1,days:[day]})
console.log('Формат перевірено.', day.date)
for (const {youtube} of day.lessons) {
  if (!youtube) continue
  const video = 'https://www.youtube.com/watch?v=' + youtube
  const response = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(video), {
    signal:AbortSignal.timeout(15000)
  })
  if (!response.ok) throw Error('Перевірте відео ' + video + ' HTTP ' + response.status)
  const info = await response.json()
  console.log(info.author_name, '—', info.title)
}
if (flag === '--push') {
  const today = new Date().toLocaleDateString('sv-SE', {timeZone:'Europe/Kyiv'})
  if(day.date !== today) throw Error('Дата публікації має бути '+today)
  const dir = mkdtempSync(join(tmpdir(),'nmt-publish-'))
  const git = (...args) => execFileSync('git',args,{cwd:dir,stdio:'inherit'})
  try {
    git('clone','--quiet','--single-branch','-b','content','--depth','1',url,'.')
    const path = join(dir,'lessons.json')
    const feed = validate(parse(path))
    if (feed.days.some(d=>d.date===day.date)) {
      console.log('Цей день уже опубліковано. Змін немає.')
    } else {
      feed.days.push(day)
      validate(feed)
      writeFileSync(path,JSON.stringify(feed,null,2)+'\n')
      git('add','--','lessons.json')
      git('-c','user.name=NMT Lessons','-c','user.email=noreply@github.com','commit','-m','Lessons '+day.date)
      git('push','origin','HEAD:refs/heads/content')
    }
  } finally {
    rmSync(dir,{recursive:true,force:true})
  }
}
