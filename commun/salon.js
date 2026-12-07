/*
 * salon.js : réseau de jeu entre navigateurs, sans serveur à louer.
 *
 * Un joueur héberge le salon, jusqu'à 3 autres le rejoignent (4 joueurs maximum).
 * La connexion passe directement de navigateur à navigateur (WebRTC, bibliothèque PeerJS) ;
 * le service public PeerJS ne sert qu'à se trouver. Tous les messages passent par l'hôte.
 *
 *   const s = await Salon.rejoindre({ jeu: 'echecs', code: 'AMIS', pseudo: 'Léa' });
 *   const s = await Salon.auto({ jeu: 'aubeval', pseudo: 'Léa' });   // partie rapide
 *   s.estHote, s.place (0 = hôte), s.code, s.joueurs  ([{place, pseudo, info} | null] x max)
 *   s.on('joueurs', liste => ...)          // quelqu'un arrive ou part
 *   s.on('message', (msg, place) => ...)   // message d'un autre joueur
 *   s.on('arrivee', place => ...)          // hôte : un joueur vient d'entrer
 *   s.on('depart', (place, pseudo) => ...) // un joueur a quitté (côté hôte et invités)
 *   s.on('perdu', () => ...)               // invité : l'hôte a disparu
 *   s.envoyer(msg)        // hôte → tous les invités ; invité → hôte
 *   s.envoyerA(place,msg) // hôte → un invité
 *   s.diffuser(msg)       // à tous les autres joueurs (un invité passe par l'hôte)
 *   s.fermerPorte()       // hôte : plus personne ne peut entrer (partie lancée)
 *   s.quitter()
 */
(function (G) {
  'use strict';
  const PREFIXE = 'jeuxia-v1-';
  const nettoie = s => String(s || '').trim().slice(0, 16).replace(/[<>&"']/g, '');
  const codeAuHasard = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random() * 32 | 0]).join('');
  const idHote = (jeu, code) => PREFIXE + jeu + '-' + String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');

  class Salon {
    constructor(jeu, code, pseudo, max, info) {
      this.jeu = jeu; this.code = code; this.pseudo = pseudo; this.max = max; this.info = info;
      this.estHote = false; this.place = -1; this.joueurs = []; this.ouvert = true;
      this.peer = null; this.conn = null; this.conns = []; this.ecouteurs = {}; this.fini = false;
    }
    on(evt, fn) { (this.ecouteurs[evt] ||= []).push(fn); return this; }
    emit(evt, ...a) { (this.ecouteurs[evt] || []).forEach(f => { try { f(...a); } catch (e) { console.error(e); } }); }
    get nbJoueurs() { return this.joueurs.filter(Boolean).length; }

    /* ---------- hôte ---------- */
    _publierJoueurs() {
      const liste = this.joueurs.map(j => j && { place: j.place, pseudo: j.pseudo, info: j.info });
      this.conns.forEach(c => c && c.open && c.send({ _s: 'joueurs', joueurs: liste, ouvert: this.ouvert }));
      this.emit('joueurs', liste);
    }
    _accueillir(c) {
      c.on('data', m => {
        if (!m || typeof m !== 'object') return;
        if (m._s === 'bonjour') {
          const place = this.joueurs.findIndex(j => !j);
          if (!this.ouvert || place < 0) { c.send({ _s: 'refus', raison: this.ouvert ? 'Salon plein (4 joueurs maximum)' : 'La partie a déjà commencé' }); setTimeout(() => c.close(), 400); return; }
          c._place = place; this.conns[place] = c;
          this.joueurs[place] = { place, pseudo: nettoie(m.pseudo) || 'Joueur ' + (place + 1), info: m.info ?? null };
          c.send({ _s: 'bienvenue', place, hote: this.pseudo });
          this._publierJoueurs();
          this.emit('arrivee', place);
          return;
        }
        if (c._place == null) return;
        if (m._s === 'relais') { this._relayer(m.msg, c._place); return; }
        if (m._s === 'info') { if (this.joueurs[c._place]) { this.joueurs[c._place].info = m.info; this._publierJoueurs(); } return; }
        if (m._u !== undefined) this.emit('message', m._u, c._place);
      });
      const depart = () => {
        const p = c._place; if (p == null || this.conns[p] !== c) return;
        const pseudo = this.joueurs[p] ? this.joueurs[p].pseudo : '';
        this.conns[p] = null; this.joueurs[p] = null;
        this.conns.forEach(o => o && o.open && o.send({ _s: 'depart', place: p, pseudo }));
        this.emit('depart', p, pseudo); this._publierJoueurs();
      };
      c.on('close', depart); c.on('error', depart);
    }
    _relayer(msg, de) {
      this.conns.forEach((c, p) => c && p !== de && c.open && c.send({ _u: msg, de }));
      this.emit('message', msg, de);
    }

    /* ---------- API commune ---------- */
    envoyer(msg) {
      if (this.estHote) this.conns.forEach(c => c && c.open && c.send({ _u: msg, de: 0 }));
      else if (this.conn && this.conn.open) this.conn.send({ _u: msg });
    }
    envoyerA(place, msg) { const c = this.conns[place]; if (this.estHote && c && c.open) c.send({ _u: msg, de: 0 }); }
    diffuser(msg) {
      if (this.estHote) this.envoyer(msg);
      else if (this.conn && this.conn.open) this.conn.send({ _s: 'relais', msg });
    }
    majInfo(info) {
      this.info = info;
      if (this.estHote) { this.joueurs[0].info = info; this._publierJoueurs(); }
      else if (this.conn && this.conn.open) this.conn.send({ _s: 'info', info });
    }
    fermerPorte() { this.ouvert = false; if (this.estHote) this._publierJoueurs(); }
    ouvrirPorte() { this.ouvert = true; if (this.estHote) this._publierJoueurs(); }
    quitter() {
      this.fini = true;
      try { this.conn && this.conn.close(); } catch (e) {}
      this.conns.forEach(c => { try { c && c.close(); } catch (e) {} });
      setTimeout(() => { try { this.peer && this.peer.destroy(); } catch (e) {} }, 150);
    }

    /* ---------- création / connexion ---------- */
    static get Peer() { return Salon._Peer || G.Peer; }
    static set Peer(P) { Salon._Peer = P; }
    static disponible() { return typeof Salon.Peer === 'function'; }
    static codeAuHasard() { return codeAuHasard(); }

    // Rejoint le salon « code » ; s'il n'existe pas encore, on en devient l'hôte.
    static rejoindre({ jeu, code, pseudo, max = 4, info = null, creerSiAbsent = true, delai = 9000 }) {
      if (!Salon.disponible()) return Promise.reject(new Error('Pas de connexion Internet (bibliothèque PeerJS introuvable).'));
      code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
      if (!code) return Promise.reject(new Error('Code de salon vide.'));
      const s = new Salon(jeu, code, nettoie(pseudo) || 'Joueur', Math.min(4, Math.max(2, max)), info);
      return new Promise((ok, ko) => {
        let regle = false;
        const fin = (e, v) => { if (regle) return; regle = true; clearTimeout(minuteur); e ? (s.quitter(), ko(e)) : ok(v); };
        const minuteur = setTimeout(() => fin(new Error('Le salon ne répond pas. Vérifie ta connexion et réessaie.')), delai + 6000);
        const essayerInvite = () => {
          const peer = new (Salon.Peer)(); s.peer = peer;
          peer.on('error', e => {
            if (regle) { if (s.place >= 0 && !s.fini && e.type !== 'peer-unavailable') s.emit('erreur', e); return; }
            if (e.type === 'peer-unavailable') { try { peer.destroy(); } catch (x) {} creerSiAbsent ? devenirHote() : fin(new Error('Aucun salon avec ce code.')); }
            else fin(new Error('Erreur réseau : ' + e.type));
          });
          peer.on('open', () => {
            const c = peer.connect(idHote(jeu, code), { reliable: true }); s.conn = c;
            const attente = setTimeout(() => fin(new Error('Le salon ne répond pas (hôte parti ?). Essaie un autre code.')), delai);
            c.on('open', () => c.send({ _s: 'bonjour', pseudo: s.pseudo, info: s.info }));
            c.on('data', m => {
              if (!m || typeof m !== 'object') return;
              if (m._s === 'refus') { clearTimeout(attente); fin(new Error(m.raison)); return; }
              if (m._s === 'bienvenue') { clearTimeout(attente); s.place = m.place; s.hote = m.hote; fin(null, s); return; }
              if (m._s === 'joueurs') { s.joueurs = m.joueurs; s.ouvert = m.ouvert; s.emit('joueurs', m.joueurs); return; }
              if (m._s === 'depart') { s.emit('depart', m.place, m.pseudo); return; }
              if (m._u !== undefined) s.emit('message', m._u, m.de);
            });
            const perdu = () => { if (!s.fini && s.place >= 0) { s.fini = true; s.emit('perdu'); } };
            c.on('close', perdu); c.on('error', perdu);
            peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
          });
        };
        const devenirHote = () => {
          const peer = new (Salon.Peer)(idHote(jeu, code)); s.peer = peer;
          peer.on('error', e => {
            if (!regle && e.type === 'unavailable-id') { try { peer.destroy(); } catch (x) {} setTimeout(essayerInvite, 300 + Math.random() * 700); return; }
            if (!regle) fin(new Error('Erreur réseau : ' + e.type)); else if (e.type !== 'peer-unavailable') s.emit('erreur', e);
          });
          peer.on('open', () => {
            s.estHote = true; s.place = 0; s.hote = s.pseudo;
            s.joueurs = Array(s.max).fill(null); s.joueurs[0] = { place: 0, pseudo: s.pseudo, info: s.info };
            peer.on('connection', c => s._accueillir(c));
            peer.on('disconnected', () => { if (!s.fini) try { peer.reconnect(); } catch (e) {} });
            fin(null, s); s.emit('joueurs', s.joueurs);
          });
        };
        essayerInvite();
      });
    }

    // Partie rapide : rejoint le premier salon public ouvert (salles 1, 2, 3…), sinon en crée un.
    static async auto({ jeu, pseudo, max = 4, info = null, salles = 25 }) {
      let derniere;
      for (let n = 1; n <= salles; n++) {
        try { return await Salon.rejoindre({ jeu, code: 'PUBLIC' + n, pseudo, max, info, delai: 6000 }); }
        catch (e) { derniere = e; if (/Internet|réseau : (network|server-error|socket)/.test(e.message)) throw e; }
      }
      throw derniere || new Error('Aucune salle libre.');
    }
  }
  G.Salon = Salon;
})(typeof globalThis !== 'undefined' ? globalThis : window);
