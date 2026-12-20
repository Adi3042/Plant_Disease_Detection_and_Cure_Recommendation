import { Link, useLocation } from 'react-router-dom'
import type { ComponentProps } from 'react'

export function SectionLink({ to, ...props }: Omit<ComponentProps<typeof Link>, 'to'> & { to: string }) {
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  params.delete('entry')
  return <Link {...props} to={{ pathname: '/', search: params.toString(), hash: to }} />
}
