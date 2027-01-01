import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from './server.mjs'

async function setup(t){
  const server=build()
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>new Promise(done=>server.close(done)))
  const url='http://127.0.0.1:'+server.address().port
  function client(){
    let cookie=''
    return async(action,args={},status=200)=>{
      const res=await fetch(url+(action?'/api':'/state'),action?{
        method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({action,...args})
      }:{headers:{cookie}})
      if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
      const result=await res.json()
      assert.equal(res.status,status,JSON.stringify(result))
      return result
    }
  }
  return [client(),client()]
}
const account={name:'tester',password:'demo-pass-01'}
test('register, logout and reauthenticate',async t=>{
  const [a]=await setup(t)
  await a('register',account)
  assert.equal((await a()).user,'tester')
  await a('logout')
  assert.equal((await a()).user,'')
  await a('login',{...account,password:'wrong-password'},401)
  await a('login',account)
  assert.equal((await a()).user,'tester')
})

test('single author and private draft lifecycle',async t=>{
  const [owner,guest]=await setup(t)
  await owner('register',account)
  await guest('register',{...account,name:'other'},409)
  const post={title:'Private',body:'A note',tag:'demo',live:false,id:null}
  await guest('save',post,401)
  await owner('save',post)
  const id=(await owner()).posts.find(p=>!p.live).id
  assert.ok(!(await guest()).posts.some(p=>p.id===id))
  await owner('save',{...post,id,live:true})
  assert.ok((await guest()).posts.some(p=>p.id===id))
  await guest('delete',{id},401)
  await owner('delete',{id})
  assert.ok(!(await owner()).posts.some(p=>p.id===id))
})
