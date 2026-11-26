# Central de Atendimento Ford Canaã

Aplicação React + Vite em JavaScript, com autenticação e banco PostgreSQL via Supabase. Interface responsiva com as cores e a logo Ford Canaã.

## 1. Preparar o Supabase

1. No painel do projeto, abra **SQL Editor → New query**.
2. Copie todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql), execute e confirme que terminou sem erros.
3. Em **Project Settings → API** (ou **Connect**), copie a **Project URL** e a chave pública **anon** ou **publishable**. Nunca use `service_role`/secret no navegador.
4. Em **Authentication → URL Configuration**, defina a URL local `http://localhost:5173` e adicione a URL de produção da Vercel em **Redirect URLs** após o deploy.

O cadastro cria usuários com perfil `requester`. Para promover a conta que fará o atendimento, crie essa conta pelo site e execute no SQL Editor:

```sql
update public.profiles p
set role = 'admin'
from auth.users u
where p.id = u.id and u.email = 'seu-email@empresa.com.br';
```

Use `role = 'technician'` para os demais atendentes. Só administradores podem conceder papéis; usuários não podem mudar o próprio perfil.

## Recuperação de senha por código

A tela de login tem **Esqueci minha senha**. O Supabase envia um código para o e-mail cadastrado; depois o usuário informa o código e escolhe uma nova senha.

Para que o e-mail de recuperação mostre o código:

1. No painel do Supabase, abra **Authentication → Email Templates → Reset Password**.
2. Defina um assunto como `Código para redefinir sua senha | Ford Canaã`.
3. No corpo do e-mail, use `{{ .Token }}` para mostrar o código. Exemplo:

```html
<h2>Redefinir senha</h2>
<p>Use este código para confirmar sua identidade:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:5px">{{ .Token }}</p>
<p>Se você não solicitou a redefinição, ignore este e-mail.</p>
```

O app verifica o código como recuperação de senha e só então permite gravar a nova senha. O envio padrão de e-mails do Supabase tem limite baixo; para uso em produção, configure um SMTP próprio no projeto.

## Painel da equipe e status

Contas `admin` e `technician` veem o **Painel da equipe**, podem acompanhar todos os chamados e alterar o status pela lista ou pelos detalhes. Os status são **Aberto**, **Em atendimento**, **Resolvido**, **Fechado** e **Cancelado**.

Se o banco já foi criado, execute novamente [`supabase/schema.sql`](supabase/schema.sql) no SQL Editor para incluir o status `cancelled` na restrição existente. O script atualiza a restrição sem apagar os chamados.

## 2. Rodar localmente

Requer Node.js 20.19+ ou 22.12+.

```bash
npm install
```

Crie `.env` na raiz a partir de `.env.example` e preencha:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sua-chave-publica
```

Então rode:

```bash
npm run dev
```

Abra o endereço mostrado pelo Vite (normalmente `http://localhost:5173`). A chave anon/publishable é própria para o cliente; a segurança dos dados é aplicada pelas políticas RLS do SQL. Não coloque a chave `service_role` no `.env` do front-end.

## 3. Publicar na Vercel

1. Envie este projeto para o GitHub (passos abaixo).
2. Na Vercel, clique **Add New → Project**, importe `Cauafs-spec/chamados_ford` e mantenha as configurações automáticas do Vite: build `npm run build`, saída `dist`.
3. Em **Environment Variables**, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` com os mesmos valores usados localmente. Aplique a Production e Preview, se desejar.
4. Clique **Deploy**. Depois de cada alteração nessas variáveis, faça um novo deploy.
5. Copie o domínio `.vercel.app` gerado e cadastre-o no Supabase em **Authentication → URL Configuration → Redirect URLs**. Defina também esse domínio como **Site URL**.

## 4. Conectar e enviar ao GitHub

O checkout SSH falhou nesta máquina por `Host key verification failed`. Se o diretório do GitHub estiver vazio, abra um terminal nesta pasta e rode:

```bash
git init -b main
git add .
git commit -m "Cria sistema de chamados Ford Canaã"
git remote add origin git@github.com:Cauafs-spec/chamados_ford.git
git push -u origin main
```

Se o repositório já tiver commits/arquivos, clone-o em uma pasta limpa e copie para ele estes arquivos antes de enviar, ou configure a chave SSH do GitHub primeiro. Alternativa: use a URL HTTPS do repositório em `git remote add origin` caso sua autenticação HTTPS esteja configurada.
