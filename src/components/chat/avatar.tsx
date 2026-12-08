import { useEffect, useState } from 'react'

import { initials } from '@/lib/profile'
import { cn } from '@/lib/utils'

export function Avatar({
  name,
  color,
  src,
  className,
}: {
  name: string
  color: string
  /** Profile photo URL or data URL; falls back to the initials when missing or broken. */
  src?: string | null
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full font-display text-sm font-bold text-white shadow-sm ring-2 ring-background',
        className,
      )}
      style={{ backgroundColor: color }}
    >
      {src && !failed ? (
        <img
          src={src}
          alt=""
          draggable={false}
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      ) : (
        initials(name)
      )}
    </span>
  )
}
