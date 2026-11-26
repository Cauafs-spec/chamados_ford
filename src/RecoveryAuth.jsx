import { ArrowUpRight, ShieldCheck } from 'lucide-react'

export default function RecoveryAuth({ mode, setMode, submit, busy, notice, recoveryEmail }) {
  const signup = mode === 'signup'
  const forgot = mode === 'forgot'
  const reset = mode === 'reset'
  const title = signup ? 'Crie sua conta' : forgot ? 'Recuperar acesso' : reset ? 'Redefinir senha' : 'Bem-vindo de volta'
  const intro = signup ? 'Cadastre-se para solicitar suporte.' : forgot ? 'Informe o e-mail cadastrado para receber um código.' : reset ? 'Digite o código recebido e escolha uma nova senha.' : 'Acesse para acompanhar seus chamados.'

  return <div className="auth-page"><div className="auth-art"><div className="auth-art-top"><img src="/logo_ford_canaa.png" alt="Ford Canaã"/></div><div className="auth-art-copy"><div className="eyebrow">FORD CANAÃ · NOVOS TEMPOS</div><h1>Conte com a gente<br/>para seguir em frente.</h1><p>Abra uma solicitação e acompanhe cada etapa do atendimento em um só lugar.</p><div className="auth-art-lines"><span/><span/><span/></div></div><small>Central de Atendimento · Ford Canaã</small></div><div className="auth-main"><form className="auth-card" onSubmit={submit}><div className="mobile-logo"><img src="/logo_ford_canaa.png" alt="Ford Canaã"/></div><div className="eyebrow">CENTRAL DE ATENDIMENTO</div><h2>{title}</h2><p>{intro}</p>
    {signup&&<label>Nome completo<input name="name" required autoComplete="name" placeholder="Como podemos chamar você?"/></label>}
    <label>E-mail corporativo<input name="email" required type="email" autoComplete="email" placeholder="voce@empresa.com.br" value={reset ? recoveryEmail : undefined} readOnly={reset}/></label>
    {reset&&<><label>Código enviado por e-mail<input name="token" required inputMode="numeric" autoComplete="one-time-code" placeholder="Digite o código recebido"/></label><label>Nova senha<input name="new_password" required type="password" minLength="8" autoComplete="new-password" placeholder="Mínimo de 8 caracteres"/></label><label>Confirme a nova senha<input name="confirm_password" required type="password" minLength="8" autoComplete="new-password" placeholder="Digite a nova senha novamente"/></label></>}
    {(signup||mode==='login')&&<label>Senha<input name="password" required type="password" minLength="8" autoComplete={signup?'new-password':'current-password'} placeholder="Mínimo de 8 caracteres"/></label>}
    {notice&&<div className="auth-notice">{notice}</div>}
    <button className="primary-btn auth-submit" disabled={busy}>{busy?'Aguarde...':signup?'Criar conta':forgot?'Enviar código':reset?'Redefinir senha':'Entrar'}<ArrowUpRight size={17}/></button>
    {mode==='login'&&<button className="auth-forgot" type="button" onClick={()=>setMode('forgot')}>Esqueci minha senha</button>}
    <div className="auth-switch">{mode==='login'?'Ainda não tem acesso?':signup?'Já tem uma conta?':reset?'Precisa de outro código?':'Lembrou sua senha?'} <button type="button" onClick={()=>setMode(mode==='login'?'signup':mode==='signup'?'login':mode==='reset'?'forgot':'login')}>{mode==='login'?'Criar conta':signup?'Fazer login':reset?'Reenviar código':'Fazer login'}</button></div>
    <div className="auth-security"><ShieldCheck size={15}/> Seus dados são protegidos com segurança.</div></form></div></div>
}
