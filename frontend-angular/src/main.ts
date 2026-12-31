import { ChangeDetectorRef as ChatCDR, inject as chatInject } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient, HttpClient, HttpHeaders } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import Keycloak from 'keycloak-js';
import { firstValueFrom } from 'rxjs';

const keycloak = new Keycloak({
  url: 'http://localhost:8080',
  realm: 'ebank',
  clientId: 'ebank-angular'
});
const API = 'http://localhost:18880';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <main class="shell">
      <header class="topbar">
        <div><span class="eyebrow">E-BANK Â· SPRING CLOUD Â· KAFKA Â· MCP</span><h1>Gestion des crÃ©dits</h1>
          <p>Portail sÃ©curisÃ© des clients et des conseillers.</p></div>
        @if (authenticated) {
          <div class="profile"><span>{{username}}</span><button class="secondary" (click)="logout()">DÃ©connexion</button></div>
        } @else { <button (click)="login()">Se connecter</button> }
      </header>

      @if (authenticated) {
        @if (isClient) {
          <section class="panel">
            <div class="section-title"><h2>Associer Telegram</h2><button class="secondary" (click)="generateTelegramCode()">GÃ©nÃ©rer un code</button></div>
            @if (telegramCode) { <p class="success">Dans Telegram, envoyez <strong>/link {{telegramCode}}</strong> au bot dans les 10 minutes.</p> }
            <p class="muted">Le code est Ã  usage unique et lie votre compte Telegram Ã  votre identitÃ© E-Bank.</p>
          </section>
          <section class="panel">
            <h2>Nouvelle demande de crÃ©dit</h2>
            <form (ngSubmit)="submitCredit()">
              <label>Montant (MAD)<input type="number" name="amount" [(ngModel)]="amount" min="100" step="0.01" required></label>
              <label>DurÃ©e (mois)<input type="number" name="duration" [(ngModel)]="duration" min="1" max="360" required></label>
              <button type="submit" [disabled]="busy">Confirmer le dÃ©pÃ´t</button>
            </form>
            @if (createdReference) { <p class="success">Demande enregistrÃ©e : <strong>{{createdReference}}</strong></p> }
          </section>
          <section class="panel">
            <div class="section-title"><h2>Mes demandes</h2><button class="secondary" (click)="loadMine()">Actualiser</button></div>
            @for (item of credits; track item.reference) {
              <article class="credit">
                <div><strong>{{item.reference}}</strong><span>{{item.amount}} MAD Â· {{item.durationMonths}} mois</span></div>
                <span class="status" [class.accepted]="item.status==='ACCEPTED'" [class.rejected]="item.status==='REJECTED'">{{item.status}}</span>
                @if (item.decisionReason) { <p>Motif : {{item.decisionReason}}</p> }
              </article>
            } @empty { <p class="muted">Aucune demande pour le moment.</p> }
          </section>
          <section class="panel">
            <div class="section-title"><h2>Notifications</h2><button class="secondary" (click)="loadNotifications()">Actualiser</button></div>
            @for (n of notifications; track n.eventId) { <article class="notice">{{n.message}} <small>{{n.createdAt}}</small></article> }
            @empty { <p class="muted">Aucune notification reÃ§ue.</p> }
          </section>
        }

        @if (isAdvisor) {
          <section class="panel">
            <h2>Tableau de bord conseiller</h2>
            <div class="stats">
              <div><strong>{{dashboard.pending}}</strong><span>En attente</span></div>
              <div><strong>{{dashboard.accepted}}</strong><span>AcceptÃ©es</span></div>
              <div><strong>{{dashboard.rejected}}</strong><span>RefusÃ©es</span></div>
              <div><strong>{{dashboard.averageDecisionHours | number:'1.1-2'}} h</strong><span>DÃ©lai moyen</span></div>
            </div>
            <div class="filters">
              <label>Du<input type="datetime-local" [(ngModel)]="from"></label>
              <label>Au<input type="datetime-local" [(ngModel)]="to"></label>
              <button (click)="loadAdvisor()">Filtrer</button>
            </div>
          </section>
          <section class="panel">
            <div class="section-title"><h2>Demandes Ã  traiter</h2><button class="secondary" (click)="loadAdvisor()">Actualiser</button></div>
            @for (item of credits; track item.reference) {
              <article class="credit advisor">
                <div><strong>{{item.reference}}</strong><span>{{item.ownerSubject}}</span><span>{{item.amount}} MAD Â· {{item.durationMonths}} mois Â· {{item.channel}}</span></div>
                <span class="status">{{item.status}}</span>
                @if (item.status === 'PENDING') {
                  <div class="decision">
                    <input [(ngModel)]="reasons[item.reference]" [name]="'reason-'+item.reference" placeholder="Motif obligatoire">
                    <button (click)="decide(item.reference,'ACCEPT')">Accepter</button>
                    <button class="danger" (click)="decide(item.reference,'REJECT')">Refuser</button>
                  </div>
                } @else { <p>Motif : {{item.decisionReason}}</p> }
              </article>
            } @empty { <p class="muted">Aucune demande sur cette pÃ©riode.</p> }
          </section>
        }
        @if (isClient || isAdvisor) {
          <section class="panel">
            <h2>Assistant documentaire RAG</h2>
            <form (ngSubmit)="askAssistant()">
              <label class="chat-label">Question bancaire
                <textarea name="question" [(ngModel)]="question" maxlength="4000" rows="3" required></textarea>
              </label>
              <button type="submit" [disabled]="chatBusy || !question.trim()">{{chatBusy ? 'Recherche...' : 'Envoyer'}}</button>
            </form>
            @if (chatError) { <p class="error">{{chatError}}</p> }
            @if (answer) { <p class="chat-answer">{{answer}}</p> }
            @if (sources.length) { <p>Sources autorisées :</p><ul>@for (source of sources; track source) { <li>{{source}}</li> }</ul> }
          </section>
        }
      } @else {
        <section class="welcome"><h2>Bienvenue sur E-Bank</h2><p>Connectez-vous avec Keycloak pour dÃ©poser ou traiter des demandes de crÃ©dit.</p><button (click)="login()">Connexion sÃ©curisÃ©e</button></section>
      }
      @if (error) { <p class="error">{{error}}</p> }
      <footer>Projet pÃ©dagogique Â· Angular 19 Â· Spring Boot 3.4 Â· Keycloak</footer>
    </main>
  `,
  styles: [`
    :host{display:block;min-height:100vh;background:#f3f6fb;color:#182338;font-family:Inter,Arial,sans-serif}
    *{box-sizing:border-box} .shell{max-width:1100px;margin:auto;padding:32px 22px}
    .topbar,.section-title,.profile{display:flex;align-items:center;justify-content:space-between;gap:18px}
    .topbar{margin-bottom:28px}h1{font-size:32px;margin:7px 0}h2{font-size:20px;margin:0 0 18px}
    p{color:#64748b}.eyebrow{font-size:11px;letter-spacing:2px;color:#2563eb;font-weight:800}
    .panel,.welcome{background:white;border:1px solid #e3eaf3;border-radius:16px;padding:22px;margin:16px 0;box-shadow:0 8px 24px #1e3a5f0a}
    form,.filters{display:flex;align-items:end;gap:16px;flex-wrap:wrap}label{display:grid;gap:7px;font-size:13px;font-weight:650;color:#475569}
    .chat-label{flex:1;min-width:220px}.chat-label textarea{font:inherit;border:1px solid #cbd5e1;border-radius:9px;padding:11px;resize:vertical}.chat-answer{white-space:pre-wrap;color:#182338}
    input{border:1px solid #cbd5e1;border-radius:9px;padding:11px 12px;font:inherit;min-width:190px}
    button{border:0;border-radius:9px;background:#1d4ed8;color:white;padding:11px 16px;font-weight:700;cursor:pointer}
    button:disabled{opacity:.5}.secondary{background:#eaf0fb;color:#1e40af}.danger{background:#b91c1c}
    .credit{border-top:1px solid #e8edf4;padding:15px 0;display:flex;align-items:center;justify-content:space-between;gap:15px;flex-wrap:wrap}
    .credit div:first-child{display:grid;gap:5px}.credit span{color:#64748b;font-size:13px}
    .status{border-radius:20px;padding:6px 10px;background:#fef3c7;color:#92400e!important;font-weight:700}
    .status.accepted{background:#dcfce7;color:#166534!important}.status.rejected{background:#fee2e2;color:#991b1b!important}
    .success{color:#15803d}.error{background:#fee2e2;color:#991b1b;padding:12px;border-radius:9px}
    .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.stats div{background:#f5f8ff;border-radius:12px;padding:16px;display:grid;gap:8px}
    .stats strong{font-size:26px;color:#1d4ed8}.stats span,.muted,small{color:#64748b;font-size:13px}
    .filters{margin-top:18px}.decision{display:flex;gap:8px;flex-wrap:wrap}.decision input{min-width:220px}
    .notice{padding:12px;border-bottom:1px solid #edf1f6}.notice small{display:block;margin-top:5px}
    .welcome{text-align:center;padding:65px 20px}footer{text-align:center;color:#94a3b8;font-size:12px;margin-top:32px}
    @media(max-width:700px){.stats{grid-template-columns:repeat(2,1fr)}.topbar{align-items:flex-start;flex-direction:column}}
  `]
})
class AppComponent {
  private http = inject(HttpClient);
  authenticated = false;
  username = '';
  isClient = false;
  isAdvisor = false;
  busy = false;
  error = '';
  amount = 10000;
  duration = 24;
  createdReference = '';
  telegramCode = '';
  credits: any[] = [];
  notifications: any[] = [];
  dashboard: any = {pending:0,accepted:0,rejected:0,averageDecisionHours:0};
  reasons: Record<string,string> = {};
  question = '';
  answer = '';
  sources: string[] = [];
  chatBusy = false;
  chatError = '';
  from = '';
  to = '';

  async init() {
    try {
      this.authenticated = !!keycloak.authenticated;
      if (this.authenticated) {
        const parsed: any = keycloak.tokenParsed || {};
        this.username = parsed['preferred_username'] || 'Utilisateur';
        const roles: string[] = parsed['realm_access']?.['roles'] || [];
        this.isClient = roles.includes('CLIENT');
        this.isAdvisor = roles.includes('CONSEILLER');
        if (this.isClient) { await this.loadMine(); await this.loadNotifications(); }
        if (this.isAdvisor) await this.loadAdvisor();
      }
    } catch { this.error = 'Keycloak est indisponible. VÃ©rifiez le conteneur et le realm ebank.'; }
  }
  login() { keycloak.login(); }
  logout() { keycloak.logout({redirectUri: window.location.origin}); }
  private headers() { return new HttpHeaders({Authorization: 'Bearer ' + (keycloak.token || '')}); }
  private async request<T>(method:'get'|'post', url:string, body?:any):Promise<T> {
    await keycloak.updateToken(30);
    return await firstValueFrom(method==='get'
      ? this.http.get<T>(API+url,{headers:this.headers()})
      : this.http.post<T>(API+url,body,{headers:this.headers()}));
  }
  private readonly chatCdr = chatInject(ChatCDR);
  async askAssistant() {
    if (this.chatBusy || !this.question.trim()) return;
    this.chatBusy = true; this.chatError = ''; this.answer = ''; this.sources = [];
    try {
      const result = await this.request<{answer:string,sources:string[]}>('post','/ai-agent-service/api/ai/chat',{message:this.question.trim()});
      this.answer = result.answer;
      this.sources = result.sources || [];
    } catch(e:any) {
      this.chatError = 'Assistant indisponible (HTTP ' + (e?.status || 0) + '). Vérifiez AI Agent et Ollama.';
    } finally { this.chatBusy = false; this.chatCdr.detectChanges(); }
  }
  async generateTelegramCode() {
    this.error=''; this.telegramCode='';
    try { const result:any=await this.request('post','/credit-service/api/credits/telegram/link-code',{}); this.telegramCode=result.code; }
    catch(e:any) { this.error=e?.error?.message || 'Impossible de gÃ©nÃ©rer le code Telegram.'; }
  }
  async submitCredit() {
    this.busy=true; this.error=''; this.createdReference='';
    try {
      const result:any=await this.request('post','/credit-service/api/credits',{amount:this.amount,durationMonths:this.duration});
      this.createdReference=result.reference; await this.loadMine();
    } catch(e:any) { this.error=e?.error?.message || 'Le dÃ©pÃ´t a Ã©chouÃ©. VÃ©rifiez les services et votre rÃ´le CLIENT.'; }
    finally { this.busy=false; }
  }
  async loadMine() {
    try { this.credits=await this.request<any[]>('get','/credit-service/api/credits/mine'); }
    catch(e:any) { this.error=e?.error?.message || 'Impossible de charger vos demandes.'; }
  }
  async loadNotifications() {
    try { this.notifications=await this.request<any[]>('get','/notification-service/api/notifications/mine'); }
    catch(e:any) { this.error=e?.error?.message || 'Impossible de charger les notifications.'; }
  }
  async loadAdvisor() {
    try {
      const params=new URLSearchParams();
      if(this.from) params.set('from',new Date(this.from).toISOString());
      if(this.to) params.set('to',new Date(this.to).toISOString());
      const query=params.toString()?'?'+params.toString():'';
      this.credits=await this.request<any[]>('get','/credit-service/api/credits'+query);
      this.dashboard=await this.request<any>('get','/credit-service/api/credits/dashboard'+query);
    } catch(e:any) { this.error=e?.error?.message || 'AccÃ¨s conseiller indisponible.'; }
  }
  async decide(reference:string,decision:'ACCEPT'|'REJECT') {
    const reason=(this.reasons[reference]||'').trim();
    if(!reason){this.error='Le motif est obligatoire.';return;}
    try {
      await this.request('post',`/credit-service/api/credits/${encodeURIComponent(reference)}/decision`,{decision,reason});
      this.error=''; await this.loadAdvisor();
    } catch(e:any) { this.error=e?.error?.message || 'La dÃ©cision a Ã©chouÃ©.'; }
  }
}

keycloak.init({
  onLoad: 'check-sso',
  pkceMethod: 'S256',
  checkLoginIframe: false,
  redirectUri: 'http://localhost:4200/'
}).then(authenticated => {
  console.info('Keycloak authenticated:', authenticated);
  return bootstrapApplication(AppComponent, {
    providers: [provideHttpClient()]
  });
}).then(appRef => {
  const task = appRef.components[0].instance.init();
  appRef.tick();
  return task.finally(() => appRef.tick());
}).catch(error => console.error('Keycloak initialization:', error));