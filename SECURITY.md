# Segurança

## Como reportar uma falha

Não abra issue pública para falha de segurança. Use o **Report a vulnerability** (aba Security do repositório no GitHub), com:

- o que você encontrou e o impacto;
- como reproduzir (versão, configuração, passos);
- se possível, uma sugestão de correção.

A resposta inicial vem em até 5 dias úteis. Depois da correção, você recebe o crédito no CHANGELOG, se quiser.

## Versões com correção

| Versão | Recebe correção de segurança |
|---|---|
| 1.x | Sim |

## O que já está no código

- Token obrigatório no transporte HTTP, comparado em tempo constante. No modo hospedado, tokens por cliente guardados só como hash SHA-256.
- Provisionamento com HMAC-SHA256, janela de 5 minutos e idempotência por id de evento.
- Webhooks com segredo no caminho. No modo hospedado, a mensagem só vale para a instância do próprio cliente.
- Proteção contra SSRF ao buscar links da base de conhecimento: só http e https, sem usuário e senha na URL, bloqueio de redes internas, localhost e metadados de nuvem, conferência do IP no momento da conexão (contra DNS rebinding) e redirecionamentos conferidos um a um.
- Arquivos para envio só de dentro de `DATA_DIR` (sem `..`).
- Limite de tamanho no corpo das requisições, CORS desligado por padrão.
- Auditoria sem o texto das mensagens.
- Dados gravados com permissão 0600; contêiner roda com usuário sem privilégios.
- Nenhum segredo no repositório: só o `.env.example` com campos vazios.

## Boas práticas para quem hospeda

- Gere segredos com `openssl rand -hex 32` e não reaproveite entre serviços.
- Deixe a Evolution API e o `/metrics` fora da internet (o `Caddyfile.example` já faz isso).
- Trate a URL `/mcp/<token>` como senha.
- Faça backup de `DATA_DIR` e proteja o backup como protege o servidor.
