/* Mede uma gravação no próprio navegador, antes de gastar uma criação de voz: duração da fala, volume,
   ruído de fundo e estouro. Recebe as amostras (-1 a 1) e devolve os números e o que dizer para a pessoa. */
export const FALA_MINIMA = 11;

const db = (x) => 20 * Math.log10(Math.max(x, 1e-6));

export function medirFala(amostras, taxa) {
  const passo = Math.max(1, Math.round(taxa * 0.05));
  const blocos = [];
  let estourou = 0;
  for (let i = 0; i + passo <= amostras.length; i += passo) {
    let soma = 0;
    for (let j = i; j < i + passo; j++) {
      const v = amostras[j];
      soma += v * v;
      if (v > 0.985 || v < -0.985) estourou++;
    }
    blocos.push(Math.sqrt(soma / passo));
  }
  if (!blocos.length) return { fala: 0, volume: -120, fundo: -120, ruido: false, problema: "curto" };
  const ordem = [...blocos].sort((a, b) => a - b);
  const em = (p) => ordem[Math.min(ordem.length - 1, Math.floor(ordem.length * p))];
  const volume = db(em(0.9));
  const fundo = db(em(0.08));
  // Conta como fala o que fica a até 22 dB do trecho mais alto; pausas e respiros ficam de fora.
  const corte = em(0.9) * 0.08;
  const fala = (blocos.filter((b) => b > corte && b > 0.002).length * passo) / taxa;
  const distancia = volume - fundo;
  let problema = null;
  if (volume < -42) problema = "baixo";
  else if (estourou / amostras.length > 0.002) problema = "estourado";
  else if (distancia < 12) problema = "barulho";
  else if (fala < FALA_MINIMA) problema = "curto";
  return { fala, volume, fundo, ruido: distancia < 28, problema };
}

export const RECADO = {
  baixo: "Ficou baixo. Chegue mais perto do microfone e grave de novo.",
  estourado: "O som estourou. Afaste um pouco o microfone e grave de novo.",
  barulho: "Tem barulho ao fundo. Vá para um lugar mais quieto e grave de novo.",
  curto: "Ficou curto. Leia o trecho inteiro, sem pressa.",
};

/** Junta os canais num só e mede. Navegador que não abre o formato não bloqueia a pessoa. */
export async function medirArquivo(blob) {
  const ctx = new AudioContext();
  try {
    const som = await ctx.decodeAudioData(await blob.arrayBuffer());
    return { ...medirFala(som.getChannelData(0), som.sampleRate), total: som.duration };
  } catch {
    return null;
  } finally {
    ctx.close().catch(() => {});
  }
}
