import { useEffect, useState } from 'react'

/** Live `prefers-reduced-motion: reduce`. `?motion=reduce` forces it (handy for testing). */
export function usePrefersReducedMotion() {
  const query = '(prefers-reduced-motion: reduce)'
  const forced = typeof location !== 'undefined' && new URLSearchParams(location.search).get('motion') === 'reduce'
  const [reduced, setReduced] = useState(() => forced || (typeof matchMedia !== 'undefined' && matchMedia(query).matches))
  useEffect(() => {
    if (forced) return
    const mq = matchMedia(query)
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [forced])
  return reduced
}
