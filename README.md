# Central de Atendimento Ford Canaã

Aplicação React + Vite em JavaScript, com autenticação e banco PostgreSQL via Supabase. Interface responsiva com as cores e a logo Ford Canaã.

## 1. Preparar o Supabase

1. No painel do projeto, abra **SQL Editor → New query**.
2. Copie todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql), execute e confirme que terminou sem erros.
3. Em **Project Settings → API** (ou **Connect**), copie a **Project URL** e a chave pública **anon** ou **publishable**. Nunca use `service_role`/secret no navegador.
4. Em **Authentication → URL Configuration**, defina a URL local `http://localhost:5173` e adicione a URL de produção da Vercel em **Redirect URLs** após o deploy.

O cadastro cria usuários com perfil `requester`. Para ativar o primeiro administrador, crie e confirme essa conta pelo site e execute no SQL Editor:

```sql
update public.profiles p
set role = 'admin'
from auth.users u
where p.id = u.id and u.email = 'seu-email@empresa.com.br';
```

Depois disso, administradores e técnicos podem adicionar contas confirmadas à equipe pelo botão **Adicionar técnico** no Painel da equipe. A função de servidor permite somente promover solicitantes confirmados para `technician`; não permite criar administradores ou reduzir permissões.

## Redefinição de senha pelo administrador

O painel **Usuários** aparece somente para contas com perfil `admin`. O administrador pode gerar uma senha temporária para outra conta. A senha atual deixa de funcionar, e o sistema exige que o usuário escolha uma senha própria no próximo acesso. A senha temporária é exibida uma vez e não é armazenada pelo app.

Para ativar esse recurso no projeto Supabase:

1. Execute novamente [`supabase/schema.sql`](supabase/schema.sql) no SQL Editor. Isso adiciona o sinalizador de troca obrigatória sem apagar dados.
2. No terminal, na raiz do projeto, autentique e vincule o CLI ao projeto:

```bash
npx supabase login
npx supabase link --project-ref ffrjdqhbhsejuqvhubsn
```

3. Publique a Edge Function que valida o perfil do administrador e usa a API Admin do Supabase:

```bash
npx supabase functions deploy admin-reset-password
```

A função usa as chaves secretas injetadas pelo Supabase no servidor; não adicione `service_role` ou `secret` às variáveis da Vercel. A senha temporária nunca passa por uma chamada administrativa no navegador.

## Departamentos, prioridade e painel da equipe

Ao abrir um chamado, o solicitante escolhe **Faturamento**, **Financeiro**, **Oficina**, **Peças**, **Agendamento** ou **Consultores**. Chamados de **Oficina** e **Faturamento** recebem prioridade **Urgente** automaticamente; o banco aplica essa regra também para chamadas feitas fora do formulário.

Contas `admin` e `technician` veem o **Painel da equipe**, acompanham todos os chamados e podem alterar manualmente status e prioridade. Os status são **Aberto**, **Em atendimento**, **Resolvido**, **Fechado** e **Cancelado**.

Como o banco já existe, execute [`supabase/migrations/20261126000000_ticket_departments.sql`](supabase/migrations/20261126000000_ticket_departments.sql) no SQL Editor para adicionar o departamento e a regra de prioridade automática. Chamados antigos ficam como **Não informado**.

Depois de atualizar o código, publique a Edge Function novamente para habilitar a gestão de técnicos:

```bash
npx supabase functions deploy admin-reset-password --project-ref ffrjdqhbhsejuqvhubsn
```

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

## 4. Atualizar o GitHub e a Vercel

O repositório já está conectado ao GitHub. Depois de alterar os arquivos, faça commit e `git push`; a Vercel iniciará um novo deploy automaticamente quando a integração Git estiver ativa.
