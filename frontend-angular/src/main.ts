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
    <main class="shell" [class.home-shell]="!authenticated">
      <header class="topbar">
        <div><span class="eyebrow">E-BANK · ESPACE DIGITAL</span><h1>{{authenticated ? "Gestion des crédits" : "E-Bank"}}</h1><p>Portail sécurisé des clients et des conseillers.</p></div>
        @if (authenticated) {
          <div class="profile"><div class="profile-info"><strong>{{username}}</strong><span class="role-label">{{isAdvisor ? "CONSEILLER" : isClient ? "CLIENT" : "UTILISATEUR"}}</span></div><button class="secondary" (click)="logout()">Déconnexion</button></div>
        } @else { <button (click)="login()">Se connecter</button> }
      </header>

      @if (authenticated) {
        @if (isClient) {
          <section class="panel">
            <div class="section-title"><h2>Associer Telegram</h2><button class="secondary" (click)="generateTelegramCode()">Générer un code</button></div>
            @if (telegramCode) { <p class="success">Dans Telegram, envoyez <strong>/link {{telegramCode}}</strong> au bot dans les 10 minutes.</p> }
            <p class="muted">Le code est à usage unique et lie votre compte Telegram à votre identité E-Bank.</p>
          </section>
          <section class="panel">
            <span class="section-kicker">FINANCEMENT</span><h2>Nouvelle demande de crédit</h2>
            <form (ngSubmit)="submitCredit()">
              <label>Montant (MAD)<input type="number" name="amount" [(ngModel)]="amount" min="100" step="0.01" required></label>
              <label>Durée (mois)<input type="number" name="duration" [(ngModel)]="duration" min="1" max="360" required></label>
              <button type="submit" [disabled]="busy">Confirmer le dépôt</button>
            </form>
            @if (createdReference) { <p class="success">Demande enregistrée : <strong>{{createdReference}}</strong></p> }
          </section>
          <section class="panel">
            <div class="section-title"><h2>Mes demandes</h2><button class="secondary" (click)="loadMine()">Actualiser</button></div>
            @for (item of credits; track item.reference) {
              <article class="credit">
                <div><strong>{{item.reference}}</strong><span>{{item.amount}} MAD · {{item.durationMonths}} mois</span></div>
                <span class="status" [class.accepted]="item.status==='ACCEPTED'" [class.rejected]="item.status==='REJECTED'">{{item.status}}</span>
                @if (item.decisionReason) { <p>Motif : {{item.decisionReason}}</p> }
              </article>
            } @empty { <p class="muted">Aucune demande pour le moment.</p> }
          </section>
          <section class="panel">
            <div class="section-title"><h2>Notifications</h2><button class="secondary" (click)="loadNotifications()">Actualiser</button></div>
            @for (n of notifications; track n.eventId) { <article class="notice">{{n.message}} <small>{{n.createdAt}}</small></article> }
            @empty { <p class="muted">Aucune notification reçue.</p> }
          </section>
        }

        @if (isAdvisor) {
          <section class="panel">
            <span class="section-kicker">ESPACE CONSEILLER</span><h2>Tableau de bord conseiller</h2>
            <div class="stats">
              <div><strong>{{dashboard.pending}}</strong><span>En attente</span></div>
              <div><strong>{{dashboard.accepted}}</strong><span>Acceptées</span></div>
              <div><strong>{{dashboard.rejected}}</strong><span>Refusées</span></div>
              <div><strong>{{dashboard.averageDecisionHours | number:'1.1-2'}} h</strong><span>Délai moyen</span></div>
            </div>
            <div class="filters">
              <label>Du<input type="datetime-local" [(ngModel)]="from"></label>
              <label>Au<input type="datetime-local" [(ngModel)]="to"></label>
              <button (click)="loadAdvisor()">Filtrer</button>
            </div>
          </section>
          <section class="panel">
            <div class="section-title"><h2>Demandes à traiter</h2><button class="secondary" (click)="loadAdvisor()">Actualiser</button></div>
            @for (item of credits; track item.reference) {
              <article class="credit advisor">
                <div><strong>{{item.reference}}</strong><span>{{item.ownerSubject}}</span><span>{{item.amount}} MAD · {{item.durationMonths}} mois · {{item.channel}}</span></div>
                <span class="status" [class.accepted]="item.status==='ACCEPTED'" [class.rejected]="item.status==='REJECTED'">{{item.status}}</span>
                @if (item.status === 'PENDING') {
                  <div class="decision">
                    <input [(ngModel)]="reasons[item.reference]" [name]="'reason-'+item.reference" placeholder="Motif obligatoire">
                    <button (click)="decide(item.reference,'ACCEPT')">Accepter</button>
                    <button class="danger" (click)="decide(item.reference,'REJECT')">Refuser</button>
                  </div>
                } @else { <p>Motif : {{item.decisionReason}}</p> }
              </article>
            } @empty { <p class="muted">Aucune demande sur cette période.</p> }
          </section>
        }
        @if (isClient || isAdvisor) {
          <section class="panel assistant-panel">
            <span class="section-kicker">ASSISTANT IA · RAG</span><h2>Assistant documentaire RAG</h2><p class="assistant-intro">Posez une question sur les documents bancaires accessibles à votre profil.</p>
            <form (ngSubmit)="askAssistant()">
              <label class="chat-label">Question bancaire
                <textarea name="question" [(ngModel)]="question" maxlength="4000" rows="3" placeholder="Ex. Quels sont les frais mensuels du compte classique ?" required></textarea>
              </label>
              <button type="submit" [disabled]="chatBusy || !question.trim()">{{chatBusy ? 'Recherche...' : 'Envoyer'}}</button>
            </form>
            @if (chatError) { <p class="error">{{chatError}}</p> }
            @if (chatBusy) { <p class="chat-progress" role="status">Recherche documentaire et génération de la réponse…</p> }
            @if (answer) { <div class="chat-result"><span class="section-kicker">RÉPONSE DE L’ASSISTANT</span><p class="chat-answer">{{answer}}</p></div> }
            @if (sources.length) { <p class="source-label">Sources autorisées :</p><ul class="source-list">@for (source of sources; track source) { <li>{{source}}</li> }</ul> }
          </section>
        }
      } @else {
        <section class="welcome home">
  <div class="home-copy">
    <span class="home-eyebrow">E-BANK · BANQUE DIGITALE</span>
    <h2>Votre banque.<br>Plus simple, plus proche.</h2>
    <p>Gérez vos demandes de crédit, suivez vos notifications et consultez notre assistant documentaire intelligent dans un espace sécurisé.</p>
    <button (click)="login()">Accéder à mon espace <span aria-hidden="true">→</span></button>
    <small>Connexion sécurisée avec Keycloak</small>
  </div>
  <div class="home-visual" aria-hidden="true">
    <div class="bank-card"><span>EB / E-BANK</span><div class="chip"></div><strong>Votre espace digital</strong><small>DEMO · 2026</small></div>
    <div class="home-features"><div><b>01</b> Gestion des crédits</div><div><b>02</b> Suivi des demandes</div><div><b>03</b> Assistant IA</div></div>
  </div>
</section>
      }
      @if (error) { <p class="error">{{error}}</p> }
      <footer>Projet pédagogique · Angular 19 · Spring Boot 3.4 · Keycloak</footer>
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
    .home-shell{max-width:1280px}.home-shell .topbar{padding:10px 0 18px}.home-shell .topbar h1{color:#14334d}.home-shell button{background:#087a70}.home-shell button:hover{background:#06645c}
    .home.welcome{display:grid;grid-template-columns:1.15fr 1fr;gap:45px;align-items:center;text-align:left;padding:clamp(28px,5vw,70px);min-height:480px;background:linear-gradient(120deg,#102e48,#174c60);color:white;border:0;border-radius:26px;overflow:hidden}
    .home-eyebrow{font-size:11px;font-weight:800;letter-spacing:2px;color:#a5e8d5}.home h2{font-size:clamp(30px,5vw,54px);line-height:1.12;letter-spacing:-1.7px;margin:20px 0}.home p{color:#d5e5ec;font-size:16px;line-height:1.75;max-width:480px;margin:0 0 25px}.home button{padding:16px 22px;background:#c2f0db;color:#123e3a;font-size:15px}.home button:hover{background:#ddf9eb}.home button span{margin-left:15px}.home small{display:block;color:#c2d8e1;margin-top:15px}.home-visual{min-width:0}.bank-card{padding:27px;min-height:220px;display:flex;flex-direction:column;gap:24px;border-radius:20px;background:linear-gradient(125deg,#d5f5e6,#72bfae);color:#153b40;box-shadow:0 18px 40px #0003;transform:rotate(-3deg)}.bank-card>span{font-weight:800;letter-spacing:2px}.bank-card strong{font-size:21px}.bank-card small{color:#285d5b;margin:0}.chip{width:42px;height:31px;border-radius:6px;background:#e4d5a7;border:1px solid #aa9b6e}.home-features{display:grid;gap:9px;margin-top:32px}.home-features div{padding:11px 13px;border:1px solid #ffffff26;background:#ffffff0c;border-radius:10px;color:#e0f1f0}.home-features b{color:#a5e8d5;margin-right:12px;font-size:12px}
    @media(max-width:780px){.home.welcome{grid-template-columns:1fr;gap:28px}.bank-card{transform:none}.home-shell .topbar p{display:none}}
    .shell:not(.home-shell){max-width:1180px}.shell:not(.home-shell) .topbar{border-radius:20px;background:#15364e;padding:24px 28px;color:#fff;box-shadow:0 12px 28px #102e481a}.shell:not(.home-shell) .topbar .eyebrow{color:#9fe2d0}.shell:not(.home-shell) .topbar p{color:#d1e4eb;margin:0}.profile-info{display:grid;gap:6px;text-align:right}.profile-info strong{overflow-wrap:anywhere}.role-label{font-size:11px;font-weight:700;letter-spacing:1px;color:#a5e8d5}
    .shell:not(.home-shell) .panel{padding:24px 28px;border-color:#e1e8ec;box-shadow:0 6px 20px #14334d08}.shell:not(.home-shell) h2{color:#15364e}.section-title h2{margin:0}.section-title{margin-bottom:16px}.section-kicker{display:block;font-size:10px;font-weight:800;letter-spacing:1.5px;color:#087a70;margin-bottom:9px}
    .shell:not(.home-shell) button:not(.secondary):not(.danger){background:#087a70}.shell:not(.home-shell) button:not(:disabled):hover{filter:brightness(.95)}button:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid #56c7b4;outline-offset:2px}
    .shell:not(.home-shell) .secondary{background:#e8f3f1;color:#16655d}.shell:not(.home-shell) .stats div{background:#edf6f5;border:1px solid #e0eeeb}.shell:not(.home-shell) .stats strong{color:#087a70}.credit{overflow-wrap:anywhere}.decision{align-items:center}.notice{background:#f5f9fa;margin:8px 0;border-radius:10px;border:0}
    .assistant-panel{border-top:4px solid #087a70!important}.assistant-intro{margin-top:-7px;line-height:1.6}.chat-result{margin-top:20px;background:#edf7f5;border:1px solid #d5ebe5;border-radius:14px;padding:18px}.chat-result .chat-answer{margin:0;line-height:1.7;overflow-wrap:anywhere}.chat-progress{font-size:13px;color:#087a70;padding:12px;background:#edf6f5;border-radius:10px}.source-label{font-size:13px;font-weight:700;color:#15364e}.source-list{display:flex;gap:8px;flex-wrap:wrap;padding:0;list-style:none}.source-list li{background:#edf3f6;border:1px solid #dfe9ef;color:#244b60;padding:8px 11px;border-radius:8px;font-size:12px;overflow-wrap:anywhere;max-width:100%}
    @media(max-width:700px){.shell:not(.home-shell) .topbar,.shell:not(.home-shell) .panel{padding:18px}.profile-info{text-align:left}.profile{flex-wrap:wrap}.shell input,.shell textarea{max-width:100%}.decision input{min-width:0;width:100%}}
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
    } catch { this.error = 'Keycloak est indisponible. Vérifiez le conteneur et le realm ebank.'; }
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
    catch(e:any) { this.error=e?.error?.message || 'Impossible de générer le code Telegram.'; }
  }
  async submitCredit() {
    this.busy=true; this.error=''; this.createdReference='';
    try {
      const result:any=await this.request('post','/credit-service/api/credits',{amount:this.amount,durationMonths:this.duration});
      this.createdReference=result.reference; await this.loadMine();
    } catch(e:any) { this.error=e?.error?.message || 'Le dépôt a échoué. Vérifiez les services et votre rôle CLIENT.'; }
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
    } catch(e:any) { this.error=e?.error?.message || 'Accès conseiller indisponible.'; }
  }
  async decide(reference:string,decision:'ACCEPT'|'REJECT') {
    const reason=(this.reasons[reference]||'').trim();
    if(!reason){this.error='Le motif est obligatoire.';return;}
    try {
      await this.request('post',`/credit-service/api/credits/${encodeURIComponent(reference)}/decision`,{decision,reason});
      this.error=''; await this.loadAdvisor();
    } catch(e:any) { this.error=e?.error?.message || 'La décision a échoué.'; }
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