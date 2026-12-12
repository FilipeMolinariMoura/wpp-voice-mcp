# Vozes

O `enviar_audio` transforma texto em áudio de WhatsApp (aparece como mensagem de voz, com "gravando áudio..." antes). Você escolhe o provedor no `.env` com `TTS_PROVIDER`.

## Comparação

| | Kokoro (local) | Fish Audio | ElevenLabs |
|---|---|---|---|
| `TTS_PROVIDER` | `openai` | `fish` | `elevenlabs` |
| Custo | Grátis, roda no seu servidor | Tem plano gratuito | Pago, com a sua chave |
| Qualidade em pt-BR | Boa | Muito boa | Excelente |
| Clonar a sua voz | Não | Pelo painel do Fish (use o id em `FISH_VOICE_ID`) | Sim, com `clonar_minha_voz` |
| Precisa de internet | Não | Sim | Sim |
| Seus textos saem do servidor | Não | Sim | Sim |

## Kokoro (grátis, local)

Suba o perfil do compose:

```bash
docker compose --profile kokoro up -d
```

```dotenv
TTS_PROVIDER=openai
OPENAI_TTS_URL=http://kokoro:8880/v1
OPENAI_TTS_MODEL=kokoro
OPENAI_TTS_VOICE=pf_dora   # ou pm_alex, pm_santa
```

Qualquer servidor compatível com `POST /v1/audio/speech` funciona com essas mesmas variáveis.

## Fish Audio

```dotenv
TTS_PROVIDER=fish
FISH_API_KEY=
FISH_VOICE_ID=       # id do modelo de voz no painel do Fish
FISH_MODEL=s2.1-pro-free
```

## ElevenLabs e voz clonada

```dotenv
TTS_PROVIDER=elevenlabs
ELEVENLABS_API_KEY=
ELEVENLABS_VOICE_ID=          # opcional: voz padrão
ELEVENLABS_MODEL=eleven_multilingual_v2
```

### Clonar a sua voz, passo a passo

1. No WhatsApp, abra a conversa com **o seu próprio número**.
2. Grave de 3 a 6 áudios, **1 a 3 minutos no total**, lendo um texto qualquer em voz natural, num lugar silencioso.
3. No assistente, peça: **"clona a minha voz, eu autorizo"**.
4. O assistente chama `clonar_minha_voz` com `consentimento: true`. O servidor pega só os áudios que **você** mandou na conversa com você mesmo, envia para a ElevenLabs e passa a usar a voz nova.

Também dá para mandar um arquivo seu (`origem: "url"` ou `"base64"`).

### Regras da clonagem

- **Só a sua voz.** O servidor exige `consentimento: true`, registra a data do consentimento e recusa áudios de contatos. Não use arquivo com a voz de outra pessoa.
- A ElevenLabs pode pedir verificação da voz. Se pedir, o retorno avisa e você confere no painel ou no e-mail.
- Para trocar de volta: `escolher_voz` com o id de outra voz (veja `listar_vozes`).

## Escrever para ser ouvido

O assistente recebe esta orientação, mas vale saber:

- Frases curtas, sem emoji, sem markdown e sem link (link não se fala).
- Números por extenso quando soar melhor ("trinta reais" em vez de "R$ 30,00").
- Siglas como se falam: "i-á" para IA.

## Transcrição

Áudios recebidos aparecem transcritos no `ler_conversa`, e o atendente transcreve antes de responder.

| `STT_PROVIDER` | Como |
|---|---|
| `openai` | Whisper local pelo perfil `whisper` do compose (`OPENAI_STT_URL=http://whisper:8000/v1`) ou qualquer servidor com `/v1/audio/transcriptions` |
| `elevenlabs` | Usa a mesma `ELEVENLABS_API_KEY` (`ELEVENLABS_STT_MODEL=scribe_v1`) |
| `none` | Sem transcrição: o assistente vê só que existe um áudio |

As transcrições ficam em cache: o mesmo áudio não é transcrito duas vezes.

## Consumo

No modo hospedado (ou com `ENFORCE_USAGE_LIMITS=true`), cada caractere sintetizado conta para `LIMIT_TTS_CHARS_MONTH` (padrão 20.000, cerca de 20 minutos de áudio). A ferramenta `status` mostra quanto já foi usado no mês.
