import { Link } from '@tanstack/react-router'

export function Logo() {
  return (
    <Link
      to="/"
      className="inline-flex items-center gap-2 rounded-md font-display text-xl font-extrabold tracking-tight"
    >
      <span className="relative inline-flex size-8 items-center justify-center rounded-[0.7rem] rounded-bl-sm bg-primary text-primary-foreground">
        <span className="text-base leading-none">m</span>
      </span>
      muhabbet<span className="-ml-1.5 text-primary">.</span>
    </Link>
  )
}
