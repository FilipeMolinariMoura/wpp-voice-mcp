import React, {useState, useRef, useEffect} from 'react';
import {CLIENTES, LINKS, MARCA} from '../../site.js';

/* Ícones genéricos de linha por nicho (no lugar da foto do autor). */
const icons={
 otica:<><circle cx="6.5" cy="14" r="3.5"/><circle cx="17.5" cy="14" r="3.5"/><path d="M10 14h4M3 13l2-6h2M21 13l-2-6h-2"/></>,
 moda:<path d="M8 3.5 4 6l-1.5 4.5L6 12v8.5h12V12l3.5-1.5L20 6l-4-2.5c-.5 1.6-2 2.7-4 2.7s-3.5-1.1-4-2.7Z"/>,
 saude:<><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/></>,
 vendas:<><path d="M3.5 20.5h17"/><path d="M6 16.5V12M11 16.5V8.5M16 16.5V5.5"/><path d="m4 8 5-3.5 4 2.5 6.5-4"/></>,
 food:<><path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10"/><path d="M17 21V3c-2.2 1.2-3.5 3.6-3.5 7v3H17"/></>,
 todos:<><circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/></>,
};
const nichoIcone=['otica','moda','saude','vendas','food'];
/* Texto de cada cartão: o que o nicho costuma resolver no WhatsApp. Não é citação nem resultado do cliente. */
const usos=[
 'Numa ótica, o WhatsApp é balcão, orçamento e aviso de óculos pronto. O assistente lê, resume e prepara cada resposta no seu estilo. Você aprova antes de sair.',
 'Numa marca de moda, as perguntas de tamanho, troca e prazo chegam o dia todo. O assistente responde com a base do seu negócio e passa para você quando precisa.',
 'Numa clínica, confirmar horário e lembrar retorno toma o dia. O assistente agenda, avisa conflitos e manda o convite. Você aprova cada mensagem.',
 'Em vendas B2B, ninguém pode ficar sem resposta. O assistente mostra quem está esperando, escreve o follow-up no seu tom e manda áudio com a sua voz.',
 'Em food service, a promoção da semana precisa chegar a cada cliente com o nome dele. O assistente monta o envio em lote e respeita os limites do seu número.',
];
const sigla=nome=>nome.split(/\s+/).filter(w=>/^[A-Za-zÀ-ÿ]/.test(w)).slice(0,2).map(w=>w[0]).join('').toUpperCase();
/* Quebra o nome em duas linhas no cartão estreito quando ele é longo. */
const quebra=nome=>{const p=nome.split(' ');if(nome.length<=12||p.length<2)return [nome,''];const corte=p.length>2?p.length-2:1;return [p.slice(0,corte).join(' '),p.slice(corte).join(' ')]};

const stories=[
 ...CLIENTES.map((c,i)=>({company:c.nome,initials:sigla(c.nome),icon:nichoIcone[i]||'todos',name:c.nome,role:c.nicho,metric:c.nicho,note:'Cliente',quote:usos[i]||usos[0]})),
 {company:'Qualquer nicho',brand:true,icon:'todos',name:'Seu negócio',role:'Serve para qualquer nicho',metric:'Qualquer nicho',note:'Se você atende pelo WhatsApp, serve para você',quote:'Restaurante, loja, clínica, escritório ou prestador de serviço. O assistente lê, resume, escreve do seu jeito e manda áudio com a sua voz. Você aprova tudo.'},
].map(s=>({...s,lw:40,lh:40,lines:quebra(s.name)}));
const last=stories.length-1;

function Avatar({story}){return <span className="avatar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[story.icon]}</svg></span>}
function Tile({story}){return story.brand?<span className="initials brand"><img src={MARCA.logo} alt="" draggable="false"/></span>:<span className="initials" aria-hidden="true">{story.initials}</span>}
function Mark({story}){return <svg className="mark" viewBox="0 0 300 330" fill="none" aria-hidden="true" style={{left:'38%',top:'33%',width:'64%','--mark-bottom':'0%'}}><defs><linearGradient id={'cs-mark-'+story.icon} x1="150" y1="0" x2="150" y2="330" gradientUnits="userSpaceOnUse"><stop stopColor="#5E3DD8"/><stop offset="1" stopColor="#9991FD"/></linearGradient></defs><text x="150" y="318" textAnchor="middle" fontFamily="Manrope, sans-serif" fontWeight="800" fontSize="430" opacity=".5" fill={'url(#cs-mark-'+story.icon+')'}>{story.brand?'+':story.initials[0].normalize('NFD').replace(/[\u0300-\u036f]/g,'')}</text></svg>}
export default function App(){
 const [active,setActive]=useState(0),[mobile,setMobile]=useState(false),[slide,setSlide]=useState(0),[drag,setDrag]=useState(null),[offset,setOffset]=useState(0),[ease,setEase]=useState('cubic-bezier(.42,0,.58,1)'),[,setSize]=useState(0);
 const row=useRef(null),pointer=useRef(null),suppress=useRef(false);
 useEffect(()=>{const m=matchMedia('(max-width:1023px)');const update=()=>setMobile(m.matches);update();m.addEventListener('change',update);return()=>m.removeEventListener('change',update)},[]);
 useEffect(()=>{const observer=new ResizeObserver(()=>setSize(n=>n+1));if(row.current)observer.observe(row.current);return()=>observer.disconnect()},[]);
 const slideWidth=mobile?Math.min((row.current?.clientWidth||390)-60,440):0;
 const step=slideWidth+12;
 function go(n,velocity=0){const to=Math.max(0,Math.min(last,n));const delta=-(to-slide)*step-offset;const speed=Math.max(0,750*velocity/delta)||0;const x=speed?Math.min(.42,1/speed):.42;setEase(`cubic-bezier(${x},${Math.min(1,x*speed)},.58,1)`);setSlide(Math.max(0,Math.min(last,n)));setOffset(0)}
 function down(e){if(!mobile||e.button!==0)return;pointer.current={id:e.pointerId,x:e.clientX,y:e.clientY,started:false,samples:[]};}
 function move(e){const p=pointer.current;if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;if(!p.started){if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;if(Math.abs(dy)>=Math.abs(dx)){pointer.current=null;return}p.started=true;p.x=e.clientX;e.currentTarget.setPointerCapture(e.pointerId);setDrag(true);suppress.current=true;return}let d=e.clientX-p.x;const target=-slide*step+d;if(target>0)d*=.3;if(target< -last*step)d=(last-slide)*-step+(target+last*step)*.3;p.samples.push({x:e.clientX,t:e.timeStamp});p.samples=p.samples.filter(a=>e.timeStamp-a.t<80);setOffset(d)}
 function up(e){if(!pointer.current)return;if(pointer.current.started){const samples=pointer.current.samples;const first=samples[0],lastSample=samples.at(-1);const velocity=first&&lastSample&&lastSample.t>first.t&&e.timeStamp-lastSample.t<=80?(lastSample.x-first.x)/(lastSample.t-first.t):0;go(slide+(velocity<-.3?1:velocity>.3?-1:offset< -step/2?1:offset>step/2?-1:0),velocity);setDrag(false);setTimeout(()=>suppress.current=false,0)}pointer.current=null}
 return <div className="section-main"><section id="clientes" aria-labelledby="stories-heading"><div className="container"><header><div className="heading"><p className="eyebrow">Quem já usa</p><h2 id="stories-heading">Negócios de todo tipo, no WhatsApp</h2></div><a className="explore" href="#planos">Ver os planos <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path className="arrow-line" d="M0 5h7"/><path className="arrow-tip" d="M1 1l4 4-4 4"/></svg></a></header>
 <div className="stories-row" ref={row} role={mobile?'region':undefined} aria-roledescription={mobile?'carrossel':undefined} aria-label="Clientes" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDragStart={e=>e.preventDefault()} onKeyDown={e=>{if(mobile&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();go(slide+(e.key==='ArrowRight'?1:-1))}}}>
 <div className={'stories-grid'+(drag?' dragging':'')} style={mobile?{'--slide-ease':ease,transform:`translate3d(${-slide*step+offset}px,0,0)`}:{gridTemplateColumns:stories.map((_,i)=>i===active?'460fr':'113.5fr').join(' ')}}>
 {stories.map((s,i)=>{const open=active===i;const distance=mobile?Math.min(1,Math.abs(i-slide-offset/step)):0;return <article key={s.company} className={'story-card'+(open?' open':'')+(s.lines[1]?' two-lines':'')} style={{'--logo-w':s.lw+'px','--logo-h':s.lh+'px','--logo-dy':'0px',...(mobile?{transform:`translateX(${-Math.sign(i-slide-offset/step)*(1-(1-.08*distance))*slideWidth/2}px) scale(${1-.08*distance})`,opacity:1-.45*distance}:{})}} onClickCapture={e=>{if(mobile&&(suppress.current||i!==slide)){e.preventDefault();e.stopPropagation();if(!suppress.current)go(i)}}} onFocusCapture={()=>{if(mobile&&i!==slide)go(i)}}>
 <div className="cover"><img className="cover-bg" src="/sections/customer-stories/story-cover.avif" alt="" draggable="false"/><Mark story={s}/></div>
 <div className="story-layer" aria-hidden={!mobile&&!open} inert={!mobile&&!open?true:undefined}>
 <div className="card-top"><span className="logo-placeholder" style={{width:s.lw}}/><div className="metric"><strong className="story-in" style={{'--k':0}}>{s.metric}</strong><span className="story-in" style={{'--k':1}}>{s.note}</span></div></div>
 <figure><p className="story-text story-in" style={{'--k':2}}>{s.quote}</p><div className="bottom-row"><figcaption><span className="author-placeholder"><Avatar story={s}/></span><span className="author-info"><span className="author-name-placeholder">{s.name}</span><span className="role story-in" style={{'--k':3}}>{s.role}</span></span></figcaption><a className="read story-in" style={{'--k':4}} href={LINKS.assinar}>Assinar</a></div></figure>
 </div>
 <span className="shared logo"><Tile story={s}/><span className="sr-only">{s.company}</span></span>
 <span className="shared shared-avatar"><Avatar story={s}/></span><span className="shared shared-name"><span className="name-a">{s.lines[0]}</span>{s.lines[1]&&<> <span className="name-b">{s.lines[1]}</span></>}</span>
 {!open&&<button className="open-story" aria-label={`Ver ${s.company}`} aria-expanded="false" onClick={()=>setActive(i)}/>}
 </article>})}
 </div></div></div></section></div>
}
