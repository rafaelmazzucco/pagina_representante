# Rafael Mazzucco — portal mobile-first (proposta v0.2.0)

Segunda proposta de interface, não aprovada para produção. Identidade pessoal provisória até decisão final. Representação de Mazzu Móveis, Liga Acabamentos e VillaCubas em Santa Catarina; guias e ferramentas para consumidores de todo o Brasil.

## Executar
Node.js 20 ou superior, sem dependências externas.

- `npm run build`: gera HTML estático em `dist/`.
- `npm start`: servidor HTTP, usa `PORT` (padrão 3000). Gera as páginas a partir do conteúdo persistente.
- `npm test`: valida páginas, links, configuração SEO e funcionamento básico do servidor.

## Hospedagem definitiva (Hostinger)
Publique o diretório `portal` (ou configure-o como raiz do projeto), Node.js >=20, comando de inicialização `npm start`.
Configure HTTPS no provedor e mantenha o diretório de dados em armazenamento persistente, fora do diretório substituído por deploys. Variáveis:
- `PORT`: fornecida pelo ambiente.
- `PORTAL_STORAGE`: caminho absoluto de diretório persistente com permissão de escrita. O servidor copia o conteúdo inicial apenas se o arquivo não existir.
- `ADMIN_USER`: nome de acesso (padrão admin).
- `ADMIN_PASSWORD`: senha forte exclusiva (mínimo de 16 caracteres); não incluir em Git ou ZIP. Sem senha, /admin/ não está habilitado. Use somente via HTTPS.

Acesse `/admin/` para cadastrar produtos, guias e URLs dos catálogos, configurar domínio e monetização. A publicação do painel regenera o HTML e o sitemap. Faça backup JSON regularmente e proteja o diretório persistente. Para migração, copie o JSON exportado para `PORTAL_STORAGE/portal.json` quando o servidor estiver parado. A autenticação é HTTP Basic com senha configurada no ambiente, token CSRF e controle de versão. Antes da publicação definitiva, revisar configuração de segurança do provedor e backup automático. A prévia estática não inclui o painel administrativo.

## SEO e monetização
Com domínio vazio, o build usa noindex e robots.txt bloqueia a indexação da prévia. Após validar o domínio, configure a origem HTTPS completa (ex.: https://seudominio.com.br) e regenere. Páginas publicadas recebem canonical, JSON-LD contextual, sitemap.xml e títulos/descrições individuais. Envie sitemap ao Google Search Console e acompanhe indexação, impressões, cliques e posições. A estratégia de palavras-chave deve ser confirmada com dados reais de pesquisa e desempenho.

O site oferece pesquisa externa não afiliada no Mercado Livre nas categorias; a monetização fica desligada por padrão. Cadastre links reais por produto no painel e ative afiliados; o HTML inclui rel=sponsored e aviso de comissão. IDs GA4/AdSense reais devem ser configurados após aprovação e revisão da política de privacidade/consentimento. Anúncios são reservados aos artigos. Eventos de clique em afiliados e contato são enviados para GA4 somente quando a integração foi configurada e o visitante consentiu; não são uma confirmação de venda.

## Antes do lançamento comercial
- Confirmar disponibilidade da marca/domínio e registrar por conta do proprietário.
- Confirmar telefone e e-mail comercial recuperados do HTML de 2024.
- Conferir autorização de uso das fotos legadas e substituir quando necessário; rodapés ainda sem fotografia oficial.
- Obter catálogos oficiais, imagens, fichas e links reais dos produtos. Nenhum preço, estoque ou catálogo foi fabricado.
- Revisar textos técnicos e guias com as marcas/representante. A política de privacidade deve ser adequada aos dados e scripts efetivamente utilizados.
- Configurar consentimento em conformidade com os requisitos comerciais e legais aplicáveis, Google Search Console e GA4. Não ativar AdSense até aprovação.

## Fundamentação — redesign 0.2.0
Proposta mobile-first de verdade: CSS-base para celulares e expansão progressiva em telas maiores, escolha explícita entre comprar para casa e para revenda, textos específicos em vez de slogans, hierarquia de ações e áreas de toque generosas. Fontes internas consultadas: Steve Krug, Don't Make Me Think Revisited; Donald Norman, O design do dia a dia; Luke Wroblewski, Web Form Design; Alla Kholmatova, Design Systems. Fontes públicas: https://www.nngroup.com/articles/homepage-design-principles/ ; https://www.nngroup.com/articles/hamburger-menus/ ; https://developers.google.com/search/docs/crawling-indexing/mobile/mobile-sites-mobile-first-indexing ; https://developers.google.com/search/docs/fundamentals/creating-helpful-content ; https://support.google.com/adsense/answer/7299563 ; https://support.google.com/adsense/answer/1346295 ; https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum ; https://web.dev/articles/optimize-lcp .
O redesign foi fundamentado em livros e orientações oficiais, mas ainda NÃO foi validado por testes com usuários reais nem dados de conversão. Os textos técnicos requerem revisão do representante e consulta às fichas técnicas dos fabricantes. A prévia permanece com noindex e anúncios desabilitados até aprovação comercial e editorial.
