'use strict'
const $=id=>document.getElementById(id)
if(window.self!==window.top)throw Error('Open directly')
for(let i=0;i<18;i++)$('pages').innerHTML+='<path transform="translate('+i*5+' '+i*3+')" d="M35 50 Q105 30 155 92 Q205 30 275 50 V220 Q205 200 155 262 Q105 200 35 220 Z"/>'

function extract(source){
 const prefix='const data=', suffix=', $=id=>document.getElementById(id)'
 const line=source.split(/\r?\n/).find(s=>s.startsWith(prefix)&&s.endsWith(suffix))
 if(!line)throw Error('Không nhận ra bản thư viện. Hãy tải lại index.html từ kho riêng.')
 const data=JSON.parse(line.slice(prefix.length,-suffix.length))
 if(typeof data.prompt!=='string'||!Array.isArray(data.rows))throw Error('Dữ liệu không hợp lệ.')
 for(const r of data.rows){
  if(!/^CN\d{3,}$/.test(r.id)||!/^https:\/\//i.test(r.url)||!Array.isArray(r.topics)||!Array.isArray(r.models)||!Array.isArray(r.quotes)||!Array.isArray(r.ideas))throw Error('Dữ liệu bài viết không hợp lệ.')
 }
 return data
}
async function requestLibrary(token){
 if(!/^github_pat_[a-zA-Z0-9_]+$/.test(token))throw Error('Cần fine-grained token bắt đầu bằng github_pat_.')
 const response=await fetch('https://api.github.com/repos/giahuyvincenttran/coach-nam-library/contents/index.html?ref=main',{
  headers:{Accept:'application/vnd.github.raw+json',Authorization:'Bearer '+token},
  cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(25000)
 })
 if(!response.ok)throw Error(response.status===401?'Mã không hợp lệ hoặc đã hết hạn.':'Không đọc được kho ('+response.status+'). Kiểm tra quyền Contents hoặc mở bằng file.')
 return response.text()
}
async function openLibrary(file){
 if($('unlock').disabled)return
 $('unlock').disabled=$('file').disabled=true
 $('notice').textContent='Đang mở thư viện…'
 try{
  const pending=file?file.text():requestLibrary($('key').value.trim())
  $('key').value=$('file').value=''
  const data=extract(await pending)
  renderLibrary(data)
  $('access').hidden=true
  $('library').hidden=$('guide').hidden=$('logout').hidden=false
 }catch(e){
  $('notice').textContent=e instanceof TypeError||e.name==='TimeoutError'?'Không kết nối được GitHub. Thử lại hoặc mở bằng file.':e instanceof SyntaxError?'Bản thư viện không hợp lệ.':e.message
 }finally{$('unlock').disabled=$('file').disabled=false}
}
$('unlock').onclick=()=>openLibrary()
$('key').onkeydown=e=>{if(e.key==='Enter')openLibrary()}
$('file').onchange=e=>{if(e.target.files.length)openLibrary(e.target.files[0])}
$('logout').onclick=()=>location.reload()
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
function renderLibrary(data){
$('promptText').value=data.prompt
$('guide').onclick=()=>$('help').showModal()
$('closeHelp').onclick=()=>$('help').close()
$('copy').onclick=async()=>{ $('promptText').select();try{await navigator.clipboard.writeText(data.prompt);$('copy').textContent='Đã sao chép'}catch{$('copy').textContent='Nhấn Ctrl+C'}}
const n=data.rows.filter(r=>r.original).length
$('stats').textContent=n+' bài đã phân tích   ·   '+(data.rows.length-n)+' bài chờ nguyên văn'
for(const t of [...new Set(data.rows.flatMap(r=>r.topics))].sort())$('topic').add(new Option(t,t))
const fold=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d')
function add(parent,tag,value=''){const el=document.createElement(tag);el.textContent=value;parent.append(el);return el}
let mode='posts',exactModel=''
const tabs={posts:'Bài viết',models:'Mô hình',quotes:'Trích dẫn',ideas:'Ý tưởng sản phẩm'}
const controls={}
for(const [key,label] of Object.entries(tabs)){
 const total=data.rows.reduce((n,r)=>n+(key==='posts'?1:r[key].length),0)
 const btn=controls[key]=add($('shelves'),'button',label+' · '+total)
 btn.onclick=()=>{exactModel='';mode=key;$('state').value='';render()}
}
function jump(parent,label,id,part){
 const button=add(parent,'button',label)
 button.onclick=()=>{
  mode='posts';exactModel=''
  for(const field of ['topic','state','query'])$(field).value=''
  render()
  const target=$(id)
  if(part)$(id+part).open=true
  target.scrollIntoView({block:'start'})
  target.focus({preventScroll:true})
 }
}
function analysisText(parent,body){
 for(const line of body.split('\n')){
  if(!line||line.startsWith('# '))continue
  if(line.startsWith('## '))add(parent,'h3',line.slice(3))
  else if(line.startsWith('### '))add(parent,'h4',line.slice(4))
  else if(line.startsWith('> '))add(parent,'blockquote',line.slice(2))
  else{
   const url=line.match(/https:\/\/\S+$/)?.[0]
   const el=add(parent,'p',url?line.slice(0,-url.length):line)
   if(url){const link=add(el,'a','Đọc nghiên cứu ↗');link.href=url;link.target='_blank';link.rel='noreferrer'}
  }
 }
}
function render(){
 const box=$('results');box.replaceChildren()
 for(const [key,btn] of Object.entries(controls))btn.setAttribute('aria-pressed',String(key===mode))
 const posts=mode==='posts'
 $('state').hidden=!posts
 const q=fold($('query').value.trim())
 for(const r of data.rows){
  if($('topic').value&&!r.topics.includes($('topic').value)||posts&&$('state').value&&r.status!==$('state').value)continue
  for(const item of posts?[r]:r[mode]){
   if(mode==='models'&&exactModel&&item.name!==exactModel)continue
   const terms=[r.id,r.author,...r.topics,...(posts?[r.title,r.summary,r.original,r.knowledge,r.date]:[item.name??item,item.body])]
   if(!fold(terms.join(' ')).includes(q))continue
   const a=add(box,'article'),l=add(a,'div');l.className='line'
   add(l,'b',r.id)
   if(!r.original)add(l,'small','Chờ nguyên văn')
   else add(l,'span',[r.date,...r.topics].filter(Boolean).join(' · '))
   const link=add(l,'a','Mở nguồn ↗');link.href=r.url;link.target='_blank';link.rel='noreferrer'
   if(!posts){
    if(mode==='quotes'){
     add(a,'blockquote','“'+item+'”')
     const copy=add(a,'button','Sao chép')
     copy.onclick=async()=>{try{await navigator.clipboard.writeText(item);copy.textContent='Đã sao chép'}catch{const field=add(a,'textarea',item);field.select();copy.textContent='Nhấn Ctrl+C'}}
    }else{
     add(a,'h2',item.name)
     if(mode==='ideas')add(a,'small','Đề xuất biên tập · Chờ duyệt')
     add(a,'pre',item.body)
    }
    jump(a,r.id+' · '+r.title,r.id,mode==='quotes'?'source':'notes')
    continue
   }
   a.id=r.id;a.tabIndex=-1
   add(a,'h2',r.title);add(a,'p',r.summary)
   if(!r.original){add(a,'p','Gửi “Bổ sung '+r.id+'” cùng toàn văn cho Codex trong dự án này.');continue}
   for(const m of r.models){
    const b=add(a,'button',m.name)
    b.onclick=()=>{mode='models';exactModel=m.name;$('query').value=m.name;$('state').value='';render()}
   }
   for(const [part,label,body] of [['notes','Phân tích và gợi ý đóng gói',r.knowledge],['source','Nguyên văn',r.original]]){
    const d=add(a,'details');d.id=r.id+part;add(d,'summary',label)
    if(part==='notes')analysisText(d,body)
    else add(d,'pre',body)
   }
   if(r.links.length)add(a,'h3','Bài liên quan')
   for(const id of r.links)jump(a,id+' · '+data.rows.find(b=>b.id===id).title,id)
  }
 }
 $('count').textContent=box.children.length?box.children.length+' kết quả':'Không tìm thấy nội dung. Thử đổi từ khóa hoặc bỏ bộ lọc.'
}
for(const id of ['query','topic','state'])$(id).oninput=()=>{exactModel='';render()}
render()
}
