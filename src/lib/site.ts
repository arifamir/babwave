/**
 * Details of this deployment, set at build time. Both are optional:
 *   VITE_REPO_URL       where the source code lives, e.g. https://github.com/you/babwave
 *   VITE_CONTACT_EMAIL  an address people can write to
 */
export const REPO_URL: string | undefined = import.meta.env.VITE_REPO_URL || undefined
export const CONTACT_EMAIL: string | undefined = import.meta.env.VITE_CONTACT_EMAIL || undefined
