// CNetwork's backend: the service providers the game lists and their sessions.
//
// The SDL3 port lists three providers on the desktop (port/common/net/cnetwork.cpp: "Native
// network (UDP)", "Internet (enter an address)", "Internet through a Free Direct server") and one in
// a browser, which has no UDP (the Free Direct server). The JS port in a browser lists the Free
// Direct server only (src/net/relay_backend.js). Headless runs list the desktop's three names, so
// the provider screen draws as in the SDL3 port's golden traces; there only the Free Direct entry
// can connect (when a server is configured), as a browser cannot open UDP sockets.

export const PROVIDER_LAN = 'Native network (UDP)';

export class ProviderList {
    /** profile: 'browser' | 'desktop'; text(id, english): the language pack's port texts. */
    constructor(profile, text) {
        this.profile = profile;
        this.text = text;
    }

    names() {
        const server = this.text(9030, 'Internet through a Free Direct server');
        if (this.profile === 'browser') return [server];
        return [PROVIDER_LAN, this.text(9025, 'Internet (enter an address)'), server];
    }

    /** The kind of provider at a list index: 'lan', 'address' or 'server'. */
    kind(index) {
        if (this.profile === 'browser') return index === 0 ? 'server' : null;
        return ['lan', 'address', 'server'][index] || null;
    }
}

/**
 * A backend without any connection: it lists the providers and refuses to create one. The
 * relay backend (relay_backend.js) extends it with the Free Direct server.
 */
export class OfflineBackend {
    constructor(providers) { this.list = providers; }
    providers() { return this.list.names(); }
    createProvider(network, index) { return false; }
    enumSessions(network) { return null; }
    joinSession(network, index, name) { return false; }
    createSession(network, sessionName, playerName) { return false; }
    send(network, bytes, reliable) { return false; }
    receive(network, maxSize) { return null; }
    close(network) {}
}
