import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient, HttpClient, HttpHeaders } from '@angular/common/http';
import { Component, inject, NgZone } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import Keycloak from 'keycloak-js';
import { firstValueFrom } from 'rxjs';

const keycloak = new Keycloak({
  url: 'http://localhost:8080',
  realm: 'ebank',
  clientId: 'ebank-angular'
});
const API = 'http://localhost:8880';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <main class="shell">
      <header class="topbar">
        <div><span class="eyebrow">E-BANK · SPRING CLOUD · KAFKA · MCP</span><h1>Gestion des crédits</h1>
          <p>Portail sécurisé des clients et des conseillers.</p></div>
        @if (authenticated) {
          <div class="profile"><span>{{username}}</span><button class="secondary" (click)="logout()">Déconnexion</button></div>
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
            <h2>Nouvelle demande de crédit</h2>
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
            <h2>Tableau de bord conseiller</h2>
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
                <span class="status">{{item.status}}</span>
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
        <section class="panel assistant-panel">
          <div class="section-title"><div><h2>Assistant intelligent E-Bank</h2><p class="muted">Posez une question sur les tarifs ou les procédures autorisées par votre profil.</p></div><span class="assistant-tag">RAG sécurisé</span></div>
          <label for="assistant-question">Votre question</label>
          <textarea id="assistant-question" [(ngModel)]="chatMessage" rows="3" placeholder="Ex. Quels sont les frais du compte classique ?"></textarea>
          <div class="assistant-actions"><span class="muted">Les réponses sont fondées sur les documents accessibles à votre rôle.</span><button type="button" (click)="askAssistant()" [disabled]="chatBusy || !chatMessage.trim()">{{chatBusy ? 'Analyse en cours…' : 'Envoyer la question'}}</button></div>
          @if (chatAnswer) {
            <article class="assistant-answer"><strong>Réponse de l’assistant</strong><p>{{chatAnswer}}</p>
              @if (chatSources.length) { <div class="sources"><span>Sources consultées</span>@for (source of chatSources; track source.source) { <small>{{source.source}} · {{source.accessLevel}}</small> }</div> }
            </article>
          }
        </section>
      } @else {
        <section class="welcome"><h2>Bienvenue sur E-Bank</h2><p>Connectez-vous avec Keycloak pour déposer ou traiter des demandes de crédit.</p><button (click)="login()">Connexion sécurisée</button></section>
      }
      @if (error) { <p class="error">{{error}}</p> }
      <footer>Projet pédagogique · Angular 19 · Spring Boot 3.4 · Keycloak</footer>
    </main>
  `,
  styles: [`
    :host{display:block;min-height:100vh;background:linear-gradient(135deg,#f4faff 0%,#edf6ff 48%,#f8fbff 100%);color:#102a43;font-family:Inter,"Segoe UI",Arial,sans-serif}
    *{box-sizing:border-box}
    .shell{width:min(1240px,100% - 48px);margin:0 auto;padding:34px 0 44px}
    .topbar{display:flex;align-items:center;justify-content:space-between;gap:24px;margin:0 0 28px;padding:24px 28px;background:linear-gradient(115deg,#ffffff 0%,#f0f8ff 100%);border:1px solid #d9ebfb;border-radius:24px;box-shadow:0 18px 48px rgba(32,111,175,.09);position:relative;overflow:hidden}
    .topbar:after{content:"";position:absolute;width:230px;height:230px;border-radius:50%;right:15%;top:-175px;background:rgba(99,190,255,.14);pointer-events:none}
    .topbar>div:first-child{position:relative;z-index:1}
    h1{font-size:clamp(28px,4vw,40px);letter-spacing:-1.2px;margin:9px 0 6px;color:#123b63;font-weight:800}
    h2{font-size:19px;letter-spacing:-.35px;margin:0 0 18px;color:#163b5c}
    p{color:#668099;line-height:1.6;margin:8px 0}
    .eyebrow{font-size:10px;letter-spacing:2.2px;color:#168bd0;font-weight:850;text-transform:uppercase}
    .profile{display:flex;align-items:center;gap:12px;background:#e8f5ff;border:1px solid #d2eaff;border-radius:999px;padding:8px 10px 8px 16px;color:#17527c;font-weight:700;font-size:13px;position:relative;z-index:1}
    .panel,.welcome{background:rgba(255,255,255,.94);border:1px solid #dcecf8;border-radius:22px;padding:26px;margin:18px 0;box-shadow:0 12px 34px rgba(35,105,160,.065);transition:transform .2s ease,box-shadow .2s ease}
    .panel:hover{box-shadow:0 18px 42px rgba(35,105,160,.10)}
    .section-title{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:12px}
    .section-title h2{margin:0}
    form,.filters{display:flex;align-items:end;gap:16px;flex-wrap:wrap}
    label{display:grid;gap:8px;font-size:12px;font-weight:750;color:#42627c}
    input{width:100%;border:1px solid #cfe1ef;border-radius:12px;padding:12px 14px;font:inherit;color:#163b5c;background:#fbfdff;outline:none;transition:border-color .18s,box-shadow .18s;min-width:190px}
    input:focus{border-color:#53aee8;box-shadow:0 0 0 4px rgba(83,174,232,.14);background:#fff}
    button{border:0;border-radius:12px;background:linear-gradient(135deg,#168bd0,#0872b8);color:white;padding:12px 18px;font-weight:750;cursor:pointer;box-shadow:0 7px 16px rgba(16,130,197,.18);transition:transform .18s,box-shadow .18s,filter .18s}
    button:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 10px 22px rgba(16,130,197,.24);filter:saturate(1.1)}
    button:disabled{opacity:.5;cursor:not-allowed;box-shadow:none}
    .secondary{background:#eaf6ff;color:#126ba6;border:1px solid #d1eaff;box-shadow:none}
    .danger{background:linear-gradient(135deg,#e65b68,#c9374d);box-shadow:0 7px 16px rgba(201,55,77,.15)}
    .credit{border-top:1px solid #edf3f8;padding:17px 0;display:flex;align-items:center;justify-content:space-between;gap:15px;flex-wrap:wrap}
    .credit div:first-child{display:grid;gap:6px}.credit strong{color:#174a70;font-size:14px}.credit span{color:#68849a;font-size:13px}
    .status{border-radius:999px;padding:7px 12px;background:#fff5dc;color:#98651a!important;font-weight:800;font-size:11px!important;letter-spacing:.3px}
    .status.accepted{background:#e2f8ed;color:#16734a!important}.status.rejected{background:#fff0f1;color:#bd3448!important}
    .success{color:#137c55;background:#eafaf2;border:1px solid #c9f0dc;padding:12px 15px;border-radius:12px}
    .error{background:#fff0f1;color:#a92d43;padding:13px 16px;border:1px solid #ffd5da;border-radius:13px}
    .stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
    .stats div{background:linear-gradient(145deg,#f4faff,#eaf6ff);border:1px solid #d9edfc;border-radius:17px;padding:19px;display:grid;gap:8px;min-height:100px}
    .stats strong{font-size:29px;color:#087fbe;letter-spacing:-1px}.stats span,.muted,small{color:#7791a6;font-size:12px}
    .filters{margin-top:20px;padding-top:18px;border-top:1px solid #edf3f8}
    .assistant-tag{border-radius:999px;padding:7px 11px;background:#e8f6ff;color:#0878b6;font-size:11px;font-weight:850;letter-spacing:.5px}
    .assistant-panel textarea{display:block;width:100%;resize:vertical;min-height:92px;border:1px solid #cfe1ef;border-radius:14px;padding:14px;font:inherit;color:#163b5c;background:#fbfdff;outline:none;margin-top:8px}
    .assistant-panel textarea:focus{border-color:#53aee8;box-shadow:0 0 0 4px rgba(83,174,232,.14)}
    .assistant-actions{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:14px;flex-wrap:wrap}
    .assistant-answer{margin-top:20px;border-radius:16px;padding:18px;background:linear-gradient(135deg,#f1f9ff,#fff);border:1px solid #d8ecfa}
    .assistant-answer>strong{color:#145d8e}.assistant-answer p{white-space:pre-wrap;color:#315d7b}
    .sources{display:flex;align-items:center;gap:8px;flex-wrap:wrap;border-top:1px solid #dcecf8;padding-top:12px;margin-top:12px}
    .sources>span{font-size:11px;font-weight:850;color:#52728a}.sources small{border-radius:999px;background:#e6f4ff;color:#28658d;padding:6px 9px}
    .decision{display:flex;gap:9px;flex-wrap:wrap;align-items:center}.decision input{min-width:220px}
    .notice{padding:14px 4px;border-bottom:1px solid #edf3f8;color:#365b76;line-height:1.5}
    .notice small{display:block;margin-top:6px}
    .welcome{text-align:center;padding:76px 24px;background:radial-gradient(circle at 50% 0%,#dff3ff 0%,#fff 55%);border-color:#d6eafa}
    .welcome h2{font-size:30px;letter-spacing:-.8px;margin-bottom:10px}.welcome p{max-width:560px;margin:0 auto 22px}
    footer{text-align:center;color:#91aabd;font-size:11px;margin-top:30px;padding:18px}
    @media(max-width:760px){.shell{width:min(100% - 28px,1240px);padding-top:16px}.topbar{align-items:flex-start;flex-direction:column;padding:21px}.profile{align-self:flex-start}.panel{padding:20px}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.section-title{align-items:flex-start;flex-direction:column}.welcome{padding:52px 18px}}
    @media(max-width:420px){.stats{grid-template-columns:1fr 1fr}.stats div{padding:14px}.stats strong{font-size:24px}form label,.filters label{width:100%}form button,.filters button{width:100%}}
`]
})
class AppComponent {
  private http = inject(HttpClient);
  private zone = inject(NgZone);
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
  from = '';
  to = '';
  chatMessage = '';
  chatAnswer = '';
  chatSources: any[] = [];
  chatBusy = false;

  async init() {
    try {
      // Keycloak peut terminer son callback OAuth hors de la zone Angular.
      // Réintégrer explicitement les changements d'état dans NgZone garantit
      // le rafraîchissement de l'interface après le retour de connexion.
      const authenticated = await keycloak.init({
        onLoad: 'check-sso',
        pkceMethod: 'S256',
        checkLoginIframe: false
      });

      this.zone.run(() => {
        this.authenticated = authenticated;
        if (authenticated) {
          const parsed: any = keycloak.tokenParsed || {};
          this.username = parsed['preferred_username'] || 'Utilisateur';
          const roles: string[] = parsed['realm_access']?.['roles'] || [];
          this.isClient = roles.includes('CLIENT');
          this.isAdvisor = roles.includes('CONSEILLER');
        }
      });

      if (authenticated) {
        if (this.isClient) {
          await this.loadMine();
          await this.loadNotifications();
        }
        if (this.isAdvisor) await this.loadAdvisor();
      }
    } catch (e) {
      console.error('Échec de l’initialisation Keycloak:', e);
      this.zone.run(() => {
        this.authenticated = false;
        this.error = 'Keycloak est indisponible ou le retour de connexion a échoué. Vérifiez la console et le realm ebank.';
      });
    }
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
  async askAssistant() {
    const message = this.chatMessage.trim();
    if (!message || this.chatBusy) return;
    this.chatBusy = true; this.error = ''; this.chatAnswer = ''; this.chatSources = [];
    try {
      const result = await this.request<any>('post', '/ai-agent-service/api/ai/chat', { message });
      this.chatAnswer = result.answer || 'Aucune réponse disponible.';
      this.chatSources = result.sources || [];
    } catch (e: any) {
      this.error = e?.error?.message || 'Assistant indisponible. Vérifiez ai-agent-service, Ollama et PGVector.';
    } finally {
      this.chatBusy = false;
    }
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
bootstrapApplication(AppComponent,{providers:[provideHttpClient()]})
  .then(appRef => appRef.components[0].instance.init())
  .catch(error => console.error(error));
