/** Path substrings commonly probed by vulnerability scanners and credential-stuffing bots. */
export const SUSPICIOUS_PATH_PATTERNS = [
  '.git',
  '.env',
  'wp-login',
  'wp-admin',
  'wp-content',
  'xmlrpc.php',
  '.aws',
  'phpinfo',
  '/vendor/',
  '.ssh',
  'config.php',
  '.htpasswd',
  'eval-stdin',
  '.docker',
  'id_rsa',
  '/actuator/',
  '.vscode'
]

/**
 * The narrower set of paths that should never be served at all: credentials, repository
 * internals and environment dumps. A 2xx on one of these means the probe worked. Unlike
 * SUSPICIOUS_PATH_PATTERNS it leaves out wp-login/wp-admin and friends, which are legitimately
 * served on every WordPress site.
 */
export const SECRET_PATH_PATTERNS = [
  '/.env',
  '/.git/',
  '/.aws/',
  '/.ssh/',
  'id_rsa',
  '.htpasswd',
  '/.docker',
  'phpinfo',
  'wp-config.php.',
  'sftp.json',
]

export function secretPathWhereClause(): string {
  return `(${SECRET_PATH_PATTERNS.map((p) => `path ILIKE '%${p}%'`).join(' OR ')})`
}

export function suspiciousPathWhereClause(): string {
  return SUSPICIOUS_PATH_PATTERNS.map((p) => `path ILIKE '%${p}%'`).join(' OR ')
}
