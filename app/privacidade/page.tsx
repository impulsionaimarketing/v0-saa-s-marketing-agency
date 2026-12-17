import type { Metadata } from "next"
import { LegalPage } from "@/components/legal/legal-page"

export const metadata: Metadata = { title: "Política de Privacidade | Impulsionaí Marketing" }

export default function PrivacidadePage() {
  return (
    <LegalPage
      title="Política de Privacidade"
      updated="17 de dezembro de 2026"
      summary="Impulsionaí Marketing is a Brazilian social media agency. Our dashboard connects to a client's TikTok or Instagram account only after that client authorizes it. We use the access to publish or send drafts of content the client approved, store the access tokens encrypted, never sell data, and the client can disconnect at any time, which removes the stored tokens."
    >
      <section>
        <h2>1. Quem somos</h2>
        <p>A Impulsionaí Marketing é uma agência de marketing digital. Esta política explica como tratamos os dados quando um cliente conecta uma conta de rede social (como TikTok ou Instagram) ao nosso painel de gestão, para que possamos publicar conteúdo em nome dele.</p>
      </section>
      <section>
        <h2>2. Que dados recebemos</h2>
        <ul>
          <li>Quando o cliente autoriza a conexão com o TikTok: identificador da conta, nome de exibição, foto de perfil e, quando disponível, o @ da conta.</li>
          <li>Chaves de acesso (tokens) fornecidas pelo TikTok para a nossa autorização. Elas ficam guardadas de forma criptografada.</li>
          <li>O conteúdo que o próprio cliente aprova para publicação: vídeos, fotos e legendas.</li>
        </ul>
        <p>Não recebemos a senha do TikTok do cliente. A autorização acontece no próprio TikTok.</p>
      </section>
      <section>
        <h2>3. Para que usamos</h2>
        <ul>
          <li>Mostrar qual conta está conectada.</li>
          <li>Enviar o conteúdo aprovado como rascunho para o app do TikTok, ou publicá-lo diretamente na conta, no horário combinado com o cliente.</li>
          <li>Acompanhar se a publicação foi concluída ou se houve erro.</li>
        </ul>
        <p>Não usamos esses dados para outra finalidade, não vendemos nem compartilhamos com terceiros para publicidade.</p>
      </section>
      <section>
        <h2>4. Compartilhamento</h2>
        <p>Os dados são enviados apenas ao TikTok (ou à rede social conectada), para executar a publicação, e aos provedores de infraestrutura que hospedam nosso sistema, sob dever de confidencialidade. Podemos compartilhar dados se houver obrigação legal.</p>
      </section>
      <section>
        <h2>5. Guarda e segurança</h2>
        <p>Os tokens são armazenados criptografados e usados somente pelo nosso servidor. Mantemos os dados enquanto a conta estiver conectada e durante o contrato com o cliente.</p>
      </section>
      <section>
        <h2>6. Seus direitos</h2>
        <p>Conforme a Lei Geral de Proteção de Dados (LGPD), o titular pode pedir acesso, correção ou exclusão dos seus dados. O cliente pode, a qualquer momento:</p>
        <ul>
          <li>pedir que desconectemos a conta, o que apaga os tokens guardados por nós;</li>
          <li>revogar o acesso do nosso aplicativo nas configurações de segurança do próprio TikTok.</li>
        </ul>
      </section>
      <section>
        <h2>7. Contato</h2>
        <p>Dúvidas e pedidos sobre seus dados: fale com a Impulsionaí Marketing pelos canais de atendimento em <a className="underline" href="https://impulsionaimarketing.com.br">impulsionaimarketing.com.br</a>.</p>
      </section>
    </LegalPage>
  )
}
