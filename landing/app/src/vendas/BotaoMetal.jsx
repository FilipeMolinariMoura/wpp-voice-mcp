// O botão padrão do Prisma (BotaoMetal do prismax.tech): aro de cromo líquido em WebGL, pastilha roxa com o
// brilho atravessando, onda no clique. Por baixo do shader fica um cromo parado, que aparece enquanto ele
// carrega, sem WebGL ou fora da tela.
import { useEffect, useRef, useState } from "react";

const VELOCIDADE_REPOUSO = 0.6;
const VELOCIDADE_SOBRE = 1.1;
const VELOCIDADE_CLIQUE = 2.4;

export function BotaoMetal({ href, children, tamanho = "md", chacoalhar = false, largo = false, className = "", tipo = "button", desabilitado = false, ...resto }) {
  const caixa = useRef(null);
  const aro = useRef(null);
  const shader = useRef(null);
  const sobreRef = useRef(false);
  const [estado, setEstado] = useState("repouso");
  const [ondas, setOndas] = useState([]);
  const proxima = useRef(0);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    let vivo = true;
    let carregando = false;
    const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // No celular fica o cromo parado do CSS: um WebGL por botão travava a rolagem.
    if (window.matchMedia("(pointer: coarse)").matches) return;

    const montar = () => {
      if (shader.current || carregando || !aro.current) return;
      // A biblioteca injeta um <style> inline, que a CSP da página bloqueia. Um marcador vazio faz ela
      // pular a injeção; as mesmas regras estão em botao-metal.css.
      if (!document.querySelector("style[data-paper-shader]")) {
        const marcador = document.createElement("style");
        marcador.setAttribute("data-paper-shader", "");
        document.head.prepend(marcador);
      }
      carregando = true;
      import("@paper-design/shaders")
        .then(({ ShaderMount, liquidMetalFragmentShader }) => {
          carregando = false;
          if (!vivo || !aro.current || shader.current) return;
          shader.current = new ShaderMount(
            aro.current,
            liquidMetalFragmentShader,
            {
              u_colorBack: [0, 0, 0, 0],
              u_colorTint: [0.82, 1, 0.9, 1],
              u_image: undefined,
              u_isImage: false,
              u_repetition: 4,
              u_softness: 0.5,
              u_shiftRed: 0.3,
              u_shiftBlue: 0.3,
              u_distortion: 0,
              u_contour: 0,
              u_angle: 45,
              u_shape: 1,
              u_fit: 0,
              u_scale: 8,
              u_rotation: 0,
              u_originX: 0.5,
              u_originY: 0.5,
              u_offsetX: 0.1,
              u_offsetY: -0.1,
              u_worldWidth: 0,
              u_worldHeight: 0,
            },
            undefined,
            semMovimento ? 0 : sobreRef.current ? VELOCIDADE_SOBRE : VELOCIDADE_REPOUSO,
          );
        })
        .catch(() => {
          carregando = false;
        });
    };
    const desmontar = () => {
      shader.current?.dispose();
      shader.current = null;
      aro.current?.querySelectorAll("canvas").forEach((c) => c.remove());
    };

    const io = new IntersectionObserver(([e]) => (e?.isIntersecting ? montar() : desmontar()), { rootMargin: "200px 0px" });
    io.observe(el);
    return () => {
      vivo = false;
      io.disconnect();
      desmontar();
    };
  }, []);

  function clicar(evento) {
    if (shader.current) {
      shader.current.setSpeed(VELOCIDADE_CLIQUE);
      window.setTimeout(() => shader.current?.setSpeed(sobreRef.current ? VELOCIDADE_SOBRE : VELOCIDADE_REPOUSO), 300);
    }
    const alvo = evento.currentTarget.getBoundingClientRect();
    const onda = { x: evento.clientX - alvo.left, y: evento.clientY - alvo.top, id: proxima.current++ };
    setOndas((o) => [...o, onda]);
    window.setTimeout(() => setOndas((o) => o.filter((x) => x.id !== onda.id)), 600);
  }
  const entrar = () => {
    sobreRef.current = true;
    setEstado("sobre");
    shader.current?.setSpeed(VELOCIDADE_SOBRE);
  };
  const sair = () => {
    sobreRef.current = false;
    setEstado("repouso");
    shader.current?.setSpeed(VELOCIDADE_REPOUSO);
  };

  // O rótulo existe duas vezes: um invisível, no fluxo, dá a largura; o outro, por cima, é o clicável.
  const rotulo = <span className="bm-rotulo">{children}</span>;
  const classes = ["botao-metal", `bm-${tamanho}`, `bm-${estado}`, chacoalhar && "bm-chacoalhar", largo && "bm-largo", desabilitado && "bm-desabilitado", className].filter(Boolean).join(" ");
  const propsAcao = {
    className: "bm-acao",
    onClick: (e) => {
      clicar(e);
      resto.onClick?.(e);
    },
    onMouseEnter: entrar,
    onMouseLeave: sair,
    onMouseDown: () => setEstado("apertado"),
    onMouseUp: () => setEstado(sobreRef.current ? "sobre" : "repouso"),
  };
  const { onClick: _ignorado, ...outros } = resto;
  const ondasJsx = ondas.map((o) => <OndaLiquida key={o.id} x={o.x} y={o.y} />);

  return (
    <span ref={caixa} className={classes}>
      <span aria-hidden="true" className="bm-aro">
        <span ref={aro} className="bm-aro-shader" />
      </span>
      <span aria-hidden="true" className="bm-pastilha">
        <span className="bm-brilho" />
      </span>
      <span aria-hidden="true" className="bm-medida">
        {rotulo}
      </span>
      {href ? (
        <a href={href} {...propsAcao} {...outros}>
          {rotulo}
          {ondasJsx}
        </a>
      ) : (
        <button type={tipo} disabled={desabilitado} {...propsAcao} {...outros}>
          {rotulo}
          {ondasJsx}
        </button>
      )}
    </span>
  );
}

// A posição da onda vai por CSSOM (style.setProperty), que a CSP da página permite.
function OndaLiquida({ x, y }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.style.setProperty("left", `${x}px`);
    ref.current?.style.setProperty("top", `${y}px`);
  }, [x, y]);
  return <span ref={ref} className="bm-onda" />;
}

export function Seta() {
  return (
    <svg className="bm-seta" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 17 17 7M7 7h10v10" />
    </svg>
  );
}
