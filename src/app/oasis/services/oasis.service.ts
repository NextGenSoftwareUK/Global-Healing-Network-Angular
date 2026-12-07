import { Injectable, signal } from '@angular/core';
import { OASISClient } from '@oasisomniverse/web4-api';
import { environment } from '../../../environments/environment';

export interface OasisSession {
  avatarId: string;
  username: string;
  karma: number;
}

@Injectable({ providedIn: 'root' })
export class OasisService {
  private readonly API = environment.web4ApiUrl;
  private readonly SESSION_KEY = 'oasis_ghn_session';

  session = signal<OasisSession | null>(this._loadSession());
  karmaToast = signal<{ message: string; amount: number } | null>(null);

  private _loadSession(): OasisSession | null {
    try {
      const raw = sessionStorage.getItem(this.SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  async login(username: string, password: string): Promise<void> {
    const oasis = new OASISClient({ baseUrl: this.API });
    const result = await oasis.auth.login({ username, password });
    const authenticated = result.session;
    if (result.isError || !authenticated?.avatarId || !authenticated.jwtToken) {
      throw new Error(result.message || 'No avatar session was returned.');
    }
    const karma = await oasis.karma.getKarmaForAvatar({ avatarId: authenticated.avatarId });
    if (karma.isError || typeof karma.result !== 'number') {
      throw new Error(karma.message || 'Could not load avatar Karma.');
    }
    const sess: OasisSession = { avatarId: authenticated.avatarId, username: authenticated.username || username, karma: karma.result };
    sessionStorage.setItem(this.SESSION_KEY, JSON.stringify(sess));
    this.session.set(sess);
  }

  logout(): void {
    sessionStorage.removeItem(this.SESSION_KEY);
    this.session.set(null);
  }

  async register(firstName: string, lastName: string, username: string, email: string, password: string): Promise<void> {
    const oasis = new OASISClient({ baseUrl: this.API });
    await (oasis.auth as any).register({ firstName, lastName, username, email, password });
  }

  async forgotPassword(email: string): Promise<void> {
    const oasis = new OASISClient({ baseUrl: this.API });
    await (oasis.auth as any).forgotPassword({ email });
  }

  async addKarma(amount: number, reason: string): Promise<void> {
    const sess = this.session();
    if (!sess) return;
    try {
      const oasis = new OASISClient({ baseUrl: this.API });
      await oasis.karma.addKarmaToAvatar({ avatarId: sess.avatarId, karmaAmount: amount, karmaSourceTitle: reason });
      const updated = { ...sess, karma: sess.karma + amount };
      sessionStorage.setItem(this.SESSION_KEY, JSON.stringify(updated));
      this.session.set(updated);
      this.karmaToast.set({ message: reason, amount });
      setTimeout(() => this.karmaToast.set(null), 4000);
    } catch { /* silent */ }
  }
}
