import {useEffect,useRef,useState} from 'react';
import {MARCA} from '../../site.js';

const A='/sections/em-escala/';
// Grade 5x3 de quadrados de vidro: assistentes e integrações que temos ícone. O do meio é o nosso logo.
const TILES=[
 ['Claude','/icons/claude.svg'],['Cursor','/icons/cursor.svg'],['Gemini','/icons/googlegemini.svg'],['GitHub Copilot','/icons/githubcopilot.svg'],['Windsurf','/icons/windsurf.svg'],
 ['Perplexity','/icons/perplexity.svg'],['Le Chat','/icons/mistralai.svg'],null,['WhatsApp','/icons/whatsapp.svg'],['LM Studio','/icons/lmstudio.svg'],
 ['ElevenLabs','/icons/elevenlabs.svg'],['OpenRouter','/icons/openrouter.svg'],['Google Agenda','/icons/googlecalendar.svg'],['n8n','/icons/n8n.svg'],['Fish Audio','/icons/fishaudio.svg'],
];

// Independent canvas grid: each light has a 0.3/second chance of changing.
function Shimmer(){
 const ref=useRef(null);
 useEffect(()=>{const canvas=ref.current,ctx=canvas.getContext('2d'),cols=34,rows=34,total=cols*rows;let timer=0,unit=1;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const luz=i=>{const x=Math.floor(i/rows)*4*unit,y=(i%rows)*4*unit;ctx.clearRect(x,y,1.5*unit,1.5*unit);ctx.fillStyle=`rgba(255,255,255,${Math.random()*.4})`;ctx.fillRect(x,y,1.5*unit,1.5*unit)};
 const tudo=()=>{const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio,2);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);unit=w/133.02;for(let i=0;i<total;i++)luz(i)};
 const ro=new ResizeObserver(tudo);ro.observe(canvas);
 // Só as luzes que mudam são redesenhadas, e só com o bloco na tela.
 const io=new IntersectionObserver(([e])=>{clearInterval(timer);if(e.isIntersecting&&!reduced)timer=setInterval(()=>{if(!document.hidden)for(let k=0;k<17;k++)luz(Math.floor(Math.random()*total))},50)});io.observe(canvas);
 return()=>{clearInterval(timer);io.disconnect();ro.disconnect()};},[]);
 return <span className="shimmer" aria-hidden="true"><canvas ref={ref}/></span>
}
function Tiles({children}){
 return <div className="tile-grid" aria-hidden="true">{TILES.map((t,i)=>t?<span className="tile" key={i} style={{'--c':i%5,'--r':Math.floor(i/5)}}><img loading="lazy" decoding="async" src={t[1]} alt=""/></span>:<span className="tile brand" key={i} style={{'--c':2,'--r':1}}><img loading="lazy" decoding="async" src={MARCA.logo} alt=""/></span>)}{children}</div>
}
function Stat({value,prefix='',suffix,label}){
 const ref=useRef(null); const [shown,setShown]=useState(value);
 useEffect(()=>{let frame=0,first=true;const io=new IntersectionObserver(([entry])=>{if(first){first=false;if(entry.boundingClientRect.top<innerHeight&&entry.boundingClientRect.bottom>0){io.disconnect();return}}if(entry.isIntersecting){io.disconnect();if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;let start;setShown(0);const animate=time=>{start??=time;const p=Math.min(1,(time-start)/750);setShown(Math.round(value*(1-(1-p)**3)));if(p<1)frame=requestAnimationFrame(animate)};frame=requestAnimationFrame(animate)}},{rootMargin:'-10% 0px -10% 0px'});io.observe(ref.current);return()=>{io.disconnect();cancelAnimationFrame(frame)}},[value]);
 return <div className="stat" ref={ref}><p className="number"><span className="reserve">{prefix}{value}{suffix}</span><span className="count">{prefix}{shown}{suffix}</span></p><p className="label">{label}</p></div>
}
export default function App(){
 const spot=useRef(null);const [active,setActive]=useState(false);
 function move(e){if(e.pointerType==='touch'||!matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches)return;const r=spot.current.parentNode.getBoundingClientRect();spot.current.style.setProperty('--x',`${e.clientX-r.left}px`);spot.current.style.setProperty('--y',`${e.clientY-r.top}px`);setActive(true)}
 return <main><section id="scale" onPointerMove={move} onPointerLeave={()=>setActive(false)} aria-label="O WhatsApp Voice MCP em números"><div className="band">
 <img loading="lazy" decoding="async" className="backdrop desktop" src={`${A}scale-light.avif`} alt=""/>
 <div className="mobile-backdrop" aria-hidden="true"><div className="mobile-top"><Tiles/><Shimmer/></div><img loading="lazy" decoding="async" className="mobile-glow" src={`${A}scale-mobile-glow.avif`} alt=""/></div>
 <div className="container"><div className="tiles-slot"><div className="artwork">
 <Tiles><span className="torch" aria-hidden="true"><span ref={spot} className={`spot ${active?'on':''}`}/></span></Tiles><Shimmer/>
 </div></div><div className="content"><h2>38 ações. Um pedido. <br/>Tudo no seu WhatsApp</h2><div className="stats"><Stat value={38} label="Ações prontas"/><i/><Stat value={4} label="Recursos MCP"/><i/><Stat value={103} label="Testes automatizados"/><i/><Stat value={30} suffix="/h" label="Limite padrão de envios"/></div></div></div>
 </div></section></main>
}
