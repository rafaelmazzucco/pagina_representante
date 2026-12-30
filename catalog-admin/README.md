# Conecta Acabamentos — catálogo interno v0.5.0

Módulo independente do site institucional que está em revisão. Não publica páginas, não altera o sitemap e não calcula o Índice Conecta. Dados privados de pesquisa e links reais não são versionados no GitHub. O arquivo de importação é entregue separadamente.

## Executar em homologação
Requer Node.js 24. Usa SQLite via módulo nativo node:sqlite, sem instalação de dependências.
- Defina ADMIN_USER (opcional; padrão admin) e ADMIN_PASSWORD com senha exclusiva de pelo menos 16 caracteres.
- Defina CATALOG_STORAGE para uma pasta local de dados exclusiva. Em desenvolvimento, a omissão usa storage/ dentro deste módulo.
- npm test
- npm start
- Acesse http://localhost:3000/admin/. HTTP exclusivo para teste local; use HTTPS no servidor.

Importe pelo botão **Importar pesquisa** o JSON privado entregue para o usuário (formato observacoes). A importação é transacional e idempotente por identificador de observação. O grupo de modelo é preliminar: não agrega variantes nem contagens de opiniões. A primeira versão guarda um cadastro por observação inicial, com histórico de consultas e de condições comerciais. Campos vazios significam dados desconhecidos, não zero.

## Hostinger — configuração de homologação
Não apontar o domínio definitivo ou substituir o portal anterior até aprovação da interface pública. Use Node.js 24, aplicação do lado do servidor, raiz catalog-admin/ (ou raiz do ZIP dedicado), comando npm start, arquivo de entrada index.js. Framework: Outro / aplicação Node.js. O build apenas verifica a sintaxe; não gera dist/; se o campo de saída for obrigatório, confirme a opção do painel para servir o aplicativo no servidor. O provedor fornece PORT. Use um domínio temporário ou subdomínio dedicado, HTTPS ativo e acesso restrito.
- NODE_ENV=production
- ADMIN_ORIGIN=https://[host de homologação] (sem barra final)
- ADMIN_USER (nome privado)
- ADMIN_PASSWORD (senha forte, exclusiva, mínimo 16 caracteres; somente nas variáveis de ambiente)
- CATALOG_STORAGE (caminho absoluto de diretório privado e persistente, fora da pasta substituída em deploy; permissões restritas).

**Antes de colocar dados reais no ambiente**: confirmar com a hospedagem que a pasta não é substituída durante builds, não é acessível publicamente, suporta SQLite WAL e sobrevive ao redeploy. Usar uma única instância de servidor com volume persistente. Se não houver garantia, transferir camada de armazenamento a MySQL gerenciado antes do deploy. Testar autenticação HTTPS, importação, persistência após restart/redeploy, backup e recuperação. Não armazenar dados em GitHub.

O domínio raiz retorna uma página de estado sem dados e sem indexação para validar a implantação; a única UI de catálogo é /admin/ com autenticação. Rotas desconhecidas retornam 404. /health retorna somente estado do serviço. O painel usa Basic Auth (somente HTTPS em hospedagem), comparação constante, limite de tentativas, token CSRF, validação de origem, revisões otimistas, respostas sem cache e noindex. A infraestrutura de homologação ainda precisa de revisão de segurança, backups e teste de restauração.

## Dados e monetização
- Cadastro: categoria, ID externo e tipo, grupo comparável, agrupamento preliminar, características, fonte técnica, autorização de imagens e etapa.
- Observação: data, origem, URL, preço, avaliação, quantidade, vendas exibidas, vendedor, disponibilidade, escopo e notas.
- Condições de afiliação: link oficial sem reescrita, comissão, janela 24h/168h/desconhecida, data e vigência se informada, destino, fonte e elegibilidade. Cada alteração cria um registro histórico, não sobrescreve o anterior. O percentual fica vazio quando não há evidência; o painel mostra o último registro inserido, não uma garantia de taxa vigente.
- Em 28/12/2026, mudança anunciada para 11/01/2027; as duas janelas devem ser confirmadas no painel do Mercado Livre, com os respectivos percentuais específicos. Nenhum percentual futuro é preenchido automaticamente. Não há integração com a API do programa nem scraping, e não há simulação de vendas como receita real.
- Controle editorial: validação técnica e observação de anúncio são pré-requisitos para etapa conferido. Não há publicação nem score. Comissão não interfere em critérios editoriais.

## Backup
O botão Exportar backup gera o histórico completo em JSON para auditoria. A restauração automática pelo painel ainda não está implementada. Para recuperação integral de SQLite, mantenha backups consistentes da base no armazenamento privado (SQLite backup API ou cópia com serviço parado e checkpoint confirmado). Não copie apenas o arquivo .sqlite de um processo ativo em WAL. Implemente e valide restauração e backups do provedor antes da produção.

## Testes
npm test verifica importação e deduplicação, persistência, histórico, registro de valores nulos, bloqueio de links externos, validação editorial, controle de revisão, autenticação, CSRF/origem e exportação. A interface foi construída em CSS responsivo; homologação visual em navegador e publicação real são passos separados.

## v0.3.0 — evidências editoriais (homologação)
Cria uma tabela adicional de revisões editoriais (migração aditiva e automática); não altera nem reinicializa as tabelas anteriores. Cada revisão guarda data, situação, fonte e evidência descritiva de cada uma das seis dimensões, além de declaração de vínculo e notas. O indicador 0–6 é apenas contagem de critérios documentados pelo operador: não representa nota, confiança, qualidade ou elegibilidade de publicação. Os pesos propostos são informativos; nenhum cálculo liberado. Não há validação automática da autenticidade de fonte ou do escopo de avaliação. Dados de afiliação permanecem separados. Revisões representam o que foi registrado na data, não a confirmação de atualidade; conferir antes de usar. O backup JSON schemaVersion 2 inclui editorialHistory, sem restaurador automático. Antes de implantar, exportar JSON e realizar backup consistente de SQLite em armazenamento privado.


## v0.4.0 — curadoria assistida, fila e lotes

- Fila privada calculada no servidor a partir do catálogo em cada consulta. Os prazos operacionais iniciais são 7 dias para conferir ofertas e 30 dias para revisão editorial; não são exigências do Mercado Livre nem garantias de atualidade. Prioridade por quantidade de pendências, **não** por qualidade, comissão ou ranking. Nenhum produto se torna publicável nesta versão.
- `Exportar fila` cria um JSON com IDs do catálogo, grupo comparável, URL pública se confirmada pela estrutura e pendências. Não inclui links comerciais de afiliado, comissão, senha, notas privadas nem histórico completo. A pesquisa pode ser realizada fora do painel e devolvida em um lote, evitando copiar dados individualmente.
- `Importar lote de evidências` aceita `conecta-pesquisa-v1`, apresenta prévia sem escrita, indica erros e duplicatas e exige confirmação. Cada alteração é atômica, conferida pelo ID + tipo exato de página; se houver duplicatas de cadastro, use `productId`. O token protege contra alterações entre prévia e confirmação. Não muda notas, ficha já conferida, condições de afiliação, status do produto ou conteúdo público. Um resultado indexado nunca vira uma oferta atual. As fichas são candidatas até revisão humana.
- O módulo de revisão apresenta sugestões para campos vazios, com status `em_analise`. Se houver mais de uma ficha candidata para o mesmo critério, revise as alternativas separadamente em vez de promover uma automaticamente. Não copia avaliações de uma página para outra nem presume correspondência de modelos, e não recupera automaticamente imagens ou opiniões de compradores.
- As consultas de mercado recebidas em lote devem distinguir `indice_web` de `anuncio_verificado` (consulta direta com confirmação explícita da identidade). A validação estrutural da URL/ID não prova que o conteúdo fornecido é verdadeiro. Registre data, fonte, escopo, vendedor, preço, disponibilidade apenas se observados. A condição `documentado` só é atribuída por revisão humana. A data de consulta é a data da observação, nunca a data de publicação ou da indexação se desconhecida.
- O backup JSON sobe para schemaVersion 3, incluindo `researchEvidence`. Antes da migração, o servidor cria automaticamente um backup SQLite consistente via `VACUUM INTO` síncrono do SQLite na pasta privada `CATALOG_STORAGE/backups/`, valida `PRAGMA quick_check` e só então migra. A operação requer permissão de escrita e espaço livre; falha de backup impede a inicialização para não avançar a migração. O arquivo preserva a base anterior e deve permanecer privado. Nenhuma restauração automática em produção é executada.

### Formato de lote

```json
{"schema":"conecta-pesquisa-v1","records":[{"kind":"technical","externalId":"MLB12345678","idType":"catalog_product_page","date":"2026-12-28","sourceUrl":"https://example.com/ficha","criterion":"material","summary":"Exemplo fictício, não importar como dado real","modelReference":"SKU informado na fonte","matchLevel":"candidato","matchNotes":"Confirmar código com o anúncio"}]}
```

Tipos de identidade: `catalog_product_page` (`/p/MLB...`), `user_product_page` (`/up/MLBU...`), `item` (URL de anúncio `produto.mercadolivre.com.br/MLB-...`). Não misturar esses identificadores. Registros técnicos aceitam material, funcionalidade e instalação. `matchLevel` é `candidato` ou `codigo_coincidente` (ainda sujeito a revisão). Para `kind: market`, use `source` (indice_web/anuncio_verificado), `sourceUrl`, `date`, `notes`, `price`, `rating`, `reviewCount`, `reviewScope` (produto/variante/anuncio/agregado/desconhecido), `seller`, `soldLabel`, `availability` (desconhecida/disponivel/indisponivel) e `identityConfirmed: true` somente se consultado diretamente e a identidade foi verificada. Valores desconhecidos são nulos; nunca inferir estoque, notas ou opinião. O lote é de até 500 registros e 1,8 MB para importação no painel.

### CLI para processamento de arquivos privados (opcional)

Execute a partir da raiz `catalog-admin` com o mesmo `CATALOG_STORAGE` absoluto e privado. A CLI não faz requisições de rede nem lê credenciais de marketplace. Não coloque o catálogo, lotes privados ou backups no Git.

```
npm run research -- queue /caminho/privado/fila.json
npm run research -- preview /caminho/privado/lote.json
CONFIRM_RESEARCH_IMPORT=yes npm run research -- import /caminho/privado/lote.json
```

A integração oficial com o Mercado Livre **não está ativa**. A documentação oficial informa que as APIs de gestão de afiliados não estão disponíveis e que o uso de API de vendedores exige aplicação aprovada e autorização: https://developers.mercadolivre.com.br/pt_br/publicacao-de-produtos/crie-uma-aplicacao-no-mercado-livre . O endpoint de opiniões usa token OAuth e ID de item ativo; não equivale a uma autorização geral para coleta em massa ou para recomendar produtos de terceiros: https://developers.mercadolivre.com.br/pt_br/opinioes-sobre-um-produto . Não usar credenciais de outra operação comercial, geração automática de links, scraping não autorizado ou contagens de avaliações fora de escopo. A automação atual processa os dados coletados por fontes permitidas; não simula uma integração inexistente.

## v0.4.1 — compatibilidade LiteSpeed/Hostinger

O carregador `require()` do LiteSpeed não aceita ESM com `await` no nível superior. O backup pré-migração agora usa `VACUUM INTO` síncrono e consistente, inclusive para dados confirmados em WAL, com verificação de integridade antes de iniciar o servidor. Nenhuma alteração de esquema ou configuração adicional.

## v0.5.0 — Índice Conecta v1.0: calibração interna

A documentação entregue em 28/12/2026 define uma metodologia em **proposta para calibração**: 24 subcritérios, seis pesos que somam 100 pontos e uma amostra planejada de 50 gabinetes (10/15/15/7/3 por faixa de largura). Os 50 registros recebidos estão vazios; não se importam como produtos. O painel conta separadamente cadastros, grupos preliminares de modelos candidatos e produtos validados (zero). Uma faixa fora do plano ou grupo com medidas conflitantes não conta como candidato daquela faixa. Nenhum grupo preliminar comprova identidade ou equivalência.

`indice.mjs` implementa as fórmulas determinísticas: média bayesiana, pontos de média ajustada, volume de avaliações, ponderação temporal, tabela de montagem, valor por custo completo, agregação de pontos verificados e confiança quando os componentes estiverem definidos. Cálculos isolados são experimentais. O diagnóstico executa apenas média ajustada/volume a partir da consulta direta mais recente, identificada e com escopo confirmado, nos últimos 30 dias (política operacional existente). Não converte evidências técnicas candidatas, resultados indexados, avaliações agregadas, comissões ou ausência de informação em notas. Só a média ajustada contribui para cobertura experimental, de até 20 pontos. A nota integral, confiança, classificações, ranking e publicação ficam indisponíveis enquanto as rubricas, agregações, requisitos essenciais, empates e amostra não forem validados. A calibração é restrita a gabinetes; outras categorias deverão ter regras próprias.

O export autenticado `/admin/api/indice/export` gera diagnóstico privado sem termos comerciais ou links de afiliados. Consulta manual direta agora exige confirmação explícita de identidade, URL exata e permite registrar escopo estrutural. Registros antigos não recebem confirmação retroativa. A atualização mantém SQLite schema 4; não altera nem cria registros de validação e não requer reimportação. Todos os novos endpoints são privados; o carregamento via `require()` e a inicialização síncrona da Hostinger continuam preservados.

## v0.6.0 — vitrine de afiliados, sem avaliação técnica obrigatória

A página pública apresenta os guias de compra por categoria, uma seleção de produtos autorizados e navegação filtrada por nome, categoria e largura opcional. Preços e avaliações são consultados diretamente no Mercado Livre; o Conecta não copia avaliações, não calcula nota própria e não faz ranking por comissão. Os links saem diretamente para o destino informado pelo titular, com `rel="sponsored noopener noreferrer"`. As imagens existentes da identidade e das categorias são ilustrativas, não fotografias de produtos anunciados.

Na lista privada, **Publicar produto** abre um formulário curto: conferir o produto e o link de afiliado oficial (preferencialmente meli.la), informar largura somente se conhecida e marcar a confirmação. O titular pode retirar a publicação a qualquer momento sem excluir o histórico. Não se autodivulga nenhum cadastro ou link importado. A vitrine é uma projeção restrita a nome, categoria, largura aprovada e link; preços, avaliações, comissão, janela, identidade externa, evidências e notas internas não são expostos. Uma alteração da identidade, arquivamento ou novo link não confirmado interrompe a publicação. O armazenamento SQLite e schema 4 permanecem os mesmos, com autorização de publicação adicionada ao documento já existente. A inicialização permanece síncrona e compatível com LiteSpeed.

A curadoria técnica e o Índice Conecta ficam disponíveis em "Pesquisa técnica e Índice Conecta (opcional)", sem bloquear publicação. O sitemap contém apenas rotas públicas e inclui a lista de ofertas quando houver produtos. Filtros e área administrativa não são indexáveis. O site não ativa AdSense, analytics, comentários ou cookies próprios nesta versão: será necessário configurar conta, aprovação e os requisitos aplicáveis de privacidade antes de instalar publicidade ou mensuração de terceiros.

Referências oficiais verificadas na etapa anterior:
- https://developers.google.com/search/docs/essentials/spam-policies — evitar afiliação de pouco valor original; navegação/comparações úteis.
- https://developers.google.com/search/docs/crawling-indexing/qualify-outbound-links?hl=pt-BR — identificar links pagos com sponsored.
- https://support.google.com/adsense/answer/7299563?hl=pt-BR — conteúdo original e navegação clara antes do pedido de aprovação.

## v0.7.0 — vitrine mobile-first e importação pelo link

- Home com busca, categorias, banner compacto e cards de produtos publicados; detalhes e fotos do próprio anúncio quando disponíveis e autorizados. Guias separados da vitrine.
- Página Sobre com a formação e a atuação profissional de Rafael Mazzucco, incluindo declaração dos vínculos com Mazzu, Liga Acabamentos e Villacubas.
- **Importar do Mercado Livre** em /admin/: cole o link de afiliado; se o encurtador levar a um perfil intermediário ou produto de catálogo sem item específico, cole também o link direto do anúncio. A consulta usa apenas a API oficial de leitura. Não acessa conta comercial Mazzu nem extrai dados de páginas por scraping.
- Revise a prévia, confirme a correspondência do link e a autorização de reutilização de fotos/descrição; salve como rascunho ou publique. O link de afiliação original permanece separado da URL do anúncio. O cadastro anterior permanece, inclusive suas observações e evidências. Uma nova importação do mesmo item evita duplicidade.
- Avaliações de compradores são identificadas como provenientes do Mercado Livre, nunca como uma nota do Conecta. Preço observado expira para exibição após 24 horas e avaliação após 7 dias. Nesta versão, nova consulta pelo admin atualiza os dados; ainda não há rotina periódica.
- A importação não pressupõe autorização de uso público de fotos/descrição. Se não confirmada, os textos e imagens ficam restritos ao cadastro.
- Para habilitar a integração, crie/autorize uma aplicação própria para o Conecta no portal de desenvolvedores. O titular deve assegurar que as permissões permitem a consulta de anúncios de terceiros e uso pretendido. **Não utilize token da Mazzu nem envie segredo no chat ou GitHub**.
- Variáveis de ambiente: `ML_ACCESS_TOKEN` (token de teste temporário); para renovação, `ML_CLIENT_ID`, `ML_CLIENT_SECRET` e `ML_REFRESH_TOKEN` (refresh token inicial obtido com autorização OAuth). A API renova o token e armazena o par rotacionado em `CATALOG_STORAGE/market-token.json` com permissão 0600. Não incluir esse arquivo em backup exportável ou Git. A partir de v0.7.1, autorize pelo painel conforme instruções abaixo; não é mais necessário fornecer o refresh token inicial manualmente. A renovação é coordenada por lock no diretório persistente.
- Sem credenciais, a vitrine e os cadastros existentes continuam funcionando; o importador apresenta erro explícito. O endpoint não promete disponibilidade de atributos, fotos, reviews ou descrição em anúncios cujo acesso não seja autorizado.
- Ver documentação oficial: https://developers.mercadolivre.com.br/pt_br/publicacao-de-produtos ; https://developers.mercadolivre.com.br/pt_br/api-docs-pt-br/descricao-de-produtos ; https://developers.mercadolivre.com.br/pt_br/autenticacao-e-autorizacao ; https://developers.mercadolivre.com.br/pt_br/opinioes-sobre-um-produto .

## v0.7.1 — autorização OAuth do Conecta

1. Crie aplicação própria no DevCenter do Mercado Livre, não Mercado Pago. Use somente leitura, acesso offline e permissão funcional Publicação e sincronização (consulta de anúncios). Não habilite escrita opcional. Se a permissão funcional obrigatória de Usuários exigir leitura e escrita, preserve as demais permissões no mínimo necessário.
2. Configure a Redirect URI exatamente como `https://conectaacabamentos.com.br/admin/api/market/oauth/callback`, com PKCE habilitado (S256). Não inclua barra final. O domínio corresponde a `ADMIN_ORIGIN` já utilizado pelo painel.
3. Na Hostinger, mantenha as variáveis existentes e adicione `ML_CLIENT_ID` (App ID) e `ML_CLIENT_SECRET` (Client Secret) diretamente nas variáveis de ambiente. Não publique no GitHub, não envie no chat. Não é necessário definir `ML_REFRESH_TOKEN` ou `ML_ACCESS_TOKEN` para a nova autorização.
4. Implante a versão que retorna 0.7.1 em /health, entre em /admin/ e clique **Conectar Mercado Livre**. Autorize com a conta proprietária do Conecta; jamais com a conta comercial Mazzu. O callback valida state de uso único, troca o code com PKCE e redireciona ao admin, sem exibir tokens. Em caso de erro, reinicie a conexão.
5. O token e a rotação de refresh ficam apenas no diretório persistente privado `CATALOG_STORAGE`, com permissões de arquivo 0600 e coordenação entre processos. Revogação ou alteração de senha pode exigir nova autorização. Confirme a conexão real antes de importar; o código não garante que a plataforma permita consultar anúncios de terceiros ou reutilizar conteúdo.
6. Primeiro teste: use o link de afiliado fornecido pelo titular e, se necessário, o link direto do mesmo anúncio. Revise a prévia e confirme autorização de uso de imagens/descrição antes de publicá-lo.

Documentação: https://developers.mercadolivre.com.br/pt_br/autenticacao-e-autorizacao ; https://developers.mercadolivre.com.br/pt_br/permissoes-funcionais .

## v0.7.2 — callback obrigatório no DevCenter
Informe `https://conectaacabamentos.com.br/api/mercadolivre/notificacoes` como URL de notificações. A rota pública responde HTTP 200 ao POST, GET e HEAD e não armazena nem processa os dados recebidos. Nenhum tópico precisa ser inscrito neste momento. Essa rota não é a URI de retorno OAuth. Implante a versão 0.7.2 antes de efetuar eventual verificação da URL pelo Mercado Livre.

## v0.7.3 — preparação da verificação Google
- Configure `GOOGLE_ADSENSE_PUBLISHER_ID` com seu identificador de editor `pub-...` ou `ca-pub-...` (16 dígitos), obtido no Google AdSense. O domínio publica a metatag `google-adsense-account` e o arquivo `/ads.txt` com a linha oficial. Sem ID válido, não publica uma autorização fictícia.
- Opcional: `GOOGLE_SITE_VERIFICATION` recebe somente o valor de content da metatag Search Console para propriedade de prefixo; para propriedade de domínio, prefira a verificação via TXT DNS da Hostinger. Envie `https://conectaacabamentos.com.br/sitemap.xml` depois de verificar a propriedade.
- A configuração NÃO ativa anúncios, rastreamento ou cookies. A aprovação no AdSense, políticas, consentimento aplicável e implementação dos anúncios são etapas posteriores. Não solicite revisão de uma vitrine vazia ou com conteúdo insuficiente.

## v0.7.4 — Analytics do Conecta
- Identificador público da propriedade GA4: `G-TT935L9RQP` (somente Conecta Acabamentos). Não é necessário configurar uma nova variável na Hostinger.
- Modo de consentimento básico: nenhum script ou cookie do Google Analytics é carregado antes do aceite explícito. Recusar não impede navegação; Preferências de cookies no rodapé reabre a escolha. Revogação impede novos eventos e remove os cookies GA que o site controla.
- Medição otimizada do fluxo deve permanecer desligada. Eventos próprios: `page_view`, `product_view` e `affiliate_click`. Os dois últimos incluem `product_id`, `product_name`, `product_category` e `merchant`; não são vendas nem comissões. Não enviamos nos eventos próprios o termo de pesquisa, parâmetros de URL, fragmentos ou URL do afiliado. Os recursos de publicidade e Google Signals permanecem desligados. O admin não recebe Analytics.
- No GA4: depois de observar eventos reais, marque `affiliate_click` como evento principal (se desejado) e crie dimensões personalizadas no escopo do evento para produto/categoria. Valide em Tempo real usando uma visita própria com consentimento e clique real quando um produto estiver publicado. Não clique em publicidade nem efetue compra de teste para gerar comissão.
- A página de privacidade foi atualizada para a coleta de análise; antes do AdSense, revisar consentimento de publicidade e requisitos aplicáveis (incluindo CMP quando exigida). Nenhum anúncio é ativado nesta versão.

## v0.8.0 — Cadastro visual e fotos próprias
- Novo produto ou edição na lista abre um formulário único, com fotos locais, escolha da capa, descrição, ficha técnica, link, prévia e escolha explícita entre rascunho e publicação. Importação Mercado Livre continua disponível; salvar importação como rascunho abre a edição. O botão Dados avançados preserva o fluxo técnico anterior.
- Até seis imagens JPG/PNG/WebP na entrada; o navegador converte para JPEG de até 240 KB e 1.400 px. Originais permanecem com o operador. A API valida imagens, grava os bytes no SQLite privado, e serve somente fotos autorizadas de produtos publicados; rascunhos exigem autenticação. O titular precisa ter direitos de publicação dos textos e fotos.
- Migração aditiva: schema SQLite 5 e export JSON 4 (inclui imagens codificadas em base64). O backup automático anterior à migração fica em CATALOG_STORAGE/backups. As mesmas variáveis da Hostinger são usadas.
- Preço manual somente quando conferido pelo titular; deixa de aparecer após 24h. Nenhuma avaliação inventada. Painéis, rodapés e outros ficam preservados no acervo interno, mas fora da navegação e publicação pública, que nesta fase contempla quatro categorias de banheiro.

## v0.8.1 — OAuth compatível com a permissão obrigatória de Usuários
O fluxo solicita read e offline_access. Aceita o escopo write quando também é concedido read e há refresh_token, pois o DevCenter pode exigir a permissão funcional de Usuários em leitura e escrita. O token pode ter permissões maiores que as efetivamente utilizadas: o adaptador restringe chamadas autenticadas a GET das rotas específicas de anúncios, descrição e avaliações. O único POST externo autenticado é a troca/renovação de tokens OAuth. Não há operação de alteração de anúncios, pedidos, preços, usuários ou estoque. Mantenha Publicação e sincronização em leitura e as permissões não utilizadas sem acesso.

## v0.8.2 — Importação por página de catálogo
Aceita endereços /p/MLB… e links que identificam uma oferta via wid, item_id ou pdp_filters, sem confundir ID de catálogo com anúncio. A API /products/{id} fornece dados do produto, e a oferta em destaque, quando retornada em reais e sem oferta específica no link, pode fornecer um preço observado identificado como tal. Se houver uma oferta selecionada que a API não permite consultar, a importação de catálogo não atribui o preço de outra oferta. Perfis intermediários sem ID continuam exigindo a URL completa do produto. Nenhuma raspagem; todas as consultas de produtos continuam restritas a GET da API oficial.
Também reconhece /up/MLBU… (User Product) e valida a vinculação da oferta quando identificada. Sem oferta específica, pode preencher rascunho a partir do recurso oficial /user-products/{id}, sem preço ou disponibilidade presumidos.

## v0.8.3 — Galeria de imagens do produto

As miniaturas, incluindo a primeira foto, selecionam a imagem principal na própria página. A seleção é indicada visualmente e por `aria-pressed`; os botões funcionam por toque, clique e teclado. Não há alterações no catálogo persistente nem nos links de compra.
