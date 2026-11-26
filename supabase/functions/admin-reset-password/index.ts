import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
})

function parseKeys(value: string | undefined): Record<string, string> {
  if (!value) return {}
  try { return JSON.parse(value) } catch { return {} }
}

function temporaryPassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  const randomPart = Array.from(bytes, byte => alphabet[byte % alphabet.length]).join('')
  return `${randomPart}A7!`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const publishableKey = parseKeys(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')).default || Deno.env.get('SUPABASE_ANON_KEY')
  const secretKey = parseKeys(Deno.env.get('SUPABASE_SECRET_KEYS')).default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !publishableKey || !secretKey) return json({ error: 'Supabase function keys are not configured' }, 500)

  const authorization = req.headers.get('Authorization') || ''
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return json({ error: 'Authentication required' }, 401)

  const callerClient = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const adminClient = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: authData, error: authError } = await callerClient.auth.getUser(token)
  if (authError || !authData.user) return json({ error: 'Invalid session' }, 401)

  const { data: callerProfile, error: profileError } = await adminClient
    .from('profiles').select('role').eq('id', authData.user.id).maybeSingle()
  if (profileError) return json({ error: 'Unable to verify admin role' }, 500)
  const callerRole = callerProfile?.role
  const isStaff = callerRole === 'admin' || callerRole === 'technician'
  if (!isStaff) return json({ error: 'Staff access required' }, 403)

  let body: { action?: string; targetUserId?: string }
  try { body = await req.json() } catch { return json({ error: 'Invalid JSON body' }, 400) }

  if (body.action === 'list_users') {
    const { data: userData, error: listError } = await adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 })
    if (listError) return json({ error: 'Unable to list users' }, 500)
    const authUsers = userData.users
    const ids = authUsers.map(user => user.id)
    const { data: profiles, error: usersProfileError } = ids.length
      ? await adminClient.from('profiles').select('id, full_name, role, must_change_password').in('id', ids)
      : { data: [], error: null }
    if (usersProfileError) return json({ error: 'Unable to load user profiles' }, 500)
    const profileById = new Map((profiles || []).map(profile => [profile.id, profile]))
    const users = authUsers.map(user => {
      const profile = profileById.get(user.id)
      return {
        id: user.id,
        email: user.email || '',
        confirmed: Boolean(user.email_confirmed_at),
        full_name: profile?.full_name || user.user_metadata?.full_name || '',
        role: profile?.role || 'requester',
        must_change_password: profile?.must_change_password || false,
        created_at: user.created_at,
        last_sign_in_at: user.last_sign_in_at,
      }
    }).sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email, 'pt-BR'))
    return json({ users })
  }

  if (body.action === 'add_technician') {
    const targetUserId = body.targetUserId
    if (!targetUserId || !/^[0-9a-f-]{36}$/i.test(targetUserId)) return json({ error: 'Invalid target user' }, 400)
    if (targetUserId === authData.user.id) return json({ error: 'Your account already has staff access' }, 400)

    const { data: targetAuth, error: targetAuthError } = await adminClient.auth.admin.getUserById(targetUserId)
    if (targetAuthError || !targetAuth.user) return json({ error: 'User not found' }, 404)
    if (!targetAuth.user.email_confirmed_at) return json({ error: 'The account email must be confirmed first' }, 409)

    const { data: targetProfile, error: targetProfileError } = await adminClient.from('profiles')
      .select('id, role').eq('id', targetUserId).maybeSingle()
    if (targetProfileError) return json({ error: 'Unable to verify user profile' }, 500)
    if (!targetProfile) return json({ error: 'User profile not found' }, 404)
    if (targetProfile.role === 'admin') return json({ error: 'Administrator accounts cannot be changed here' }, 409)
    if (targetProfile.role === 'technician') return json({ message: 'User is already a technician' })
    if (targetProfile.role !== 'requester') return json({ error: 'This account cannot be added to the team' }, 409)

    const { data: promotedProfile, error: promoteError } = await adminClient.from('profiles')
      .update({ role: 'technician' }).eq('id', targetUserId).eq('role', 'requester').select('id').maybeSingle()
    if (promoteError) return json({ error: 'Unable to add user to the team' }, 500)
    if (!promotedProfile) return json({ error: 'User role changed. Refresh the list and try again.' }, 409)
    return json({ message: 'User added to the technician team' })
  }

  if (body.action === 'reset_password') {
    if (callerRole !== 'admin') return json({ error: 'Administrator access required to reset passwords' }, 403)
    const targetUserId = body.targetUserId
    if (!targetUserId || !/^[0-9a-f-]{36}$/i.test(targetUserId)) return json({ error: 'Invalid target user' }, 400)
    if (targetUserId === authData.user.id) return json({ error: 'Use your own account settings to change your password' }, 400)
    const { data: target, error: targetError } = await adminClient.auth.admin.getUserById(targetUserId)
    if (targetError || !target.user) return json({ error: 'User not found' }, 404)

    const { data: markedProfile, error: markError } = await adminClient.from('profiles')
      .update({ must_change_password: true }).eq('id', targetUserId).select('id').maybeSingle()
    if (markError || !markedProfile) return json({ error: 'Unable to mark password change as required' }, 500)

    const password = temporaryPassword()
    const { error: passwordError } = await adminClient.auth.admin.updateUserById(targetUserId, { password })
    if (passwordError) {
      await adminClient.from('profiles').update({ must_change_password: false }).eq('id', targetUserId)
      return json({ error: 'Unable to reset user password' }, 500)
    }
    return json({ email: target.user.email || '', temporaryPassword: password })
  }

  return json({ error: 'Unknown action' }, 400)
})
