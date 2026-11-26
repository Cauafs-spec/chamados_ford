import { Copy, RefreshCw, Search, Shield, UserRound, X } from 'lucide-react'

const roleName = { admin: 'Administrador', technician: 'Técnico', requester: 'Solicitante' }
const dateFmt = (value) => value ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(new Date(value)) : 'Nunca'

export default function AdminUsersPanel({ users, loading, search, setSearch, onReload, onReset, resettingUserId, currentUserId, credential, onCloseCredential, onCopyCredential }) {
  const q = search.trim().toLowerCase()
  const filtered = users.filter((user) => `${user.full_name} ${user.email}`.toLowerCase().includes(q))

  return <>
    <section className="ticket-panel">
      <div className="panel-heading"><div><h2>Contas do sistema</h2><p>Redefina o acesso gerando uma senha temporária.</p></div><button className="outline-btn" onClick={onReload} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div>
      <div className="toolbar"><label className="search-box"><Search size={17}/><input placeholder="Buscar por nome ou e-mail..." value={search} onChange={e=>setSearch(e.target.value)}/></label></div>
      <div className="ticket-table-wrap"><table><thead><tr><th>USUÁRIO</th><th>PERFIL</th><th>ÚLTIMO ACESSO</th><th>ACESSO</th></tr></thead><tbody>
        {filtered.map(user=><tr key={user.id}><td><div className="subject-cell"><b>{user.full_name || 'Sem nome'}</b><small>{user.email}</small></div></td><td><span className="user-role"><Shield size={13}/>{roleName[user.role] || 'Solicitante'}</span></td><td className="date-cell">{dateFmt(user.last_sign_in_at)}</td><td><button className="outline-btn reset-user-btn" disabled={user.id===currentUserId||resettingUserId===user.id} onClick={()=>onReset(user)}>{resettingUserId===user.id?'Gerando...':'Redefinir senha'}</button></td></tr>)}
      </tbody></table>{loading?<div className="empty-state"><b>Carregando usuários...</b></div>:!filtered.length&&<div className="empty-state"><div className="empty-icon"><UserRound size={23}/></div><b>{q?'Nenhum usuário encontrado':'Não há usuários cadastrados'}</b><p>{q?'Tente buscar por outro nome ou e-mail.':'As contas aparecerão aqui após o cadastro.'}</p></div>}</div>
      <div className="table-footer"><span>Exibindo <b>{filtered.length}</b> de <b>{users.length}</b> usuários</span><span>A senha atual não é exibida</span></div>
    </section>
    {credential&&<div className="modal-backdrop" onClick={onCloseCredential}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">SENHA TEMPORÁRIA</div><h2>Acesso redefinido</h2><p>{credential.email} deverá trocar esta senha ao entrar.</p></div><button className="icon-button" onClick={onCloseCredential}><X size={19}/></button></div><div className="temporary-password">{credential.password}</div><div className="modal-actions"><button className="outline-btn" onClick={onCloseCredential}>Fechar</button><button className="primary-btn" onClick={onCopyCredential}><Copy size={16}/> Copiar senha</button></div><p className="password-hint">Ela será exibida somente agora. Entregue ao usuário por um canal confiável.</p></div></div>}
  </>
}
