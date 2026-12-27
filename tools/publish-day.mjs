import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, rmSync, mkdirSync, lstatSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { validate } from '../docs/course.js'

const url = 'https://github.com/Env1ce/nmt-dots.git'
const [file, flag, ...rest] = process.argv.slice(2)
if (!file || (flag && flag !== '--push') || rest.length) {
  throw Error('node tools/publish-day.mjs day.json [--push]')
}
const parse = path => JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''))
const day = parse(file)
const media = new Map()
for (const lesson of day.lessons || []) {
  for (const s of lesson.sections || []) {
    if (typeof s.photo !== 'string' || !s.photo.startsWith('media/')) continue
    const name=s.photo.slice(6)
    if (!/^[a-z0-9_-]{1,70}\.(png|jpe?g|webp)$/.test(name)) throw Error('Некоректне ім’я файлу')
    const folder=join(dirname(file),'media')
    const source=join(folder,name)
    if (lstatSync(folder).isSymbolicLink() || !lstatSync(source).isFile() || lstatSync(source).size>2000000)
      throw Error('Потрібне зображення до 2 МБ')
    const bytes=readFileSync(source)
    const valid=name.endsWith('.png') ? bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'
      : name.endsWith('.webp') ? bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP'
      : bytes.subarray(0,3).toString('hex')==='ffd8ff'
    if(!valid) throw Error('Формат зображення не збігається з назвою')
    media.set(name,bytes)
    s.photo='https://raw.githubusercontent.com/Env1ce/nmt-dots/content/media/'+day.date+'/'+name
  }
}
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
      if(media.size){
        const folder=join(dir,'media',day.date)
        mkdirSync(folder,{recursive:true})
        for(const [name,bytes] of media) writeFileSync(join(folder,name),bytes,{flag:'wx'})
        git('add','--','media/'+day.date)
      }
      writeFileSync(path,JSON.stringify(feed,null,2)+'\n')
      git('add','--','lessons.json')
      git('-c','user.name=NMT Lessons','-c','user.email=noreply@github.com','commit','-m','Lessons '+day.date)
      git('push','origin','HEAD:refs/heads/content')
    }
  } finally {
    rmSync(dir,{recursive:true,force:true})
  }
}
