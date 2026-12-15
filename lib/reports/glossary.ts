// Explicação, em linguagem de cliente, de cada dado do relatório.
// Usado no relatório (texto pequeno abaixo do nome) e no texto para o WhatsApp.
// A chave é a mesma do snapshot.hidden: m:<métrica> · e:<evento> · s:<seção>

export interface GlossaryEntry {
  /** Nome curto, do jeito que se fala no WhatsApp */
  name: string
  /** O que o número quer dizer */
  help: string
}

const RESULT_HELP: Record<string, string> = {
  conversas: 'Pessoas que clicaram no anúncio e começaram uma conversa com a gente no WhatsApp.',
  compras: 'Vendas concluídas que vieram dos anúncios.',
  leads: 'Pessoas que deixaram o contato (nome, telefone ou e-mail) depois de ver o anúncio.',
  alcance: 'Pessoas diferentes que viram o anúncio pelo menos uma vez.',
}

const FIXED: Record<string, GlossaryEntry> = {
  // Resumo e detalhes
  'm:spend': { name: 'Investimento', help: 'Quanto foi investido em anúncios no período.' },
  'm:cost_per_result': { name: 'Custo por resultado', help: 'Quanto, em média, cada resultado custou. Quanto menor, melhor.' },
  'm:conversion_value': { name: 'Faturamento', help: 'Valor total das vendas registradas a partir dos anúncios.' },
  'm:roas': { name: 'ROAS', help: 'Para cada R$ 1,00 investido, quanto voltou em vendas. Acima de 1x já cobre o investimento.' },
  'm:impressions': { name: 'Impressões', help: 'Quantas vezes o anúncio apareceu na tela das pessoas (a mesma pessoa pode ver mais de uma vez).' },
  'm:clicks': { name: 'Cliques no link', help: 'Quantas vezes as pessoas clicaram no anúncio para ir até o seu WhatsApp, site ou loja.' },
  'm:ctr': { name: 'CTR', help: 'De cada 100 vezes que o anúncio apareceu, quantas viraram clique. Quanto maior, mais interessante o anúncio.' },
  'm:cpc': { name: 'CPC', help: 'Quanto custou, em média, cada clique no anúncio.' },
  'm:cpm': { name: 'CPM', help: 'Quanto custa para mostrar o anúncio 1.000 vezes.' },

  // Conversões
  'e:leads': { name: 'Leads', help: 'Pessoas que deixaram nome, telefone ou e-mail depois de ver o anúncio.' },
  'e:messages': { name: 'Conversas iniciadas', help: 'Pessoas que mandaram mensagem no WhatsApp ou Direct a partir do anúncio.' },
  'e:purchases': { name: 'Compras', help: 'Compras concluídas que vieram dos anúncios.' },
  'e:add_to_cart': { name: 'Colocaram no carrinho', help: 'Pessoas que escolheram um produto e adicionaram ao carrinho.' },
  'e:checkout': { name: 'Iniciaram checkout', help: 'Pessoas que chegaram na parte do pagamento, mas ainda não finalizaram a compra.' },
  'e:page_views': { name: 'Visualizaram a página', help: 'Pessoas que clicaram no anúncio e a página do site abriu por completo.' },

  // Engajamento
  'e:post_engagement': { name: 'Interações com a publicação', help: 'Soma de curtidas, comentários, compartilhamentos e salvamentos.' },
  'e:reactions': { name: 'Reações', help: 'Curtidas e outras reações (amei, uau...) na publicação.' },
  'e:comments': { name: 'Comentários', help: 'Comentários deixados na publicação.' },
  'e:shares': { name: 'Compartilhamentos', help: 'Quantas vezes a publicação foi compartilhada com outras pessoas.' },
  'e:saves': { name: 'Salvamentos', help: 'Pessoas que salvaram a publicação para ver depois. É um sinal forte de interesse.' },
  'e:outbound_clicks': { name: 'Cliques de saída', help: 'Cliques que levaram a pessoa para fora do Instagram/Facebook, como site ou WhatsApp.' },

  // Vídeo
  'e:video_views': { name: 'Visualizações de vídeo (3s)', help: 'Quantas vezes o vídeo foi assistido por pelo menos 3 segundos.' },
  'e:thruplays': { name: 'ThruPlay', help: 'Quantas vezes o vídeo foi assistido por 15 segundos ou até o final, se for mais curto.' },
  'e:video_p25': { name: 'Vídeo assistido 25%', help: 'Pessoas que assistiram pelo menos um quarto do vídeo.' },
  'e:video_p50': { name: 'Vídeo assistido 50%', help: 'Pessoas que assistiram pelo menos metade do vídeo.' },
  'e:video_p75': { name: 'Vídeo assistido 75%', help: 'Pessoas que assistiram pelo menos três quartos do vídeo.' },
  'e:video_p100': { name: 'Vídeo assistido 100%', help: 'Pessoas que assistiram o vídeo até o final.' },

  // Seções
  's:instagram': { name: 'Seguidores do Instagram', help: 'Total de seguidores da conta e quanto mudou desde a leitura anterior.' },
}

/** Nome e explicação de um item. `resultLabel` vem do relatório (conversas, compras, leads, alcance). */
export function glossaryFor(key: string, resultLabel?: string): GlossaryEntry | null {
  if (key === 'm:results') {
    return {
      name: `Resultados${resultLabel ? ` (${resultLabel})` : ''}`,
      help: (resultLabel && RESULT_HELP[resultLabel]) || 'O principal objetivo da campanha, como conversas, compras ou contatos.',
    }
  }
  return FIXED[key] || null
}
