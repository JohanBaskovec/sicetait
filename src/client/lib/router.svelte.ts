// Mini routeur : "/" → accueil, "/CODE" → partie.
class Router {
  path = $state(location.pathname);

  constructor() {
    window.addEventListener("popstate", () => (this.path = location.pathname));
  }

  go(path: string, replace = false) {
    if (path === this.path) return;
    if (replace) history.replaceState(null, "", path);
    else history.pushState(null, "", path);
    this.path = path;
  }

  get code(): string | null {
    const m = this.path.match(/^\/([A-Za-z]{4})\/?$/);
    return m ? m[1].toUpperCase() : null;
  }
}

export const router = new Router();
