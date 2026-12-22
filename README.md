# Açaí que te surpreende

Site responsivo em arquivos simples na raiz do projeto:

- `index.html`: todas as telas e componentes do site.
- `styles.css`: estilos compartilhados e responsivos.
- `app.js`: personalização, carrinho, entrega, revisão e WhatsApp.
- `config.js`: produtos, preços, sabores, taxa de entrega e telefone da loja.
- `assets/products/`: fotos originais dos produtos.

Edite `config.js` para alterar catálogo, preços ou dados da loja. Os arquivos de imagem enviados podem ser guardados em `assets/products/`.

Abra `index.html` no navegador ou publique os arquivos da raiz em uma hospedagem estática como Vercel ou Netlify. Não há dependências nem etapa de compilação.

## Ingredientes compartilhados pelo admin

O admin usa Supabase para que as alterações de ingredientes apareçam para todos os clientes:

1. Crie um projeto no Supabase e desative o cadastro público em **Authentication → Settings**.
2. Crie a conta de e-mail do admin em **Authentication → Users**.
3. No **SQL Editor**, execute o arquivo `supabase-setup.sql`.
4. Copie a URL do projeto e a chave pública **publishable** (ou `anon`, em projetos antigos) para `supabaseUrl` e `supabaseAnonKey` em `config.js`. Não use a chave `service_role` no site.
5. Publique novamente os arquivos do site.

Sem essas configurações, o cardápio usa os ingredientes padrão de `config.js` e o admin não consegue salvar alterações compartilhadas.
