import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto'
import {pathToFileURL} from 'node:url'

function check(ok,message='操作无效',status=400){
  if(!ok) throw Object.assign(new Error(message),{status})
}
function field(value,max=100){
  check(typeof value==='string' && value.trim() && value.length<=max,'内容为空或过长')
  return value.trim()
}
const token=()=>randomBytes(32).toString('hex')
function respond(res,data,status=200){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify(data))
}
export function build(file=':memory:'){
  const db=new DatabaseSync(file)
  db.exec(`
    CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY,salt TEXT,hash BLOB);
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,name TEXT,expires INTEGER);
    CREATE TABLE IF NOT EXISTS posts(
      id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT,tag TEXT,body TEXT,live INTEGER,updated TEXT);
  `)
  const one=(sql,...params)=>db.prepare(sql).get(...params)
  const all=(sql,...params)=>db.prepare(sql).all(...params)
  const run=(sql,...params)=>db.prepare(sql).run(...params)
  
  if(!one('PRAGMA user_version').user_version){
    const samples=[
      ['在网格里比较两种寻路方法','算法','给 BFS 和 A* 同一张空地图。先记下最短路径长度，再数一数两种方法从队列里取出了多少格。路径同样短，搜索的范围却可能差很多。'],
      ['把一次搜索拆成三个数字','检索','在搜索框里输入两个词，分别看词频、包含该词的文档数，以及文章长度。把高频词删掉再搜索，比较每篇文档的分数变化。']
    ]
    for(const s of samples)run("INSERT INTO posts VALUES(NULL,?,?,?,1,datetime('now'))",...s)
    db.exec('PRAGMA user_version=1')
  }
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    try{
      const path=req.url
      if(req.method==='GET' && ['/','/app.js','/style.css'].includes(path)){
        const filename=path==='/'?'index.html':path.slice(1)
        const mime={'index.html':'text/html','style.css':'text/css','app.js':'text/javascript'}
        res.setHeader('Content-Type',mime[filename]+'; charset=utf-8')
        return res.end(readFileSync(new URL(filename,import.meta.url)))
      }
      const sid=req.headers.cookie?.split('; ').find(s=>s.startsWith('margin_blog='))?.slice('margin_blog='.length)||''
      const user=one('SELECT name FROM sessions WHERE id=? AND expires>?',sid,Date.now())?.name||''
      if(req.method==='GET' && path==='/state'){
        return respond(res,{user,configured:!!one('SELECT 1 FROM users'),posts:all('SELECT * FROM posts WHERE live=1 OR ?=1 ORDER BY updated DESC,id DESC',Number(!!user))})
      }
      check(req.method==='POST' && path==='/api','路径无效',404)
      check(req.headers['content-type']==='application/json' &&
        (!req.headers.origin||req.headers.origin==='http://'+req.headers.host),'请求来源无效',403)
      const parts=[]
      let length=0
      for await(const chunk of req){
        length+=chunk.length
        check(length<100000,'输入过长',413)
        parts.push(chunk)
      }
      let body
      try{body=JSON.parse(Buffer.concat(parts).toString())}catch{check(false,'无效 JSON')}
      check(body && typeof body==='object')
      const {action,id}=body
      function cookie(value,seconds){
        res.setHeader('Set-Cookie','margin_blog='+value+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+seconds)
      }
      if(action==='login'||action==='register'){
        const name=field(body.name,32)
        const pass=body.password
        check(typeof pass==='string' && pass.length>=8 && pass.length<=128,'密码长度须为 8 到 128 位')
        const record=one('SELECT * FROM users WHERE name=?',name)
        if(action==='register'){
          check(!one('SELECT 1 FROM users'),'已有作者，请登录',409)
          check(!record,'用户名已存在',409)
          const salt=token()
          run('INSERT INTO users VALUES(?,?,?)',name,salt,scryptSync(pass,salt,64))
        }else{
          check(record && timingSafeEqual(record.hash,scryptSync(pass,record.salt,64)),'用户名或密码有误',401)
        }
        const next=token()
        run('DELETE FROM sessions WHERE id=? OR expires<=?',sid,Date.now())
        run('INSERT INTO sessions VALUES(?,?,?)',next,name,Date.now()+86400000)
        cookie(next,86400)
      }else if(action==='logout'){
        run('DELETE FROM sessions WHERE id=?',sid)
        cookie('',0)
      }else{
        check(user,'请先登录',401)
        
        if(action==='save'){
          const info=[field(body.title),field(body.tag,24),field(body.body,12000),Number(body.live===true)]
          if(id===null)run("INSERT INTO posts VALUES(NULL,?,?,?,?,datetime('now'))",...info)
          else{
            check(Number.isInteger(id))
            check(run("UPDATE posts SET title=?,tag=?,body=?,live=?,updated=datetime('now') WHERE id=?",...info,id).changes,'文章不存在',404)
          }
        }else if(action==='delete'){
          check(Number.isInteger(id))
          check(run('DELETE FROM posts WHERE id=?',id).changes,'文章不存在',404)
        }else check(false)

      }
      respond(res,{ok:true})
    }catch(e){
      if(!e.status) console.error(e)
      respond(res,{error:e.status?e.message:'服务暂时不可用'},e.status||500)
    }
  })
  server.on('close',()=>db.close())
  return server
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const port=Number(process.env.PORT||4211)
  const app=build(process.env.DB_PATH||'data.sqlite').listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+app.address().port))
}
