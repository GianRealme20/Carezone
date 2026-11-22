import type { ReactNode } from 'react'

interface AuthLayoutProps {
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
}

/**
 * Shared shell for every signed-out screen (sign in, sign up, verification,
 * password reset) so they all look the same.
 */
export default function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="login-screen">
      <section className="login-intro">
        <span className="login-logo" aria-hidden="true">
          🐾
        </span>
        <h1>Carezone Adoption Center</h1>
        <p>
          Animal welfare system for stray cats and dogs in Iloilo City. Manage rescue reports,
          adoptions, fosters, medical records, and donations.
        </p>
        <ul className="login-points">
          <li>Track stray reports from rescue to adoption</li>
          <li>Manage animal records and medical history</li>
          <li>Coordinate volunteers, fosters, and donations</li>
        </ul>
      </section>

      <section className="login-panel">
        <div className="card login-card">
          <h2>{title}</h2>
          {subtitle ? <p className="muted">{subtitle}</p> : null}
          {children}
          {footer ? <div className="auth-footer">{footer}</div> : null}
        </div>
      </section>
    </div>
  )
}
