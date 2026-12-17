// Todas as vantagens do plano num lugar só. Cada uma existe no conector (src/tools): nada de promessa futura aqui.
import { Onda } from "./Conversa.jsx";

const I = {
  relogio: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7.5v4.8l3 1.8",
  pessoas: "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-6A3.5 3.5 0 0 0 3 18.5V20M9.5 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M21 20v-1.5a3.5 3.5 0 0 0-2.6-3.4M15.5 4.7a3.5 3.5 0 0 1 0 6.6",
  nota: "M6 3.5h9l4 4V20.5H6ZM14.5 3.5v4.5H19M9 12.5h7M9 16h5",
  imagem: "M4 5h16v14H4ZM8.5 8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M20 15l-4.5-4.5L7 19",
  grupo: "M20 11.5a7.5 7.5 0 0 1-11 6.7L4 19.5l1.3-4.7A7.5 7.5 0 1 1 20 11.5ZM9 10.5h6M9 13.5h4",
  escudo: "M12 21s7.5-3.5 7.5-9V5.8L12 3 4.5 5.8V12c0 5.5 7.5 9 7.5 9ZM9 11.8l2.2 2.2 4-4.3",
};
const Ico = ({ n }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={I[n]} /></svg>
);

const MAIS = [
  ["relogio", "Agenda mensagens", "Escreva agora e deixe sair amanhã às 8h."],
  ["pessoas", "Envia em lote com o nome", "Cada pessoa da lista recebe a mensagem com o nome dela."],
  ["nota", "Lembra de cada contato", "Anote preferências e combinados. Ele usa na próxima resposta."],
  ["imagem", "Cria imagens e vídeos", "Peça a arte da promoção e mande na mesma conversa."],
  ["grupo", "Resume grupos", "Cem mensagens viram o que importa para você."],
  ["escudo", "Protege o seu número", "Intervalo entre envios e limite por hora e por dia."],
];

export function Vantagens() {
  return (
    <section className="nv-vant" id="vantagens" aria-labelledby="nv-vant-titulo">
      <div className="nv-largura">
        <div className="nv-topo">
          <h2 id="nv-vant-titulo">Tudo o que ele faz por você</h2>
          <p>Um plano só. Sem módulo extra e sem instalar nada.</p>
        </div>
        <div className="nv-bento">
          <article className="roxo largo">
            <div className="nv-arte nv-arte-voz" aria-hidden="true"><Onda segundos={9} /><Onda segundos={9} /></div>
            <h3>Áudio com a sua voz</h3>
            <p>Você grava uma amostra uma vez. Depois é só escrever, e o cliente recebe um áudio que soa como você.</p>
          </article>
          <article className="largo">
            <div className="nv-arte nv-arte-estilo" aria-hidden="true">
              <span className="antes">Prezada Ana, informo que o orçamento será enviado.</span>
              <span className="depois">oi Ana! te mando o orçamento até às 18h, tá? 😊</span>
            </div>
            <h3>Escreve do seu jeito</h3>
            <p>Ele aprende com as mensagens que você já mandou: tamanho, emojis, abreviações e cumprimentos.</p>
          </article>
          <article>
            <h3>Ouve áudios, vê fotos e lê PDFs</h3>
            <p>Aquele áudio de quatro minutos vira texto. A foto do comprovante e o contrato também entram na resposta.</p>
          </article>
          <article>
            <h3>Ninguém fica sem resposta</h3>
            <p>Pergunte quem está esperando e há quanto tempo. Ele prepara um retorno para cada um.</p>
          </article>
          <article>
            <h3>Agenda sem conflito</h3>
            <p>Confere o horário, marca, manda o convite e lembra você no WhatsApp antes do compromisso.</p>
          </article>
          <article className="largo">
            <h3>Atende fora do horário</h3>
            <p>O atendente de IA responde com base nos seus preços, textos e PDFs. Quando não sabe, ou quando pedem uma pessoa, chama você.</p>
          </article>
          <article className="escuro largo">
            <h3>Você aprova antes de sair</h3>
            <p>Toda mensagem vira rascunho e espera o seu “pode mandar”. O modo automático existe, mas só liga se você quiser.</p>
          </article>
        </div>
        <ul className="nv-mais">
          {MAIS.map(([n, t, d]) => (
            <li key={t}><Ico n={n} /><span><b>{t}</b>{d}</span></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
