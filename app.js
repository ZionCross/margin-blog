const $=id=>document.getElementById(id)
const show=(id,visible)=>$(id).hidden=!visible
function el(tag,text,cls){
  const node=document.createElement(tag)
  if(text!==undefined)node.textContent=text
  if(cls)node.className=cls
  return node
}
function button(label,handler){
  const btn=el('button',label)
  btn.type='button'
  btn.onclick=handler
  return btn
}
let state
async function sync(){
  state=await (await fetch('/state')).json()
  $('who').textContent=state.user||'访客'
  show('logout',!!state.user)
  show('access',!state.user)
  show('compose',!!state.user)
  refresh()
}
async function send(action,values={}){
  $('notice').textContent=''
  try{
    const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...values})})
    const result=await res.json()
    if(!res.ok) throw Error(result.error)
    await sync()
    return true
  }catch(e){$('notice').textContent=e.message;return false}
}
$('auth').onsubmit=async e=>{
  e.preventDefault()
  if(await send(e.submitter.value,{name:$('name').value,password:$('password').value})){
    $('auth').reset()
    $('access').open=false
  }
}
$('logout').onclick=async()=>{if(await send('logout'))reset()}
$('search').oninput=refresh

let editing=null
function reset(){
  editing=null
  $('editor').reset()
  $('heading').textContent='写文章'
  $('compose').open=false
}
$('cancel').onclick=reset
$('editor').onsubmit=async e=>{
  e.preventDefault()
  const live=e.submitter.value==='publish'
  if(await send('save',{id:editing,title:$('title').value,tag:$('tag').value,body:$('body').value,live})){
    reset()
    $('filter').value='all'
    $('search').value=''
    refresh()
  }
}
$('filter').onchange=refresh
function refresh(){
  show('register',!state.configured)
  $('access').querySelector('summary').textContent=state.configured?'作者登录':'首次使用 · 注册作者'
  show('filter',!!state.user)
  if(!state.user)$('filter').value='all'
  const q=$('search').value.trim().toLowerCase()
  const status=$('filter').value
  const list=$('list')
  list.replaceChildren()
  for(const p of state.posts){
    if(status!=='all' && status!==(p.live?'live':'draft'))continue
    if(![p.title,p.tag,p.body].join(' ').toLowerCase().includes(q))continue
    const card=el('article')
    const actions=el('div',undefined,'row')
    const excerpt=el('p',p.body.slice(0,150))
    if(p.body.length>150){
      let full=false
      const toggle=button('阅读全文',()=>{
        full=!full
        excerpt.textContent=full?p.body:p.body.slice(0,150)
        toggle.textContent=full?'收起':'阅读全文'
      })
      actions.append(toggle)
    }
    if(state.user){
      actions.append(button('编辑',()=>{
        editing=p.id
        for(const key of ['title','tag','body'])$(key).value=p[key]
        $('heading').textContent='编辑文章'
        $('compose').open=true
        $('title').focus()
      }),button('删除',async()=>{
        if(confirm('确认永久删除这篇文章？') && await send('delete',{id:p.id}) && editing===p.id)reset()
      }))
    }
    card.append(el('small',(p.live?'已发布':'草稿')+'　 /　'+p.tag+'　 /　'+p.updated.slice(0,10)),el('h2',p.title),excerpt,actions)
    list.append(card)
  }
  if(!list.children.length)list.append(el('p','暂时没有匹配的文章。'))
}

sync()
