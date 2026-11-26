import { useEffect, useMemo, useState } from 'react'
import { supabase, isConfigured } from './supabase'
import AdminUsersPanel from './AdminUsersPanel.jsx'
import PasswordGate from './PasswordGate.jsx'
import { Activity, ArrowDown, ArrowUp, ArrowUpRight, Check, CheckCheck, ChevronDown, CircleHelp, Clock3, FilePlus2, Headset, LayoutDashboard, LogOut, Menu, MessageSquare, Plus, Search, Send, ShieldCheck, Ticket, UserPlus, UserRound, X } from 'lucide-react'

const statusNames = { open: 'Aberto', in_progress: 'Em atendimento', resolved: 'Resolvido', closed: 'Fechado', cancelled: 'Cancelado' }
const priorityNames = { low: 'Baixa', medium: 'Normal', high: 'Alta', urgent: 'Urgente' }
const categoryNames = { it: 'Informática', systems: 'Sistemas', access: 'Acesso e senha', equipment: 'Equipamentos', network: 'Rede e internet', other: 'Outro' }
const departmentNames = { FATURAMENTO: 'Faturamento', FINANCEIRO: 'Financeiro', OFICINA: 'Oficina', 'PEÇAS': 'Peças', AGENDAMENTO: 'Agendamento', CONSULTORES: 'Consultores', OUTRO: 'Não informado' }
const departments = Object.keys(departmentNames).filter(department => department !== 'OUTRO')
const urgentDepartments = ['FATURAMENTO', 'OFICINA']
const dateFmt = (v) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(v))

function App() {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [tickets, setTickets] = useState([])
  const [selected, setSelected] = useState(null)
  const [comments, setComments] = useState([])
  const [page, setPage] = useState('tickets')
  const [filter, setFilter] = useState('all')
  const [departmentFilter, setDepartmentFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [authMode, setAuthMode] = useState('login')
  const [busy, setBusy] = useState(false)
  const [profileLoading, setProfileLoading] = useState(true)
  const [users, setUsers] = useState([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [userSearch, setUserSearch] = useState('')
  const [resettingUserId, setResettingUserId] = useState(null)
  const [temporaryCredential, setTemporaryCredential] = useState(null)
  const [teamManagementOpen, setTeamManagementOpen] = useState(false)
  const [promotingUserId, setPromotingUserId] = useState(null)
  const [notice, setNotice] = useState('')
  const [mobileNav, setMobileNav] = useState(false)
  const [newOpen, setNewOpen] = useState(false)
  const [commentText, setCommentText] = useState('')
  const [form, setForm] = useState({ title: '', description: '', department: '', category: 'it', priority: 'medium' })
  const staff = ['admin', 'technician'].includes(profile?.role)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => { if (session?.user) loadData(); else { setProfile(null); setTickets([]); setProfileLoading(false) } }, [session?.user?.id])
  useEffect(() => { if (page === 'users' && profile?.role === 'admin') loadUsers() }, [page, profile?.role])
  useEffect(() => { if (selected) loadComments(selected.id) }, [selected?.id])
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(''), 3500); return () => clearTimeout(t) }, [notice])

  async function loadData() {
    setProfileLoading(true)
    try {
      const [{ data: p }, { data: t, error }] = await Promise.all([
        supabase.from('profiles').select('full_name, role, must_change_password').eq('id', session.user.id).maybeSingle(),
        supabase.from('tickets').select('*').order('created_at', { ascending: false }),
      ])
      setProfile(p || { full_name: '', role: 'requester', must_change_password: false })
      if (error) setNotice(`Não foi possível carregar chamados: ${error.message}`)
      setTickets(t || [])
    } finally { setProfileLoading(false) }
  }
  async function loadUsers() {
    setUsersLoading(true)
    const { data, error } = await supabase.functions.invoke('admin-reset-password', { body: { action: 'list_users' } })
    setUsersLoading(false)
    if (error) return setNotice(`Não foi possível carregar usuários: ${error.message}`)
    setUsers(data?.users || [])
  }
  async function resetUserPassword(target) {
    if (!window.confirm(`Gerar uma senha temporária para ${target.email}? A senha atual deixará de funcionar e o usuário terá que criar outra ao entrar.`)) return
    setResettingUserId(target.id)
    const { data, error } = await supabase.functions.invoke('admin-reset-password', { body: { action: 'reset_password', targetUserId: target.id } })
    setResettingUserId(null)
    if (error) return setNotice(`Não foi possível redefinir a senha: ${error.message}`)
    setTemporaryCredential({ email: target.email, password: data.temporaryPassword })
    setNotice('Senha temporária gerada. Copie e entregue ao usuário por um canal seguro.')
    loadUsers()
  }
  async function promoteToTechnician(target) {
    setPromotingUserId(target.id)
    const { data, error } = await supabase.functions.invoke('admin-reset-password', { body: { action: 'add_technician', targetUserId: target.id } })
    setPromotingUserId(null)
    if (error) return setNotice(`Não foi possível adicionar o técnico: ${error.message}`)
    setNotice(`${target.full_name || target.email} agora faz parte da equipe técnica.`)
    loadUsers()
  }
  async function completeForcedPasswordChange(e) {
    e.preventDefault(); setBusy(true)
    const values = new FormData(e.currentTarget)
    const password = String(values.get('new_password') || '')
    if (password !== String(values.get('confirm_password') || '')) { setBusy(false); return setNotice('As senhas não conferem.') }
    const { error: passwordError } = await supabase.auth.updateUser({ password })
    if (passwordError) { setBusy(false); return setNotice(passwordError.message) }
    const { data, error } = await supabase.rpc('complete_forced_password_change')
    setBusy(false)
    if (error || data !== true) return setNotice(error?.message || 'Não foi possível concluir a troca. Peça ajuda ao administrador.')
    setProfile({ ...profile, must_change_password: false })
    setNotice('Senha atualizada com sucesso.')
  }
  async function loadComments(ticketId) {
    const { data } = await supabase.from('ticket_comments').select('*').eq('ticket_id', ticketId).order('created_at')
    setComments(data || [])
  }
  async function authenticate(e) {
    e.preventDefault(); setBusy(true)
    const f = new FormData(e.currentTarget), email = f.get('email'), password = f.get('password')
    const result = authMode === 'login'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { data: { full_name: f.get('name') } } })
    setBusy(false)
    if (result.error) return setNotice(result.error.message)
    if (authMode === 'signup' && !result.data.session) setNotice('Conta criada. Confirme seu e-mail para entrar.')
    else setNotice(authMode === 'signup' ? 'Conta criada com sucesso.' : 'Bem-vindo de volta!')
  }
  async function createTicket(e) {
    e.preventDefault(); setBusy(true)
    const priority = urgentDepartments.includes(form.department) ? 'urgent' : form.priority
    const { error } = await supabase.from('tickets').insert({ ...form, priority, user_id: session.user.id, requester_name: profile?.full_name || session.user.email })
    setBusy(false)
    if (error) return setNotice(error.message)
    setNewOpen(false); setForm({ title: '', description: '', department: '', category: 'it', priority: 'medium' }); setNotice('Chamado aberto com sucesso.'); loadData()
  }
  async function updateStatus(ticket, status) {
    const { error } = await supabase.from('tickets').update({ status, updated_at: new Date().toISOString() }).eq('id', ticket.id)
    if (error) return setNotice(error.message)
    setNotice('Status atualizado.'); loadData(); if (selected?.id === ticket.id) setSelected({ ...ticket, status })
  }
  async function updatePriority(ticket, priority) {
    const { error } = await supabase.from('tickets').update({ priority, updated_at: new Date().toISOString() }).eq('id', ticket.id)
    if (error) return setNotice(`Não foi possível alterar a prioridade: ${error.message}`)
    setNotice('Prioridade atualizada.'); loadData(); if (selected?.id === ticket.id) setSelected({ ...ticket, priority })
  }
  async function addComment(e) {
    e.preventDefault(); if (!commentText.trim()) return
    const { error } = await supabase.from('ticket_comments').insert({ ticket_id: selected.id, user_id: session.user.id, author_name: profile?.full_name || session.user.email, body: commentText.trim() })
    if (error) return setNotice(error.message)
    setCommentText(''); loadComments(selected.id)
  }

  const visible = useMemo(() => tickets.filter(t => {
    const matchesStatus = filter === 'all' || t.status === filter
    const matchesDepartment = departmentFilter === 'all' || t.department === departmentFilter
    const q = query.toLowerCase()
    return matchesStatus && matchesDepartment && (!q || `${t.title} ${t.requester_name} ${t.department || ''} ${t.id}`.toLowerCase().includes(q))
  }), [tickets, filter, departmentFilter, query])
  const openCount = tickets.filter(t => t.status === 'open').length
  const progressCount = tickets.filter(t => t.status === 'in_progress').length
  const resolvedCount = tickets.filter(t => ['resolved', 'closed'].includes(t.status)).length

  if (!isConfigured) return <Setup />
  if (!session) return <Auth mode={authMode} setMode={setAuthMode} submit={authenticate} busy={busy} notice={notice} />
  if (profileLoading || !profile) return <div className="setup-page"><div className="setup-card">Carregando seu perfil...</div></div>
  if (profile.must_change_password) return <PasswordGate email={session.user.email} submit={completeForcedPasswordChange} busy={busy} notice={notice} />

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <a className="brand" href="#" onClick={() => setPage('tickets')}><img src="/logo_ford_canaa.png" alt="Ford Canaã" /><span>Central de<br/><b>Atendimento</b></span><button className="close-nav" onClick={(e) => { e.preventDefault(); setMobileNav(false) }}><X size={18}/></button></a>
      <div className="nav-caption">MENU PRINCIPAL</div>
      <button className={`nav-item ${page === 'tickets' ? 'active' : ''}`} onClick={() => { setPage('tickets'); setMobileNav(false) }}><LayoutDashboard size={18}/> Visão geral</button>
      <button className={`nav-item ${page === 'tickets' && filter === 'all' ? 'active-sub' : ''}`} onClick={() => { setPage('tickets'); setFilter('all'); setMobileNav(false) }}><Ticket size={18}/> Chamados <span className="nav-count">{tickets.length}</span></button>
      <button className={`nav-item ${page === 'tickets' && filter === 'open' ? 'active-sub' : ''}`} onClick={() => { setPage('tickets'); setFilter('open'); setMobileNav(false) }}><CircleHelp size={18}/> Abertos <span className="nav-count">{openCount}</span></button>
      {staff&&<button className={`nav-item ${page === 'team' ? 'active' : ''}`} onClick={() => { setPage('team'); setFilter('all'); setMobileNav(false) }}><ShieldCheck size={18}/> Painel da equipe</button>}
      {profile.role==='admin'&&<button className={`nav-item ${page === 'users' ? 'active' : ''}`} onClick={() => { setPage('users'); setMobileNav(false) }}><UserRound size={18}/> Usuários</button>}
      <div className="sidebar-spacer" />
      <div className="help-card"><div className="help-icon"><Headset size={19}/></div><b>Precisa de ajuda?</b><p>Abra um chamado e nossa equipe retornará.</p><button onClick={() => setNewOpen(true)}>Novo chamado <ArrowUpRight size={15}/></button></div>
      <div className="account"><div className="avatar">{(profile?.full_name || session.user.email)[0].toUpperCase()}</div><div className="account-info"><b>{profile?.full_name || 'Usuário'}</b><small>{staff ? (profile.role === 'admin' ? 'Administrador' : 'Atendimento') : session.user.email}</small></div><button title="Sair" onClick={() => supabase.auth.signOut()}><LogOut size={17}/></button></div>
    </aside>
    {mobileNav && <button aria-label="Fechar menu" className="mobile-shade" onClick={() => setMobileNav(false)} />}
    <main className="main-area">
      <header className="topbar"><button className="mobile-menu" onClick={() => setMobileNav(true)}><Menu size={21}/></button><div className="breadcrumbs">Ford Canaã <span>/</span> <b>{page === 'team' ? 'Painel da equipe' : page === 'users' ? 'Usuários' : 'Chamados'}</b></div><div className="top-actions"><span className="secure-label"><ShieldCheck size={15}/> Ambiente seguro</span><button className="user-chip" onClick={() => supabase.auth.signOut()}><div className="avatar small">{(profile?.full_name || session.user.email)[0].toUpperCase()}</div><ChevronDown size={15}/></button></div></header>
      <div className="content">
        <div className="welcome-row"><div><div className="eyebrow">CENTRAL DE ATENDIMENTO</div><h1>{page === 'team' ? 'Painel da equipe' : page === 'users' ? 'Usuários' : <>Olá, {profile?.full_name?.split(' ')[0] || 'bem-vindo'} <span className="wave">✦</span></>}</h1><p>{page === 'team' ? 'Revise a fila e atualize o status de cada chamado.' : page === 'users' ? 'Administre o acesso e redefina senhas temporárias.' : 'Acompanhe suas solicitações e fale com nosso time.'}</p></div>{page !== 'users'&&<button className="primary-btn" onClick={() => setNewOpen(true)}><Plus size={18}/> Abrir chamado</button>}</div>
        {page !== 'users'&&<section className="stats-grid">
          <Stat icon={<Ticket/>} label="Total de chamados" value={tickets.length} tone="blue" hint="Todas as solicitações"/>
          <Stat icon={<Clock3/>} label="Aguardando atendimento" value={openCount} tone="amber" hint="Chamados em aberto"/>
          <Stat icon={<Activity/>} label="Em atendimento" value={progressCount} tone="violet" hint="Com nossa equipe"/>
          <Stat icon={<CheckCheck/>} label="Concluídos" value={resolvedCount} tone="green" hint="Resolvidos ou encerrados"/>
        </section>}
        {page === 'users' ? <AdminUsersPanel users={users} loading={usersLoading} search={userSearch} setSearch={setUserSearch} onReload={loadUsers} onReset={resetUserPassword} resettingUserId={resettingUserId} currentUserId={session.user.id} credential={temporaryCredential} onCloseCredential={() => setTemporaryCredential(null)} onCopyCredential={async()=>{await navigator.clipboard.writeText(temporaryCredential.password);setNotice('Senha copiada. Compartilhe em um canal seguro.')}} /> : <section className="ticket-panel">
         <div className="panel-heading"><div><h2>{page === 'team' ? 'Todos os chamados' : staff ? 'Fila de atendimento' : 'Seus chamados'}</h2><p>{staff ? 'Acompanhe chamados, altere status e prioridade.' : 'Consulte o andamento das suas solicitações.'}</p></div><div className="panel-actions">{page === 'team'&&staff&&<button className="outline-btn" aria-label="Adicionar técnico" title="Adicionar técnico" onClick={() => { setTeamManagementOpen(true); setUserSearch(''); loadUsers() }}><UserPlus size={16}/> Adicionar técnico</button>}<button className="outline-btn" aria-label="Novo chamado" title="Novo chamado" onClick={() => setNewOpen(true)}><FilePlus2 size={17}/> Novo chamado</button></div></div>
          <div className="toolbar"><div className="filter-tabs">{[['all','Todos'],['open','Abertos'],['in_progress','Em atendimento'],['resolved','Resolvidos'],['closed','Fechados'],['cancelled','Cancelados']].map(([id,label])=><button key={id} className={filter===id?'tab-active':''} onClick={()=>setFilter(id)}>{label}{id==='all'&&<span>{tickets.length}</span>}</button>)}</div>{staff&&<label className="department-filter"><span>Departamento</span><select value={departmentFilter} onChange={e=>setDepartmentFilter(e.target.value)}><option value="all">Todos</option>{departments.map(department=><option value={department} key={department}>{departmentNames[department]}</option>)}</select></label>}<label className="search-box"><Search size={17}/><input placeholder="Buscar chamados..." value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
         <div className="ticket-table-wrap"><table><thead><tr><th>CHAMADO</th><th>ASSUNTO</th><th>DEPARTAMENTO</th>{staff&&<th>SOLICITANTE</th>}<th>PRIORIDADE</th><th>STATUS</th><th>ABERTO EM</th><th></th></tr></thead><tbody>{visible.map(t=><tr key={t.id} onClick={()=>setSelected(t)}><td><span className="ticket-id">#{String(t.id).slice(0,8).toUpperCase()}</span></td><td><div className="subject-cell"><b>{t.title}</b><small>{categoryNames[t.category] || t.category}</small></div></td><td>{departmentNames[t.department] || t.department || 'Não informado'}</td>{staff&&<td>{t.requester_name}</td>}<td onClick={e=>e.stopPropagation()}>{staff?<select className="inline-priority" aria-label={`Prioridade do chamado ${t.title}`} value={t.priority} onChange={e=>updatePriority(t,e.target.value)}>{Object.entries(priorityNames).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select>:<Priority value={t.priority}/>}</td><td onClick={e=>e.stopPropagation()}>{staff?<select className="inline-status" aria-label={`Status do chamado ${t.title}`} value={t.status} onChange={e=>updateStatus(t,e.target.value)}>{Object.entries(statusNames).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select>:<Status value={t.status}/>}</td><td className="date-cell">{dateFmt(t.created_at)}</td><td><button className="row-arrow" aria-label="Ver chamado"><ArrowUpRight size={17}/></button></td></tr>)}</tbody></table>
            {!visible.length&&<div className="empty-state"><div className="empty-icon"><Ticket size={25}/></div><b>{query?'Nenhum resultado encontrado':'Nenhum chamado por aqui'}</b><p>{query?'Tente buscar por outro termo.':'Quando você abrir um chamado, ele aparecerá nesta lista.'}</p>{!query&&<button className="primary-btn" onClick={()=>setNewOpen(true)}><Plus size={17}/> Abrir primeiro chamado</button>}</div>}
          </div><div className="table-footer"><span>Exibindo <b>{visible.length}</b> de <b>{tickets.length}</b> chamados</span><span>Atualizado agora</span></div>
        </section>}
        <footer className="page-footer">Ford Canaã · Novos Tempos! <span>Central de Atendimento</span></footer>
      </div>
    </main>
    {notice&&<div className="toast"><span><Check size={16}/></span>{notice}<button onClick={()=>setNotice('')}><X size={15}/></button></div>}
    {teamManagementOpen&&<div className="modal-backdrop" onClick={()=>setTeamManagementOpen(false)}><section className="modal team-modal" role="dialog" aria-modal="true" aria-labelledby="team-modal-title" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">PAINEL DA EQUIPE</div><h2 id="team-modal-title">Adicionar técnico</h2><p>Selecione uma conta com e-mail confirmado para liberar o painel da equipe.</p></div><button className="icon-button" aria-label="Fechar" onClick={()=>setTeamManagementOpen(false)}><X size={19}/></button></div><label className="search-box"><Search size={17}/><input placeholder="Buscar conta por nome ou e-mail..." value={userSearch} onChange={e=>setUserSearch(e.target.value)}/></label><div className="team-candidates">{users.filter(user=>user.confirmed&&user.role==='requester'&&`${user.full_name} ${user.email}`.toLowerCase().includes(userSearch.trim().toLowerCase())).map(user=><div className="team-candidate" key={user.id}><div className="subject-cell"><b>{user.full_name||'Sem nome'}</b><small>{user.email}</small></div><button className="outline-btn" disabled={promotingUserId===user.id} onClick={()=>promoteToTechnician(user)}>{promotingUserId===user.id?'Adicionando...':'Adicionar'}</button></div>)}{usersLoading&&<div className="empty-state"><b>Carregando contas...</b></div>}{!usersLoading&&!users.some(user=>user.confirmed&&user.role==='requester'&&`${user.full_name} ${user.email}`.toLowerCase().includes(userSearch.trim().toLowerCase()))&&<div className="empty-state"><div className="empty-icon"><UserPlus size={23}/></div><b>{userSearch?'Nenhuma conta elegível encontrada':'Não há contas confirmadas para adicionar'}</b><p>Novos técnicos precisam criar e confirmar a própria conta primeiro.</p></div>}</div><div className="modal-actions"><button className="outline-btn" onClick={()=>setTeamManagementOpen(false)}>Concluir</button></div></section></div>}
    {newOpen&&<div className="modal-backdrop" onClick={()=>setNewOpen(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={createTicket}><div className="modal-head"><div><div className="eyebrow">NOVA SOLICITAÇÃO</div><h2>Abrir chamado</h2><p>Conte o que está acontecendo para nossa equipe ajudar.</p></div><button type="button" className="icon-button" onClick={()=>setNewOpen(false)}><X size={19}/></button></div><label>Assunto<input required maxLength="120" placeholder="Ex.: Computador não liga" value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label><label>Departamento<select required value={form.department} onChange={e=>setForm({...form,department:e.target.value,priority:urgentDepartments.includes(e.target.value)?'urgent':'medium'})}><option value="" disabled>Selecione o departamento</option>{departments.map(department=><option value={department} key={department}>{departmentNames[department]}</option>)}</select></label><div className="form-row"><label>Categoria<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{Object.entries(categoryNames).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label><label>Prioridade<select value={urgentDepartments.includes(form.department)?'urgent':form.priority} disabled={urgentDepartments.includes(form.department)} onChange={e=>setForm({...form,priority:e.target.value})}>{Object.entries(priorityNames).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select>{urgentDepartments.includes(form.department)&&<small className="field-hint">Oficina e Faturamento são sempre urgentes.</small>}</label></div><label>Descrição<textarea required rows="5" placeholder="Descreva o problema e o que você já tentou..." value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label><div className="modal-actions"><button type="button" className="outline-btn" onClick={()=>setNewOpen(false)}>Cancelar</button><button className="primary-btn" disabled={busy}><Send size={16}/>{busy?'Enviando...':'Enviar chamado'}</button></div></form></div>}
    {selected&&<div className="modal-backdrop" onClick={()=>setSelected(null)}><div className="modal detail-modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">CHAMADO #{String(selected.id).slice(0,8).toUpperCase()}</div><h2>{selected.title}</h2><p>{departmentNames[selected.department]||'Departamento não informado'} · {dateFmt(selected.created_at)} · {categoryNames[selected.category] || selected.category}</p></div><button className="icon-button" aria-label="Fechar chamado" onClick={()=>setSelected(null)}><X size={19}/></button></div><div className="detail-pills"><Status value={selected.status}/><Priority value={selected.priority}/></div><div className="description-box">{selected.description}</div>{staff&&<><label>Atualizar prioridade<select value={selected.priority} onChange={e=>updatePriority(selected,e.target.value)}>{Object.entries(priorityNames).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label><label>Atualizar status<select value={selected.status} onChange={e=>updateStatus(selected,e.target.value)}>{Object.entries(statusNames).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label></>}<div className="comments"><h3><MessageSquare size={17}/> Conversa <span>{comments.length}</span></h3>{comments.map(c=><div className="comment" key={c.id}><div className="avatar tiny">{(c.author_name||'?')[0].toUpperCase()}</div><div><div className="comment-meta"><b>{c.author_name}</b><time>{dateFmt(c.created_at)}</time></div><p>{c.body}</p></div></div>)}{!comments.length&&<p className="no-comments">Nenhuma mensagem ainda. Use o campo abaixo para complementar o chamado.</p>}<form className="comment-form" onSubmit={addComment}><input placeholder="Escreva uma mensagem..." value={commentText} onChange={e=>setCommentText(e.target.value)}/><button className="send-btn" aria-label="Enviar mensagem"><Send size={17}/></button></form></div></div></div>}
  </div>
}

function Auth({ mode, setMode, submit, busy, notice }) { return <div className="auth-page"><div className="auth-art"><div className="auth-art-top"><img src="/logo_ford_canaa.png" alt="Ford Canaã"/></div><div className="auth-art-copy"><div className="eyebrow">FORD CANAÃ · NOVOS TEMPOS</div><h1>Conte com a gente<br/>para seguir em frente.</h1><p>Abra uma solicitação e acompanhe cada etapa do atendimento em um só lugar.</p><div className="auth-art-lines"><span/><span/><span/></div></div><small>Central de Atendimento · Ford Canaã</small></div><div className="auth-main"><form className="auth-card" onSubmit={submit}><div className="mobile-logo"><img src="/logo_ford_canaa.png" alt="Ford Canaã"/></div><div className="eyebrow">CENTRAL DE ATENDIMENTO</div><h2>{mode==='login'?'Bem-vindo de volta':'Crie sua conta'}</h2><p>{mode==='login'?'Acesse para acompanhar seus chamados.':'Cadastre-se para solicitar suporte.'}</p>{mode==='signup'&&<label>Nome completo<input name="name" required autoComplete="name" placeholder="Como podemos chamar você?"/></label>}<label>E-mail corporativo<input name="email" required type="email" autoComplete="email" placeholder="voce@empresa.com.br"/></label><label>Senha<input name="password" required type="password" minLength="8" autoComplete={mode==='login'?'current-password':'new-password'} placeholder="Mínimo de 8 caracteres"/></label>{notice&&<div className="auth-notice">{notice}</div>}<button className="primary-btn auth-submit" disabled={busy}>{busy?'Aguarde...':mode==='login'?'Entrar':'Criar conta'}<ArrowUpRight size={17}/></button><div className="auth-switch">{mode==='login'?'Ainda não tem acesso?':'Já tem uma conta?'} <button type="button" onClick={()=>setMode(mode==='login'?'signup':'login')}>{mode==='login'?'Criar conta':'Fazer login'}</button></div><div className="auth-security"><ShieldCheck size={15}/> Seus dados são protegidos com segurança.</div></form></div></div> }
function Setup() { return <div className="setup-page"><div className="setup-card"><img src="/logo_ford_canaa.png"/><div className="eyebrow">CONFIGURAÇÃO INICIAL</div><h1>Conecte seu projeto Supabase</h1><p>Crie um arquivo <code>.env</code> na pasta do projeto e adicione a URL e a chave pública do seu projeto.</p><pre>VITE_SUPABASE_URL=https://seu-projeto.supabase.co<br/>VITE_SUPABASE_PUBLISHABLE_KEY=sua-chave-publica</pre><p>Depois, execute <code>npm install</code> e <code>npm run dev</code>. O guia de configuração está no README.</p></div></div> }
function Stat({ icon,label,value,tone,hint }) { return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><div className="stat-content"><span>{label}</span><b>{value}</b><small>{hint}</small></div><div className={`stat-trend ${tone}`}>{tone==='green'?<ArrowUp size={15}/>:<ArrowDown size={15}/>}</div></div> }
function Status({ value }) { return <span className={`status status-${value}`}><i/>{statusNames[value]||value}</span> }
function Priority({ value }) { const I = value==='urgent'||value==='high'?ArrowUp:value==='low'?ArrowDown:Activity; return <span className={`priority priority-${value}`}><I size={13}/>{priorityNames[value]||value}</span> }

export default App
