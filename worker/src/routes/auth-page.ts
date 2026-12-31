import type { App } from '../app';

// Only imported by the local lab and route tests. Inline the reviewed files so even the
// speculative parser cannot request resources before the fragment has been removed.
export function authPageRoute(app: App, files: Record<string, string>) {
  for (const name of ['auth', 'staff', 'account']) {
    app.get('/' + name + '.html', c => c.redirect('/' + name + new URL(c.req.url).search, 307));
    const paths = name === 'auth' ? ['', '/verify', '/sign-in', '/reauth'] :
      name === 'account' ? ['', '/profile', '/sessions', '/notifications', '/security', '/privacy',
        // Commerce pages exist only where the commerce script is supplied with them.
        ...(files['js/account-commerce.js'] ? ['/library', '/orders', '/checkout'] : [])] : [''];
    for (const suffix of paths) app.get('/' + name + suffix, c => {
      const nonce = crypto.randomUUID();
      const script = name === 'account' ? 'account-new' : name === 'staff' ? 'staff-auth' : 'auth';
      const policy = `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; img-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`;
      c.header('Content-Security-Policy', policy);
      const html = files[name + '.html']!
        .replace('<!--style-->', () => `<style nonce="${nonce}">${files['css/identity.css']}</style>`)
        .replace('<!--app-->', () => `<script nonce="${nonce}">${files['js/auth-client.js']}\n${name === 'auth' ? '' : files[`js/${name}-commerce.js`] ?? ''}\n${files['js/' + script + '.js']}</script>`);
      return c.html(html);
    });
  }
  for (const path of ['/dashboard', '/dashboard/', '/dashboard/buyer', '/dashboard/buyer.html']) app.get(path, c => {
    const tab = c.req.query('tab');
    const dest = tab === 'settings' ? 'profile' : tab;
    return c.redirect('/account' + (dest && ['profile','security','sessions','privacy','notifications'].includes(dest) ? '/' + dest : ''), 301);
  });
}
