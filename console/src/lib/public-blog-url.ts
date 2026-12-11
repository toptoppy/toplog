import type { Blog } from './types'

export function publicBlogUrl(
  blog: Pick<Blog, 'subdomain' | 'customDomain'>,
  location: Pick<Location, 'hostname' | 'protocol' | 'port'>,
): string {
  if (blog.customDomain) return `https://${blog.customDomain}`

  const { hostname, protocol, port } = location
  const loopbackAddress = hostname === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(hostname)
  const localHostname = hostname === 'localhost' || hostname.endsWith('.localhost')

  // Direct local Studio runs on a separate port from the publishing server.
  if (loopbackAddress || (localHostname && port)) {
    return `http://${blog.subdomain}.localhost:8080`
  }

  const base = localHostname ? 'localhost' : hostname.split('.').slice(1).join('.') || 'localhost'
  return `${protocol}//${blog.subdomain}.${base}`
}
