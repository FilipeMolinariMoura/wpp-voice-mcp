// A ordem das seções segue o site de referência. Cada wrapper isola o CSS da sua seção.
import RevenueosForSubscription from "./sections/revenueos-for-subscription/App.jsx";
import "./sections/revenueos-for-subscription/style.css";
import TrustedByAppPublishers from "./sections/trusted-by-app-publishers/App.jsx";
import "./sections/trusted-by-app-publishers/style.css";
import BuiltForEveryTeam from "./sections/built-for-every-team/App.jsx";
import "./sections/built-for-every-team/style.css";
import TheSdkAndBackendThat from "./sections/the-sdk-and-backend-that/App.jsx";
import "./sections/the-sdk-and-backend-that/style.css";
import MarcaEmEscala from "./sections/em-escala/App.jsx";
import "./sections/em-escala/style.css";
import BuildAndTestYourPurchase from "./sections/build-and-test-your-purchase/App.jsx";
import "./sections/build-and-test-your-purchase/style.css";
import PricingCallToAction from "./sections/pricing-call-to-action/App.jsx";
import "./sections/pricing-call-to-action/style.css";
import SeeRevenueInRealTime from "./sections/see-revenue-in-real-time/App.jsx";
import "./sections/see-revenue-in-real-time/style.css";
import GlamAiTestimonial from "./sections/glam-ai-testimonial/App.jsx";
import "./sections/glam-ai-testimonial/style.css";
import UserAcquisition from "./sections/user-acquisition/App.jsx";
import "./sections/user-acquisition/style.css";
import MoreWaysToGrow from "./sections/more-ways-to-grow/App.jsx";
import "./sections/more-ways-to-grow/style.css";
import AgentWorkspace from "./sections/agent-workspace/App.jsx";
import "./sections/agent-workspace/style.css";
import SdkIntegrationSetup from "./sections/sdk-integration-setup/App.jsx";
import "./sections/sdk-integration-setup/style.css";
import ReliabilityAndCompliance from "./sections/reliability-and-compliance/App.jsx";
import "./sections/reliability-and-compliance/style.css";
import Integrations from "./sections/integrations/App.jsx";
import "./sections/integrations/style.css";
import RevenueosClosingCallTo from "./sections/revenueos-closing-call-to/App.jsx";
import "./sections/revenueos-closing-call-to/style.css";
import Footer from "./sections/footer/App.jsx";
import "./sections/footer/style.css";
import { FaixaAssinar, BarraAssinar } from "./vendas/Vendas.jsx";
import "./vendas/vendas.css";
import "./vendas/botao-metal.css";
import ConectarIA from "./sections/conectar-ia/App.jsx";
import "./sections/conectar-ia/style.css";
import { FaixaGarantias, QuemFaz, Duvidas } from "./vendas/Confianca.jsx";
import "./vendas/confianca.css";
import { Clientes } from "./vendas/Clientes.jsx";
import "./vendas/clientes.css";
import { useEffect } from "react";
import { pausarBlocosLonge } from "./vendas/naTela.js";

export default function App() {
  useEffect(() => pausarBlocosLonge(document.getElementById("root")), []);
  return (
    <>
      <div className="revenueos-for-subscription-root"><RevenueosForSubscription /></div>
      <div className="trusted-by-app-publishers-root"><TrustedByAppPublishers /></div>
      <FaixaGarantias />
      <Clientes />
      <div className="conectar-ia-root"><ConectarIA /></div>
      <div className="em-escala-root"><MarcaEmEscala /></div>
      <div className="sdk-integration-setup-root"><SdkIntegrationSetup /></div>
      <div className="agent-workspace-root"><AgentWorkspace /></div>
      <div className="the-sdk-and-backend-that-root"><TheSdkAndBackendThat /></div>
      <div className="pricing-call-to-action-root"><PricingCallToAction /></div>
      <div className="more-ways-to-grow-root"><MoreWaysToGrow /></div>
      <div className="see-revenue-in-real-time-root"><SeeRevenueInRealTime /></div>
      <FaixaAssinar titulo="Comece hoje, sem instalar nada." texto="Assine, leia o QR Code no seu painel e conecte no Claude ou no ChatGPT com o seu e-mail. Em poucos minutos o seu assistente já lê e responde o seu WhatsApp." />
      <div className="build-and-test-your-purchase-root"><BuildAndTestYourPurchase /></div>
      <div className="glam-ai-testimonial-root"><GlamAiTestimonial /></div>
      <div className="user-acquisition-root"><UserAcquisition /></div>
      <FaixaAssinar titulo="Seu atendimento não para às 18h." texto="Atendente de IA, voz clonada e agenda no mesmo plano. Você aprova o que sai e assume a conversa quando quiser." />
      <div className="reliability-and-compliance-root"><ReliabilityAndCompliance /></div>
      <div className="integrations-root"><Integrations /></div>
      <div className="built-for-every-team-root"><BuiltForEveryTeam /></div>
      <QuemFaz />
      <Duvidas />
      <div className="revenueos-closing-call-to-root"><RevenueosClosingCallTo /></div>
      <div className="footer-root"><Footer /></div>
      <BarraAssinar />
    </>
  );
}
