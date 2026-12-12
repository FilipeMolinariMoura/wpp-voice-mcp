import {useEffect,useRef,useState} from 'react';
import artwork from './artwork.json';
import './art-motion.css';
// Mesma ordem de artes da captura: camadas, telas, funil e grade de blocos.
const roles=[
 {title:'Atendimento',text:'Responde dúvidas com a base do seu negócio, até fora do horário. Passa para você quando precisa.',href:'#produto'},
 {title:'Profissional autônomo',text:'Marca horário, manda o convite e lembra o cliente. Em áudio com a sua voz, sem parar o que faz.',href:'#como-funciona'},
 {title:'Vendas',text:'Follow-up no seu estilo e envio em lote com o nome de cada cliente. Só sai o que você aprovar.',href:'#instalar'},
 {title:'Dono de negócio',text:'Veja quem ficou sem resposta e o que cada cliente pediu, num resumo só. Você decide, ele envia.',href:'#planos'}
];
function Arrow({diagonal=false,flip=false}){return <svg viewBox={diagonal?'0 0 12 12':'0 0 14 14'} fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" style={flip?{transform:'rotate(180deg)'}:undefined}><path d={diagonal?'M3 9L9 3M9 7V3H5':'M2.917 7h8.166M7.583 3.5 11.083 7l-3.5 3.5'}/></svg>}
export default function App(){
 const section=useRef(null),space=useRef(null),sticky=useRef(null),rail=useRef(null),model=useRef({max:356,start:49,pinned:true,position:0,target:0,raf:0,last:0}),drag=useRef(null);
 const [edges,setEdges]=useState([true,false]);
 useEffect(()=>{section.current.querySelectorAll('[data-d]').forEach(el=>el.style.setProperty('--d',el.dataset.d))},[]);
 useEffect(()=>{
  const m=model.current,r=rail.current;
  function paint(){r.scrollLeft=m.position;setEdges([m.position<=1,m.position>=m.max-1]);}
  function frame(t){const dt=Math.min(64,t-m.last);m.last=t;const delta=m.target-m.position;if(Math.abs(delta)<.5){m.position=m.target;m.raf=0;}else{m.position+=delta*(1-Math.exp(-dt/110));m.raf=requestAnimationFrame(frame)}paint();}
  function update(){if(!m.pinned)return;m.target=Math.max(0,Math.min(m.max,(window.scrollY-m.start)/2));if(drag.current){cancelAnimationFrame(m.raf);m.raf=0;m.position=m.target;paint()}else if(!m.raf){m.last=performance.now();m.raf=requestAnimationFrame(frame)}}
  function measure(){m.max=r.scrollWidth-r.clientWidth;const h=sticky.current.offsetHeight;m.pinned=innerWidth>=1024 && h<=innerHeight && !matchMedia('(prefers-reduced-motion: reduce)').matches;sticky.current.style.position=m.pinned?'sticky':'relative';const top=m.pinned?(innerHeight-h)/2+32:0;sticky.current.style.top=top+'px';space.current.style.height=m.pinned?(h+2*m.max+240)+'px':'auto';m.start=space.current.getBoundingClientRect().top+scrollY-top+120;update();}
  function wheel(e){if(m.pinned&&Math.abs(e.deltaX)>Math.abs(e.deltaY)){e.preventDefault();window.scrollTo(0,Math.max(m.start,Math.min(m.start+2*m.max,scrollY+2*e.deltaX)))}}
  window.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',measure);r.addEventListener('wheel',wheel,{passive:false});const obs=new ResizeObserver(measure);obs.observe(sticky.current);measure();document.fonts.ready.then(measure);
  return()=>{cancelAnimationFrame(m.raf);window.removeEventListener('scroll',update);window.removeEventListener('resize',measure);r.removeEventListener('wheel',wheel);obs.disconnect()};
 },[]);
 function step(dir){const m=model.current;if(m.pinned){const target=Math.max(0,Math.min(m.max,m.target+dir*362));window.scrollTo({top:m.start+target*2,behavior:'smooth'})}else rail.current.scrollBy({left:dir*362,behavior:'smooth'});}
 function down(e){if(e.button!==0)return;drag.current={x:e.clientX,start:model.current.position,moved:false,pointer:e.pointerId};}
 function move(e){const d=drag.current;if(!d)return;const dx=d.x-e.clientX;if(Math.abs(dx)>5){d.moved=true;rail.current.setPointerCapture(e.pointerId);rail.current.dataset.dragging='';e.preventDefault();const m=model.current;let next=Math.max(0,Math.min(m.max,d.start+dx));if(m.pinned)window.scrollTo(0,m.start+next*2);else rail.current.scrollLeft=next;}}
 function up(){if(drag.current){delete rail.current.dataset.dragging;drag.current.ended=true;setTimeout(()=>{drag.current=null},0)}}
 function glow(e){const a=e.currentTarget,b=a.getBoundingClientRect();a.style.setProperty('--glow-x',`${e.clientX-b.left}px`);a.style.setProperty('--glow-y',`${e.clientY-b.top}px`);}
 return <div className="section-main"><section className="roles-section" ref={section} aria-labelledby="roles-heading"><div className="container"><div className="pin-space" ref={space}><div className="sticky" ref={sticky}>
 <div className="section-heading"><div className="heading-copy"><p className="eyebrow">Para quem vive no WhatsApp</p><h2 id="roles-heading">Feito para cada pessoa<br/> que atende pelo WhatsApp</h2></div><div className="intro"><p>Faça tudo sozinho ou divida com a equipe: o assistente lê, escreve e responde no seu WhatsApp. Você só aprova.</p><div className="controls"><button aria-label="Anterior" disabled={edges[0]} onClick={()=>step(-1)}><Arrow flip/></button><button aria-label="Próximo" disabled={edges[1]} onClick={()=>step(1)}><Arrow/></button></div></div></div>
 <div className="rail" ref={rail} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClickCapture={e=>{if(drag.current?.moved){e.preventDefault();e.stopPropagation()}}} onScroll={()=>{if(!model.current.pinned)setEdges([rail.current.scrollLeft<=1,rail.current.scrollLeft>=model.current.max-1])}}>
 {roles.map((role,i)=><a className={`role-card card-${i}`} href={role.href} key={role.title} draggable="false" onPointerMove={glow} onFocus={e=>{const m=model.current;if(m.pinned){const x=i*362;const current=m.target;const left=Math.max(0,x+350-(innerWidth-2*Math.max(24,(innerWidth-1080)/2)));const next=x<current?x:left>current?left:current;window.scrollTo(0,m.start+Math.min(m.max,next)*2)}}}>
 <div className="card-lift"><div className="card-background"/><div className="art" dangerouslySetInnerHTML={{__html:artwork[i]}}/><span className="link-arrow"><Arrow diagonal/></span><p className="role-title">{role.title}</p><p className="role-description">{role.text}</p></div></a>)}
 </div></div></div></div></section></div>
}
