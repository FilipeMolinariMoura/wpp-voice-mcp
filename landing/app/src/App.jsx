// Ordem de venda: promessa, quem confia, veja funcionando, vantagens, como conectar, preço, segurança, dúvidas.
// Cada wrapper "-root" isola o CSS da sua seção; as peças de nova/ usam o prefixo nv-.
import { Header } from "./sections/revenueos-for-subscription/App.jsx";
import "./sections/revenueos-for-subscription/style.css";
import ReliabilityAndCompliance from "./sections/reliability-and-compliance/App.jsx";
import "./sections/reliability-and-compliance/style.css";
import Integrations from "./sections/integrations/App.jsx";
import "./sections/integrations/style.css";
import RevenueosClosingCallTo from "./sections/revenueos-closing-call-to/App.jsx";
import "./sections/revenueos-closing-call-to/style.css";
import Footer from "./sections/footer/App.jsx";
import "./sections/footer/style.css";
import { BarraAssinar } from "./vendas/Vendas.jsx";
import "./vendas/vendas.css";
import "./vendas/botao-metal.css";
import ConectarIA from "./sections/conectar-ia/App.jsx";
import "./sections/conectar-ia/style.css";
import { FaixaGarantias, QuemFaz, Duvidas } from "./vendas/Confianca.jsx";
import "./vendas/confianca.css";
import { Clientes } from "./vendas/Clientes.jsx";
import "./vendas/clientes.css";

import { Heroi } from "./nova/Heroi.jsx";
import { AoVivo } from "./nova/AoVivo.jsx";
import { Vantagens } from "./nova/Vantagens.jsx";
import { Plano } from "./nova/Plano.jsx";
import "./nova/nova.css";

export default function App() {
  return (
    <>
      <div className="revenueos-for-subscription-root"><Header /></div>
      <Heroi />
      <Clientes />
      <AoVivo />
      <Vantagens />
      <div className="conectar-ia-root"><ConectarIA /></div>
      <Plano />
      <FaixaGarantias />
      <div className="reliability-and-compliance-root"><ReliabilityAndCompliance /></div>
      <div className="integrations-root"><Integrations /></div>
      <QuemFaz />
      <Duvidas />
      <div className="revenueos-closing-call-to-root"><RevenueosClosingCallTo /></div>
      <div className="footer-root"><Footer /></div>
      <BarraAssinar />
    </>
  );
}
