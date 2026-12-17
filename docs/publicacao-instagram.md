# Publicação automática no Instagram

Agendada no site → o n8n chama o site a cada 2 minutos → o site envia ao Instagram pela ponte do n8n.
O token do Meta fica só no n8n.

## Ativar (uma vez)

1. **Supabase** > SQL Editor: rodar `scripts/add-publications-instagram-publishing.sql`.
2. **Site**: publicar esta versão (push na `main`). `REPORTS_CRON_SECRET` precisa existir na Vercel.
3. **n8n**: importar `n8n/instagram-publicar.json`.
   - Em *Config relógio* e *Config ponte*, colar o valor de `REPORTS_CRON_SECRET` no campo `cronSecret`.
   - Em *Enviar ao Meta* e *Consultar Meta*, escolher a mesma credencial Facebook Graph API dos outros fluxos do Instagram.
   - Ativar o fluxo.
4. **Meta**: o token dessa credencial precisa de `instagram_basic`, `instagram_content_publish`,
   `pages_show_list` e `pages_read_engagement`, com acesso às páginas dos clientes.

O aviso no topo da tela **Publicações** diz o que ainda falta.

## Primeiro teste

Criar uma publicação de imagem na conta da própria Impulsionaí, marcar **Pronta** e clicar **Publicar agora**.

## Regras

- Imagem só em JPG (o site converte no envio). Reels e Story em MP4/MOV, 9:16.
- Imagem de feed entre 4:5 e 1,91:1; fora disso o Instagram recusa.
- Carrossel: 2 a 10 arquivos.
- Editar uma publicação agendada exige salvar de novo (a assinatura é refeita).
- Horário perdido por mais de 12 horas não é publicado: vira **Falhou**.
- Falha nunca é repetida sozinha, para não duplicar post.
- O link da mídia (MinIO) precisa abrir sem login.

## Collab, marcação e automação por pasta

- Rodar `scripts/add-publications-options.sql` no Supabase antes de usar collab ou marcação.
- Collab: até 3 perfis, em imagem, carrossel e Reels. O convidado precisa aceitar. Story não tem collab.
- A automação por pasta usa a mesma fila das Publicações (`notes = folder:<automação>:<mídia>`).
  Automações criadas antes só entram na fila depois de abrir a pasta e salvar a programação.
- O fluxo antigo "Stories Automáticos" do n8n deve continuar desligado, para não duplicar envio.

---

## TikTok (publicação pela mesma fila)

Código: `lib/publishing/tiktok.ts` (passo a passo), `tiktok-client.ts` (OAuth e chamadas), `tiktok-crypto.ts` (tokens criptografados e links assinados), rotas em `app/api/tiktok/`.

**Configurar uma vez**
1. Supabase > SQL Editor: rodar `scripts/add-tiktok.sql`.
2. Vercel > variáveis de ambiente: `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` (e, se quiser chave própria para os tokens, `TIKTOK_TOKEN_KEY`; sem ela usa `REPORTS_CRON_SECRET`).
3. TikTok for Developers: produtos Login Kit e Content Posting API; escopos `user.info.basic`, `video.upload`, `video.publish`; Redirect URI `https://dashboard.impulsionaimarketing.com.br/api/tiktok/callback`.
4. Verificar no TikTok o endereço dos arquivos (`https://s3.impulsionaimarketing.com.br/upload-dashboardimpulsionai/publications/`): o TikTok só lê mídia de endereço verificado.

**Conectar uma conta**: Publicações > Contas TikTok > escolher o cliente > copiar o link e mandar ao cliente (vale 7 dias).

**Modos**: rascunho (cai na caixa de entrada do app da conta, sem auditoria) e direto (precisa da auditoria do TikTok; antes disso sai como "só eu").

**Limites**: sem agendamento nativo (a fila do site agenda), sem link e sem marcação de perfil; carrossel só de fotos (2 a 35, JPG/WebP); sem Story.
