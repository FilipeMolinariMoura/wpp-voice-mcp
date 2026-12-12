import { createRoot } from "react-dom/client";
import Pagina from "../Pagina.jsx";
import { FaixaAssinar } from "../../vendas/Vendas.jsx";
import { BotaoMetal, Seta } from "../../vendas/BotaoMetal.jsx";
import { AUTOR, LINKS, PLANO } from "../../site.js";
import { ligarAncorasDaHome } from "../comum.js";
import "../../global.css";
import "../../sections/revenueos-for-subscription/style.css";
import "../../sections/footer/style.css";
import "../../vendas/vendas.css";
import "../../vendas/botao-metal.css";
import "../pagina.css";
import "./sobre.css";

ligarAncorasDaHome();

const REDES = [
  { nome: "GitHub", url: AUTOR.github, icone: "/icons/github.svg", texto: "código e projetos" },
  { nome: "LinkedIn", url: AUTOR.linkedin, icone: "/icons/linkedin.svg", texto: "carreira" },
  { nome: "Instagram", url: AUTOR.instagram, icone: "/icons/instagram.svg", texto: "bastidores" },
].filter((r) => r.url);

function Sobre() {
  return (
    <Pagina>
      <section className="pi-hero sobre-hero">
        <img className="sobre-foto" src={AUTOR.foto} alt={`Foto de ${AUTOR.nome}`} width="168" height="168" />
        <div>
          <p className="pi-etiqueta">Quem sou eu</p>
          <h1>
            Oi, eu sou o <em>{AUTOR.nome}</em>.
          </h1>
          <p>{AUTOR.bio}</p>
          <ul className="sobre-redes">
            {REDES.map((r) => (
              <li key={r.nome}>
                <a href={r.url} rel="noopener me" target="_blank">
                  <img src={r.icone} alt="" width="22" height="22" />
                  <span>
                    <b>{r.nome}</b>
                    <small>{r.texto}</small>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="pi-bloco">
        <h2>O que eu construo</h2>
        <div className="pi-cartoes sobre-projetos">
          <article className="pi-cartao">
            <h3>WhatsApp Voice MCP</h3>
            <p>O conector que coloca o seu WhatsApp dentro do Claude, do ChatGPT e de outros assistentes. Código aberto, com plano Tudo pronto para quem não quer instalar nada.</p>
            <a href={LINKS.assinar}>
              Assinar por {PLANO.por}
              {PLANO.periodo} ›
            </a>
          </article>
          <article className="pi-cartao">
            <h3>Prisma</h3>
            <p>A plataforma completa para quem vende pelo WhatsApp: atendimento com IA, tráfego pago e integrações, da mesma equipe.</p>
            <a href={LINKS.prisma} rel="noopener">
              Conhecer o Prisma ›
            </a>
          </article>
          <article className="pi-cartao">
            <h3>Código aberto</h3>
            <p>Publico o que construo no GitHub, com licença MIT. Dá para auditar cada linha do conector.</p>
            <a href={LINKS.github} rel="noopener">
              Ver no GitHub ›
            </a>
          </article>
        </div>
        <div className="sobre-cta">
          <BotaoMetal href={LINKS.assinar} tamanho="lg">
            Assinar o plano {PLANO.nome} <Seta />
          </BotaoMetal>
        </div>
      </section>

      <FaixaAssinar titulo="Feito em público, pronto para você." texto="Assine o plano Tudo pronto e tenha o seu WhatsApp no Claude ou no ChatGPT em minutos, sem instalar nada." />
    </Pagina>
  );
}

createRoot(document.getElementById("root")).render(<Sobre />);
