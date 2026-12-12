import React from 'react';
import {LINKS, MARCA, PLANO} from '../../site.js';

function BrandTile() {
  return <span className="brand-tile" aria-hidden="true"><img src={MARCA.logo} alt="" draggable="false"/></span>;
}

function AnimatedRing() {
  return <div className="ring-art" aria-hidden="true">
    <img className="plate-ring centered" src="/sections/revenueos-closing-call-to/plate-ring.svg" alt="" draggable="false"/>
    <img className="ring-ticks centered" src="/sections/revenueos-closing-call-to/plate-ring-ticks@1x.avif" alt="" draggable="false"/>
    <div className="ring-stage centered">
      <div className="light-band"><div className="light-band-inner"><img className="lit-ticks" src="/sections/revenueos-closing-call-to/plate-ring-ticks-lit@1x.avif" alt="" draggable="false"/></div></div>
      <div className="light-band"><div className="light-band-inner"><img className="plate-ring-lit centered" src="/sections/revenueos-closing-call-to/plate-ring-lit.svg" alt="" draggable="false"/></div></div>
    </div>
  </div>;
}

export default function App() {
  return <div className="section-main"><section id="comecar" aria-labelledby="cta-heading"><div className="cta-band">
    <div className="glow" aria-hidden="true"><img src="/sections/revenueos-closing-call-to/cta-glow.avif" alt="" draggable="false"/><div className="glow-fade"/></div>
    <div className="container"><div className="cta-card">
      <AnimatedRing/>
      <div className="cta-content">
        <BrandTile/>
        <div className="cta-copy"><h2 id="cta-heading">Seu WhatsApp no seu assistente. Hoje.</h2><p>Assine, leia o QR Code e cole o link no Claude ou no ChatGPT.<br/> Depois de conectado, o próprio assistente explica o resto.</p></div>
        <div className="cta-actions"><a className="button primary" href={LINKS.assinar}>Assinar por {PLANO.por}{PLANO.periodo}</a><a className="button secondary" href={LINKS.conectar}>Ver como conectar</a></div>
      </div>
    </div></div>
  </div></section></div>;
}
