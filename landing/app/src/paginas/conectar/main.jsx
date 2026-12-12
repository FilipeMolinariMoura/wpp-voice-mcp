import { createRoot } from "react-dom/client";
import Pagina from "../Pagina.jsx";
import SdkIntegrationSetup from "../../sections/sdk-integration-setup/App.jsx";
import { FaixaAssinar } from "../../vendas/Vendas.jsx";
import { BotaoMetal, Seta } from "../../vendas/BotaoMetal.jsx";
import { LINKS, PLANO } from "../../site.js";
import { ligarAncorasDaHome } from "../comum.js";
import "../../global.css";
import "../../sections/revenueos-for-subscription/style.css";
import "../../sections/sdk-integration-setup/style.css";
import "../../sections/footer/style.css";
import "../../vendas/vendas.css";
import "../../vendas/botao-metal.css";
import "../pagina.css";

ligarAncorasDaHome();

function Conectar() {
  return (
    <Pagina>
      <section className="pi-hero">
        <p className="pi-etiqueta">Como conectar</p>
        <h1>
          Seu WhatsApp no <em>Claude</em> e no <em>ChatGPT</em>, em dois passos.
        </h1>
        <p>O WhatsApp Voice MCP é um conector. Você assina, recebe um link e cola no assistente que já usa. Daí em diante é só pedir: ele lê, resume, escreve no seu estilo e manda áudio com a sua voz.</p>
        <div className="pi-acoes">
          <BotaoMetal href={LINKS.assinar} tamanho="lg">
            Assinar por {PLANO.por}
            {PLANO.periodo} <Seta />
          </BotaoMetal>
          <a className="pi-botao" href="#instalar">
            Ver o passo a passo
          </a>
        </div>
      </section>

      <div className="sdk-integration-setup-root">
        <SdkIntegrationSetup />
      </div>

      <section className="pi-bloco">
        <h2>Depois de conectar</h2>
        <div className="pi-cartoes">
          <article className="pi-cartao">
            <h3>Peça o primeiro resumo</h3>
            <p>Abra uma conversa nova e diga: "resume minhas conversas de hoje". O assistente mostra quem ficou sem resposta.</p>
          </article>
          <article className="pi-cartao">
            <h3>Nada sai sem você</h3>
            <p>Toda mensagem vira um rascunho. Só é enviada quando você diz "pode mandar", com limite de envios para proteger o seu número.</p>
          </article>
          <article className="pi-cartao">
            <h3>O resto, ele explica</h3>
            <p>O próprio assistente conhece todas as ações do conector. Pergunte "o que você consegue fazer no meu WhatsApp?".</p>
          </article>
        </div>
      </section>

      <section className="pi-bloco">
        <div className="pi-estrela">
          <p>
            <b>Código aberto, licença MIT.</b> Quer ver como funciona por dentro? Está tudo no GitHub. Gostou? Dê uma estrela: ajuda muito o projeto.
          </p>
          <a className="pi-botao" href={LINKS.github} rel="noopener">
            <img src="/icons/github.svg" alt="" /> Dê uma estrela no GitHub
          </a>
        </div>
      </section>

      <FaixaAssinar titulo="Pronto para conectar?" texto="Assine o plano Tudo pronto e receba o link do seu conector em minutos. Pix, cartão ou boleto." />
    </Pagina>
  );
}

createRoot(document.getElementById("root")).render(<Conectar />);
