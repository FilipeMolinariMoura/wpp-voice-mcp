import React from 'react';
import {INTEGRACOES, LINKS} from '../../site.js';

/* Cor do brilho de cada integração = cor do próprio ícone. Ícones escuros são clareados no fundo preto. */
const glows={'WhatsApp':'#25D366','ElevenLabs':'#B5B5AF','Fish Audio':'#9B90E8','Kokoro':'#8878FD','Whisper':'#8878FD','OpenRouter':'#94A3B8','Google Agenda':'#4285F4','ByteDance Seedream':'#3C8CFF','n8n':'#FF91AC','Make':'#7B2CFF','Zapier':'#FF4F00','Meta':'#0467DF','Instagram':'#FF0069','Facebook':'#0866FF','Pix':'#77B6A8'};
const dark=new Set(['ElevenLabs']);

/* Marca sem ícone próprio: ícone genérico de linha + nome em texto. */
function GenericIcon({name}){
  if(name==='Whisper') return <svg className="tile-generic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>;
  return <svg className="tile-generic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10v4M7 7v10M11 4v16M15 8v8M19 10.5v3"/></svg>;
}

const integrations=INTEGRACOES.map(i=>({name:i.nome,src:i.icone,glow:glows[i.nome]||'#8878FD',dark:dark.has(i.nome)}));
const count=integrations.length;

function IntegrationTile({item,duplicate}) {
  return <li className="wall-tile" aria-hidden={duplicate||undefined} style={{'--tile-glow':item.glow}}>
    <span className="tile-halo" />
    <span className="tile-lift"><span className="tile-ink"/><span className="tile-core"/>
      {item.src
        ? <img loading="lazy" decoding="async" src={item.src} alt="" className={item.dark?'logo-light':''} style={{width:'40%'}}/>
        : <span className="tile-text"><GenericIcon name={item.name}/><span className="tile-name">{item.name}</span></span>}
    </span>
    <span className="tile-pill">{item.name}</span>
  </li>;
}
export default function App(){
 return <div className="section-main"><section id="integracoes" aria-labelledby="integrations-heading"><div className="container">
   <div className="heading-block"><div className="intro"><div className="title"><p className="eyebrow">Integrações</p><h2 id="integrations-heading">Tudo o que você já usa,<br/> ligado ao seu WhatsApp</h2></div>
   <div className="subtitle"><p>Voz clonada, transcrição, agenda, imagens e as automações que você já tem, todas conversando com o seu WhatsApp.</p><a href={LINKS.assinar}>Assinar e <span>conectar<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path className="arrow-line" d="M0 5h7"/><path className="arrow-tip" d="M1 1l4 4-4 4"/></svg></span></a></div></div></div>
   <div className="wall" style={{'--count':count}}><ul className="wall-lane" style={{animationDuration:`${(54*count/11).toFixed(1)}s`}}>{[0,1].flatMap(copy=>integrations.map(item=><IntegrationTile key={`${copy}-${item.name}`} item={item} duplicate={copy===1}/>))}</ul><span className="fade left"/><span className="fade right"/></div>
 </div></section></div>
}
