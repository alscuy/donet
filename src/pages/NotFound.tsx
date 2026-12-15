import { Link } from 'react-router-dom'
import { ArrowLeft, Compass } from 'lucide-react'
import { AmbientBackground } from '@/components/AmbientBackground'
import { LogoMark } from '@/components/Logo'
import { buttonClasses } from '@/components/ui'

export function NotFoundPage() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 text-center">
      <AmbientBackground fixed intensity={1.1} light={1} fadeBottom={false} />
      <div className="relative flex flex-col items-center">
        <LogoMark size={52} />
        <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.24em] text-muted">Error 404</p>
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-[-0.04em] text-ink sm:text-5xl">Page not found.</h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
          The link may have changed, the creator page may be paused, or the address was mistyped. Start again from the home
          page or browse the creator directory.
        </p>
        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
          <Link to="/" className={buttonClasses('primary', 'md')}>
            <ArrowLeft className="h-4 w-4" />
            Back to home
          </Link>
          <Link to="/explore" className={buttonClasses('outline', 'md')}>
            <Compass className="h-4 w-4" />
            Explore creators
          </Link>
        </div>
        <p className="mt-10 text-[10px] text-muted/70">Check the URL or contact support if you believe this is a mistake.</p>
      </div>
    </div>
  )
}
