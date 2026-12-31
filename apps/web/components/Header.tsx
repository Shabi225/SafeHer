import Link from "next/link";

export default function Header() {
  return (
    <header className="site-header">
      <div className="header-inner">
        <div className="header-left">
          <Link href="/" className="brand-link">
            <span className="brand-mark" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" suppressHydrationWarning>
                <path
                  d="M12 2.5L4.5 5.6V11.2C4.5 16.2 7.7 20.6 12 22C16.3 20.6 19.5 16.2 19.5 11.2V5.6L12 2.5Z"
                  fill="currentColor"
                  fillOpacity="0.18"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                  suppressHydrationWarning
                />
                <path
                  d="M12 15.6C12 15.6 8.6 13.5 8.6 11C8.6 9.8 9.5 8.9 10.6 8.9C11.2 8.9 11.7 9.2 12 9.7C12.3 9.2 12.8 8.9 13.4 8.9C14.5 8.9 15.4 9.8 15.4 11C15.4 13.5 12 15.6 12 15.6Z"
                  fill="currentColor"
                  suppressHydrationWarning
                />
              </svg>
            </span>
            <div>
              <div className="logo">
                Safe<span>Her</span>
              </div>

              <div className="tagline">
                Your safety network
              </div>
            </div>
          </Link>
        </div>

        <div className="header-right">
          <Link href="/login" className="login-link">
            Login
          </Link>

          <Link href="/register" className="register-link">
            Register
          </Link>
        </div>
      </div>
    </header>
  );
}