import type { Metadata } from 'next'
import Image from 'next/image'
import { DM_Sans, Space_Grotesk } from 'next/font/google'
import { LoginForm } from '@/components/auth/login-form'
import { cn } from '@/lib/utils'

const dmSans = DM_Sans({ subsets: ['latin'] })
const spaceGrotesk = Space_Grotesk({ subsets: ['latin'], weight: '700' })

export const metadata: Metadata = {
  title: 'Entrar | Impulsionaí Marketing',
}

// Só aceita páginas do próprio painel, para o login não levar a outro site
function internalPath(from: unknown): string {
  return typeof from === 'string' && /^\/(?![/\\]|auth|api)[^\\\s]*$/.test(from) ? from : '/'
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>
}) {
  const { from } = await searchParams

  return (
    <div
      className={cn(
        dmSans.className,
        'flex min-h-dvh flex-col bg-[#CC3334] text-black lg:grid lg:grid-cols-2',
      )}
    >
      <div className="relative flex min-h-40 flex-1 items-end overflow-hidden px-6 pb-7 pt-[max(1.5rem,env(safe-area-inset-top))] text-white sm:px-10 lg:p-14">
        <Image
          src="/brand/foguete-branco.svg"
          alt=""
          width={640}
          height={640}
          priority
          className="pointer-events-none absolute -right-6 top-6 h-40 w-40 max-w-none opacity-20 lg:-right-16 lg:top-10 lg:h-[32rem] lg:w-[32rem]"
        />
        <div className="relative flex items-center gap-3 lg:gap-5">
          <Image
            src="/brand/foguete-branco.svg"
            alt=""
            width={96}
            height={96}
            priority
            className="h-11 w-11 lg:h-16 lg:w-16"
          />
          <p className={cn(spaceGrotesk.className, 'text-3xl leading-none tracking-tight lg:text-5xl')}>
            Impulsionaí
          </p>
        </div>
      </div>

      <main className="flex flex-col rounded-t-[1.75rem] bg-white px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-8 sm:px-10 lg:justify-center lg:rounded-none lg:p-14">
        <div className="mx-auto w-full max-w-sm">
          <LoginForm redirectTo={internalPath(from)} titleFont={spaceGrotesk.className} />
        </div>
      </main>
    </div>
  )
}
