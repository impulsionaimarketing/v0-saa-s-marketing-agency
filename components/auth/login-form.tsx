'use client'

import { useRef, useState } from 'react'
import { CircleAlert, CircleCheck, Eye, EyeOff, Loader2 } from 'lucide-react'
import { setAuthCookie } from '@/lib/auth/cookies'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'

const fieldClass =
  'h-13 w-full rounded-xl border border-[#A39A93] bg-white px-4 text-base text-black outline-none transition-colors placeholder:text-[#756D67] focus:border-black focus:ring-2 focus:ring-black'

const linkClass =
  'mx-auto mt-4 flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-black underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-black'

const OFFLINE = 'Sem conexão. Confira a internet e tente de novo.'
const isOffline = (message?: string) => /fetch|network|load failed/i.test(message || '')

function EmailField({ value, onChange, readOnly }: { value: string; onChange: (v: string) => void; readOnly: boolean }) {
  return (
    <div className="space-y-2">
      <label htmlFor="email" className="block text-sm font-semibold">
        E-mail
      </label>
      <input
        id="email"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="voce@empresa.com"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        readOnly={readOnly}
        required
        className={fieldClass}
      />
    </div>
  )
}

function PasswordField({
  id,
  label,
  autoComplete,
  readOnly,
  hint,
  inputRef,
}: {
  id: string
  label: string
  autoComplete: 'current-password' | 'new-password'
  readOnly: boolean
  hint?: string
  inputRef?: React.Ref<HTMLInputElement>
}) {
  const [visible, setVisible] = useState(false)
  const [capsLock, setCapsLock] = useState(false)

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          readOnly={readOnly}
          required
          aria-describedby={hint ? `${id}-hint` : undefined}
          onKeyUp={(e) => setCapsLock(e.getModifierState?.('CapsLock') ?? false)}
          onBlur={() => setCapsLock(false)}
          className={cn(fieldClass, 'pr-14')}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Esconder senha' : 'Mostrar senha'}
          className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-lg text-[#625B56] outline-none hover:text-black focus-visible:ring-2 focus-visible:ring-black"
        >
          {visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        </button>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-[#625B56]">
          {hint}
        </p>
      )}
      {capsLock && <p className="text-sm text-[#7A4A00]">Caps Lock está ligado.</p>}
    </div>
  )
}

function ErrorMessage({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-xl bg-[#FBE4E2] px-4 py-3 text-sm font-medium text-[#8A1F24]"
    >
      <CircleAlert className="mt-px h-4 w-4 shrink-0" />
      {children}
    </p>
  )
}

function SubmitButton({ loading, label, loadingLabel }: { loading: boolean; label: string; loadingLabel: string }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-black text-base font-semibold text-white outline-none transition-colors hover:bg-[#2A2624] focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 disabled:opacity-70"
    >
      {loading && <Loader2 className="h-5 w-5 animate-spin" />}
      {loading ? loadingLabel : label}
    </button>
  )
}

export function LoginForm({ redirectTo, titleFont }: { redirectTo: string; titleFont: string }) {
  const [view, setView] = useState<'login' | 'reset'>('login')
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [resetDone, setResetDone] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const passwordRef = useRef<HTMLInputElement>(null)

  const showView = (next: 'login' | 'reset') => {
    setView(next)
    setError(null)
    setResetDone(false)
  }

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    // Lê do formulário: o preenchimento automático nem sempre dispara onChange
    const form = new FormData(e.currentTarget)
    setIsLoading(true)
    setError(null)
    setResetDone(false)

    try {
      const { data, error: rpcError } = await createClient().rpc('authenticate_user', {
        p_email: String(form.get('email') || '').trim(),
        p_password: String(form.get('password') || ''),
      })

      const user = data?.[0]
      if (rpcError || !user?.authenticated) {
        setError(isOffline(rpcError?.message) ? OFFLINE : 'E-mail ou senha incorretos.')
        setIsLoading(false)
        requestAnimationFrame(() => passwordRef.current?.select())
        return
      }

      const userData = {
        id: user.id,
        email: user.email || '',
        name: user.name || '',
        role: user.role || 'Colaborador',
        area: user.area || '',
        status: user.status || 'Ativo',
        modules_access: user.modules_access || [],
      }
      localStorage.setItem('user', JSON.stringify(userData))
      await setAuthCookie(userData)
      // Carrega a página do zero para o painel já abrir com o usuário certo
      window.location.replace(redirectTo)
    } catch (err) {
      console.error('Erro no login:', err)
      setError(OFFLINE)
      setIsLoading(false)
    }
  }

  const handleReset = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const newPassword = String(form.get('new-password') || '')
    setError(null)

    if (newPassword.length < 6) return setError('A senha precisa ter pelo menos 6 caracteres.')
    if (newPassword !== form.get('confirm-password')) return setError('As senhas não são iguais.')

    setIsLoading(true)
    try {
      const { data, error: rpcError } = await createClient().rpc('reset_user_password', {
        p_email: String(form.get('email') || '').trim(),
        p_new_password: newPassword,
      })
      if (rpcError) {
        setError(isOffline(rpcError.message) ? OFFLINE : 'Não foi possível trocar a senha. Tente de novo.')
      } else if (!data?.success) {
        setError(data?.message || 'E-mail não encontrado.')
      } else {
        showView('login')
        setResetDone(true)
      }
    } catch (err) {
      console.error('Erro ao trocar a senha:', err)
      setError(OFFLINE)
    } finally {
      setIsLoading(false)
    }
  }

  const isLogin = view === 'login'

  return (
    <>
      <h1 className={cn(titleFont, 'text-3xl tracking-tight lg:text-4xl')}>{isLogin ? 'Entrar' : 'Nova senha'}</h1>
      <p className="mb-7 mt-1.5 text-[#625B56]">
        {isLogin ? 'Use o e-mail cadastrado pela agência.' : 'Informe seu e-mail e escolha a senha nova.'}
      </p>

      {resetDone && (
        <p
          role="status"
          className="mb-5 flex items-start gap-2 rounded-xl bg-[#E1F1E6] px-4 py-3 text-sm font-medium text-[#17552D]"
        >
          <CircleCheck className="mt-px h-4 w-4 shrink-0" />
          Senha trocada. Entre com a senha nova.
        </p>
      )}

      <form key={view} onSubmit={isLogin ? handleLogin : handleReset} method="post" className="space-y-5">
        <EmailField value={email} onChange={setEmail} readOnly={isLoading} />
        {isLogin ? (
          <PasswordField
            id="password"
            label="Senha"
            autoComplete="current-password"
            readOnly={isLoading}
            inputRef={passwordRef}
          />
        ) : (
          <>
            <PasswordField
              id="new-password"
              label="Senha nova"
              autoComplete="new-password"
              readOnly={isLoading}
              hint="Pelo menos 6 caracteres."
            />
            <PasswordField
              id="confirm-password"
              label="Repita a senha nova"
              autoComplete="new-password"
              readOnly={isLoading}
            />
          </>
        )}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {isLogin ? (
          <SubmitButton loading={isLoading} label="Entrar" loadingLabel="Entrando..." />
        ) : (
          <SubmitButton loading={isLoading} label="Trocar senha" loadingLabel="Trocando..." />
        )}
      </form>

      <button type="button" disabled={isLoading} onClick={() => showView(isLogin ? 'reset' : 'login')} className={linkClass}>
        {isLogin ? 'Esqueci minha senha' : 'Voltar para entrar'}
      </button>
    </>
  )
}
