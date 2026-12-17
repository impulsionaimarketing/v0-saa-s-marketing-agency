import type { Metadata } from "next"
import { LegalPage } from "@/components/legal/legal-page"

export const metadata: Metadata = { title: "Termos de Uso | Impulsionaí Marketing" }

export default function TermosPage() {
  return (
    <LegalPage
      title="Termos de Uso"
      updated="17 de dezembro de 2026"
      summary="These terms apply to clients of Impulsionaí Marketing who connect a social media account (such as TikTok) to our dashboard. By connecting, the client authorizes us to send drafts or publish the content the client approved. The client stays responsible for their content and can revoke access at any time."
    >
      <section>
        <h2>1. Aceitação</h2>
        <p>Ao conectar uma conta de rede social ao painel da Impulsionaí Marketing, o cliente declara que leu e aceita estes Termos e a nossa <a className="underline" href="/privacidade">Política de Privacidade</a>.</p>
      </section>
      <section>
        <h2>2. O serviço</h2>
        <p>O painel permite que a agência organize, agende e publique conteúdo nas contas de redes sociais dos seus clientes, por meio das interfaces oficiais de cada rede. Para o TikTok, o conteúdo pode ser enviado como rascunho ao app da conta ou publicado diretamente.</p>
      </section>
      <section>
        <h2>3. Autorização do cliente</h2>
        <ul>
          <li>A conexão só acontece depois que o titular da conta autoriza o nosso aplicativo no TikTok.</li>
          <li>Publicamos somente o conteúdo que o cliente aprovou.</li>
          <li>O cliente pode revogar a autorização a qualquer momento, no TikTok ou pedindo que desconectemos a conta.</li>
        </ul>
      </section>
      <section>
        <h2>4. Responsabilidades</h2>
        <ul>
          <li>O cliente é responsável pelo conteúdo aprovado e por ter os direitos sobre imagens, vídeos, músicas e textos.</li>
          <li>O conteúdo deve respeitar a lei e as regras da comunidade e os termos do TikTok.</li>
          <li>A Impulsionaí Marketing não garante alcance ou resultado das publicações, e a disponibilidade depende também das plataformas de terceiros.</li>
        </ul>
      </section>
      <section>
        <h2>5. Limites do serviço</h2>
        <p>Podemos suspender a publicação se houver suspeita de uso indevido, descumprimento destes Termos ou das regras do TikTok. Também podemos alterar ou encerrar funcionalidades quando a rede social mudar suas regras.</p>
      </section>
      <section>
        <h2>6. Alterações</h2>
        <p>Estes Termos podem ser atualizados. A data da última atualização fica no topo desta página.</p>
      </section>
      <section>
        <h2>7. Contato e foro</h2>
        <p>Atendimento pelos canais em <a className="underline" href="https://impulsionaimarketing.com.br">impulsionaimarketing.com.br</a>. Estes Termos seguem a lei brasileira.</p>
      </section>
    </LegalPage>
  )
}
